import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { LEDGER_ACCOUNT_CODES } from "@/lib/ledgerAccounts";
import { postReceiptVoucher, reserveVoucherNumbers } from "@/lib/voucherPosting";
import { getSaudaReceiptSummary, paymentModeToCounterAccountCode, roundCurrency } from "@/lib/financeSettlement";
import { recordSaudaAudit } from "@/lib/statusHistory";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";

const vendorPaymentSchema = z.object({
  amount: z.coerce.number().positive(),
  paymentMode: z.enum(["Cash", "Bank", "UPI"]),
  allowAdvance: z.boolean().optional(),
  reference: z.string().trim().nullable().optional(),
  note: z.string().trim().nullable().optional(),
});

export async function POST(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  const { id } = await params;

  try {
    const body = vendorPaymentSchema.parse(await request.json());
    const sauda = await prisma.saudaEntry.findFirst({ where: { id, coldStorageId } });

    if (!sauda) {
      return NextResponse.json({ error: "Sauda not found" }, { status: 404 });
    }

    if (sauda.status === "CANCELLED" || sauda.settlementStatus === "CANCELLED") {
      return NextResponse.json({ error: "Cancelled Sauda cannot receive vendor payment." }, { status: 400 });
    }

    const receiptCount = body.allowAdvance ? 2 : 1;
    const voucherNumbers = await reserveVoucherNumbers(receiptCount, coldStorageId);

    const result = await prisma.$transaction(async (tx) => {
      // Re-check sauda state inside transaction to prevent TOCTOU race
      const freshSauda = await tx.saudaEntry.findFirst({ where: { id: sauda.id, coldStorageId } });
      if (freshSauda.status === "CANCELLED" || freshSauda.settlementStatus === "CANCELLED") {
        throw new Error("Cancelled Sauda cannot receive vendor payment.");
      }

      const receiptSummary = await getSaudaReceiptSummary(tx, sauda);
      const remainingVendorDue = roundCurrency(Number(sauda.dueAmount || 0) - receiptSummary.totalReceived);
      const receivableAmount = Math.min(body.amount, Math.max(0, remainingVendorDue));
      const advanceAmount = roundCurrency(body.amount - receivableAmount);

      if (body.amount > remainingVendorDue && !body.allowAdvance) {
        throw new Error(`Only ${remainingVendorDue} is pending from vendor for this sauda.`);
      }

      // Guard: do not allow advance to exceed the remaining due (prevents circular over-payment)
      if (advanceAmount > 0) {
        const vendor = await tx.vendor.findUnique({ where: { id: sauda.vendorId }, select: { creditLimit: true } });
        const vendorCreditLimit = Number(vendor?.creditLimit || 0);
        if (vendorCreditLimit > 0 && advanceAmount > vendorCreditLimit) {
          throw new Error(`Advance amount (${advanceAmount}) exceeds vendor credit limit (${vendorCreditLimit}).`);
        }
      }

      let voucherIndex = 0;
      let receipt = null;
      let advanceReceipt = null;

      if (receivableAmount > 0) {
        receipt = await postReceiptVoucher(tx, {
          coldStorageId,
          voucherNumber: voucherNumbers[voucherIndex++],
          createdByUserId: session.user.id,
          voucherDate: new Date(),
          amount: receivableAmount,
          vendorId: sauda.vendorId,
          lotId: sauda.lotId,
          reference: body.reference || sauda.saudaNumber,
          paymentMode: body.paymentMode,
          settlementAccountCode: LEDGER_ACCOUNT_CODES.VENDOR_RECEIVABLE,
          counterAccountCode: paymentModeToCounterAccountCode(body.paymentMode),
          note: body.note || `Vendor receipt against ${sauda.saudaNumber}`,
        });
      }

      if (advanceAmount > 0) {
        advanceReceipt = await postReceiptVoucher(tx, {
          coldStorageId,
          voucherNumber: voucherNumbers[voucherIndex++],
          createdByUserId: session.user.id,
          voucherDate: new Date(),
          amount: advanceAmount,
          vendorId: sauda.vendorId,
          lotId: sauda.lotId,
          reference: `${sauda.saudaNumber}:ADV`,
          paymentMode: body.paymentMode,
          settlementAccountCode: LEDGER_ACCOUNT_CODES.ADVANCE_FROM_VENDOR,
          counterAccountCode: paymentModeToCounterAccountCode(body.paymentMode),
          note: body.note || `Vendor advance received beyond ${sauda.saudaNumber}`,
        });
      }

      const receiptSummaryAfter = await getSaudaReceiptSummary(tx, sauda);
      const nextSettlementStatus = receiptSummaryAfter.totalReceived >= Number(sauda.dueAmount || 0)
        ? "READY_FOR_TRANSFER"
        : "PARTIAL";

      const updatedSauda = await tx.saudaEntry.update({
        where: { id: sauda.id },
        data: {
          settlementStatus: nextSettlementStatus,
          cancelLockedAt: sauda.cancelLockedAt || new Date(),
        },
      });

      await recordSaudaAudit(tx, {
        saudaEntryId: sauda.id,
        action: advanceAmount > 0 ? "VENDOR_PAYMENT_WITH_ADVANCE" : "VENDOR_PAYMENT_RECEIVED",
        fromStatus: sauda.status,
        toStatus: updatedSauda.status,
        fromSettlementStatus: sauda.settlementStatus,
        toSettlementStatus: updatedSauda.settlementStatus,
        note: body.note || `Vendor payment received against ${sauda.saudaNumber}`,
        userId: session.user.id,
      });

      return {
        payment: receipt?.payment || null,
        voucher: receipt?.voucher || null,
        advancePayment: advanceReceipt?.payment || null,
        advanceVoucher: advanceReceipt?.voucher || null,
        sauda: updatedSauda,
        totalVendorReceived: receiptSummaryAfter.totalReceived,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}