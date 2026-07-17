import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { LEDGER_ACCOUNT_CODES } from "@/lib/ledgerAccounts";
import { postPaymentVoucher, postReceiptVoucher, postSaudaSettlementAdjustmentVoucher, reserveVoucherNumbers, syncVoucherStatusForLot } from "@/lib/voucherPosting";
import {
  allocateBardanaBalance,
  allocateBillingEntries,
  buildSaudaSettlementPreview,
  getSaudaReceiptSummary,
  paymentModeToCounterAccountCode,
  roundCurrency,
} from "@/lib/financeSettlement";
import { recordSaudaAudit } from "@/lib/statusHistory";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";

const settlementSchema = z.object({
  settlementAmount: z.coerce.number().positive().optional(),
  vendorAmountReceived: z.coerce.number().positive().optional(),
  vendorPaymentMode: z.enum(["Cash", "Bank", "UPI"]).optional(),
  transferPaymentMode: z.enum(["Cash", "Bank", "UPI"]).optional(),
  holdFarmerTransfer: z.boolean().optional(),
  allowAdvance: z.boolean().optional(),
  loanDeducted: z.coerce.number().min(0).optional(),
  reference: z.string().trim().nullable().optional(),
  note: z.string().trim().nullable().optional(),
});

async function getSaudaOr404(id, coldStorageId) {
  const sauda = await prisma.saudaEntry.findFirst({ where: { id, coldStorageId } });
  if (!sauda) {
    return {
      sauda: null,
      response: NextResponse.json({ error: "Sauda not found" }, { status: 404 }),
    };
  }

  return { sauda, response: null };
}

export async function GET(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const { id } = await params;
  const { sauda, response } = await getSaudaOr404(id, coldStorageId);
  if (response) return response;

  const url = new URL(request.url);
  const settlementAmount = url.searchParams.get("settlementAmount");
  const loanDeducted = url.searchParams.get("loanDeducted");

  const preview = await prisma.$transaction(
    async (tx) => {
      const receiptSummary = await getSaudaReceiptSummary(tx, sauda);
      const breakdown = await buildSaudaSettlementPreview(tx, {
        sauda,
        settlementAmount: settlementAmount ? Number(settlementAmount) : undefined,
        loanDeducted: loanDeducted ? Number(loanDeducted) : 0,
      });

      return {
        saudaId: sauda.id,
        saudaNumber: sauda.saudaNumber,
        vendorId: sauda.vendorId,
        farmerId: sauda.farmerId,
        receipts: receiptSummary.payments,
        ...breakdown,
      };
    },
    { maxWait: 3000, timeout: 8000 }
  );

  return NextResponse.json(preview);
}

export async function POST(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  const { id } = await params;

  try {
    const body = settlementSchema.parse(await request.json());
    const { sauda, response } = await getSaudaOr404(id, coldStorageId);
    if (response) return response;

    if (sauda.status === "CANCELLED") {
      return NextResponse.json({ error: "Cancelled Sauda cannot be settled." }, { status: 400 });
    }

    if (sauda.settlementStatus === "CANCELLED") {
      return NextResponse.json({ error: "Cancelled Sauda cannot be settled." }, { status: 400 });
    }

    const inlineReceiptCount = body.vendorAmountReceived ? (body.allowAdvance ? 2 : 1) : 0;
    // +1 for potential settlement-adjustment voucher; +1 for farmer transfer (0 when held/skipped)
    const farmerVoucherCount = body.holdFarmerTransfer ? 0 : 1;
    const voucherNumbers = await reserveVoucherNumbers(inlineReceiptCount + 1 + farmerVoucherCount, coldStorageId);

    const result = await prisma.$transaction(async (tx) => {
      // Re-check sauda state inside transaction to prevent TOCTOU race
      const freshSauda = await tx.saudaEntry.findFirst({ where: { id: sauda.id, coldStorageId } });
      if (freshSauda.status === "CANCELLED" || freshSauda.settlementStatus === "CANCELLED") {
        throw new Error("Cancelled Sauda cannot be settled.");
      }

      let voucherIndex = 0;
      let vendorReceipt = null;
      let vendorAdvanceReceipt = null;

      if (body.vendorAmountReceived) {
        const receiptSummary = await getSaudaReceiptSummary(tx, sauda);
        const remainingVendorDue = roundCurrency(Number(sauda.dueAmount || 0) - receiptSummary.totalReceived);
        const receivableAmount = Math.min(body.vendorAmountReceived, remainingVendorDue);
        const advanceAmount = roundCurrency(body.vendorAmountReceived - receivableAmount);

        if (body.vendorAmountReceived > remainingVendorDue && !body.allowAdvance) {
          throw new Error(`Only ${remainingVendorDue} is pending from vendor for this sauda.`);
        }

        if (receivableAmount > 0) {
          vendorReceipt = await postReceiptVoucher(tx, {
            coldStorageId,
            voucherNumber: voucherNumbers[voucherIndex++],
            createdByUserId: session.user.id,
            voucherDate: new Date(),
            amount: receivableAmount,
            vendorId: sauda.vendorId,
            lotId: sauda.lotId,
            paymentMode: body.vendorPaymentMode || "Cash",
            reference: body.reference || sauda.saudaNumber,
            settlementAccountCode: LEDGER_ACCOUNT_CODES.VENDOR_RECEIVABLE,
            counterAccountCode: paymentModeToCounterAccountCode(body.vendorPaymentMode || "Cash"),
            note: body.note || `Vendor receipt against ${sauda.saudaNumber}`,
          });
        }

        if (advanceAmount > 0) {
          vendorAdvanceReceipt = await postReceiptVoucher(tx, {
            coldStorageId,
            voucherNumber: voucherNumbers[voucherIndex++],
            createdByUserId: session.user.id,
            voucherDate: new Date(),
            amount: advanceAmount,
            vendorId: sauda.vendorId,
            lotId: sauda.lotId,
            paymentMode: body.vendorPaymentMode || "Cash",
            reference: `${sauda.saudaNumber}:ADV`,
            settlementAccountCode: LEDGER_ACCOUNT_CODES.ADVANCE_FROM_VENDOR,
            counterAccountCode: paymentModeToCounterAccountCode(body.vendorPaymentMode || "Cash"),
            note: body.note || `Vendor advance received beyond ${sauda.saudaNumber}`,
          });
        }
      }

      const preview = await buildSaudaSettlementPreview(tx, {
        sauda,
        settlementAmount: body.settlementAmount,
        loanDeducted: body.loanDeducted || 0,
      });

      if (preview.amountToSettle <= 0) {
        throw new Error("No vendor receipts are available to settle for this sauda.");
      }

      let remainingSettlementAmount = roundCurrency(preview.amountToSettle);

      const rentAllocation = await allocateBillingEntries(tx, {
        farmerId: sauda.farmerId,
        amountToApply: remainingSettlementAmount,
        chargeTypes: ["RENT"],
      });
      remainingSettlementAmount = roundCurrency(remainingSettlementAmount - rentAllocation.appliedAmount);

      const bardanaAllocation = await allocateBardanaBalance(tx, {
        farmerId: sauda.farmerId,
        amountToApply: remainingSettlementAmount,
      });
      remainingSettlementAmount = roundCurrency(remainingSettlementAmount - bardanaAllocation.appliedAmount);

      const loanDeducted = Math.min(roundCurrency(body.loanDeducted || 0), remainingSettlementAmount);
      remainingSettlementAmount = roundCurrency(remainingSettlementAmount - loanDeducted);

      const deductionVoucher = await postSaudaSettlementAdjustmentVoucher(tx, {
        coldStorageId,
        voucherNumber: voucherNumbers[voucherIndex++],
        createdByUserId: session.user.id,
        voucherDate: new Date(),
        saudaEntry: sauda,
        rentDeducted: rentAllocation.appliedAmount,
        bardanaDeducted: bardanaAllocation.appliedAmount,
        loanDeducted,
      });

      // Sync AMAD/NIKASI voucher statuses now that billing entries were updated by allocations
      await syncVoucherStatusForLot(tx, { coldStorageId, lotId: sauda.lotId });

      let farmerTransfer = null;
      const holdFarmerTransfer = Boolean(body.holdFarmerTransfer);

      if (remainingSettlementAmount > 0 && !holdFarmerTransfer) {
        farmerTransfer = await postPaymentVoucher(tx, {
          coldStorageId,
          voucherNumber: voucherNumbers[voucherIndex++],
          createdByUserId: session.user.id,
          voucherDate: new Date(),
          amount: remainingSettlementAmount,
          farmerId: sauda.farmerId,
          lotId: sauda.lotId,
          paymentMode: body.transferPaymentMode || body.vendorPaymentMode,
          reference: body.reference || sauda.saudaNumber,
          settlementAccountCode: LEDGER_ACCOUNT_CODES.FARMER_PAYABLE,
          counterAccountCode: paymentModeToCounterAccountCode(body.transferPaymentMode || body.vendorPaymentMode),
          note: `Farmer settlement against ${sauda.saudaNumber}`,
        });
      }

      const totalSettledAfter = roundCurrency(preview.settledVendorAmount + preview.amountToSettle);

      const canCloseSauda = totalSettledAfter >= Number(sauda.dueAmount || 0)
        && (remainingSettlementAmount <= 0 || Boolean(farmerTransfer?.voucher) || holdFarmerTransfer);

      if (totalSettledAfter >= Number(sauda.dueAmount || 0) && remainingSettlementAmount > 0 && !farmerTransfer && !holdFarmerTransfer) {
        throw new Error("Sauda cannot be closed until farmer transfer is completed or explicitly held.");
      }

      const receiptSummaryAfter = await getSaudaReceiptSummary(tx, sauda);
      const settlementStatus = canCloseSauda
        ? "CLOSED"
        : holdFarmerTransfer && totalSettledAfter >= Number(sauda.dueAmount || 0)
          ? "READY_FOR_TRANSFER"
        : receiptSummaryAfter.totalReceived > totalSettledAfter
          ? "READY_FOR_TRANSFER"
          : "PARTIAL";

      const settlement = await tx.saudaSettlement.create({
        data: {
          saudaEntryId: sauda.id,
          vendorAmountReceived: preview.amountToSettle,
          rentDeducted: rentAllocation.appliedAmount,
          bardanaDeducted: bardanaAllocation.appliedAmount,
          loanDeducted,
          netAmountTransferredToFarmer: remainingSettlementAmount,
          transferPaymentMode: farmerTransfer ? (body.transferPaymentMode || body.vendorPaymentMode) : holdFarmerTransfer ? "HELD" : null,
          settlementStatus,
          settledAt: settlementStatus === "CLOSED" ? new Date() : null,
          createdByUserId: session.user.id,
        },
      });

      const updatedSauda = await tx.saudaEntry.update({
        where: { id: sauda.id },
        data: {
          settlementStatus,
          status: settlementStatus === "CLOSED" ? "CLOSED" : sauda.status,
          closedAt: settlementStatus === "CLOSED" ? new Date() : sauda.closedAt,
          cancelLockedAt: sauda.cancelLockedAt || new Date(),
        },
      });

      await recordSaudaAudit(tx, {
        saudaEntryId: sauda.id,
        action: settlementStatus === "CLOSED" ? "SETTLED" : holdFarmerTransfer ? "SETTLEMENT_HELD" : "SETTLEMENT_UPDATED",
        fromStatus: sauda.status,
        toStatus: updatedSauda.status,
        fromSettlementStatus: sauda.settlementStatus,
        toSettlementStatus: updatedSauda.settlementStatus,
        note: body.note || `Settlement processed for ${sauda.saudaNumber}`,
        userId: session.user.id,
      });

      // When the sauda fully closes, retire the PENDING "Ledger" payment records that were
      // created at Nikasi time to track the sale obligation. Leaving them PENDING would
      // make the voucher list show stale "payment pending" for already-settled nikasis.
      if (settlementStatus === "CLOSED") {
        const relatedNikasis = await tx.nikasiTransaction.findMany({
          where: {
            coldStorageId,
            lotId: sauda.lotId,
            vendorId: sauda.vendorId,
            status: { not: "CANCELLED" },
          },
          select: { nikasiNumber: true },
        });
        const nikasiNumbers = relatedNikasis.map((n) => n.nikasiNumber);
        if (nikasiNumbers.length > 0) {
          await tx.payment.updateMany({
            where: {
              coldStorageId,
              direction: "INBOUND",
              status: "PENDING",
              paymentMode: "Ledger",
              reference: { in: nikasiNumbers },
            },
            data: { status: "CANCELLED" },
          });
          await tx.payment.updateMany({
            where: {
              coldStorageId,
              farmerId: sauda.farmerId,
              direction: "OUTBOUND",
              status: "PENDING",
              paymentMode: "Ledger",
              reference: { in: nikasiNumbers },
            },
            data: { status: "CANCELLED" },
          });
        }
      }

      return {
        settlement,
        sauda: updatedSauda,
        vendorReceipt: vendorReceipt?.voucher || null,
        vendorAdvanceReceipt: vendorAdvanceReceipt?.voucher || null,
        deductionVoucher,
        farmerTransfer: farmerTransfer?.voucher || null,
      };
    }, { maxWait: 3000, timeout: 12000 });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}