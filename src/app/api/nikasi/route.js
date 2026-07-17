import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { generateInvoiceNumbers, generateNikasiNumber, generateNikasiNumberWithRetry } from "@/lib/identifiers";
import { withAuth } from "@/lib/apiAuth";
import { postFarmerWithdrawalVoucher, postNikasiVoucher, reserveVoucherNumbers } from "@/lib/voucherPosting";
import { allocateBardanaBalance, calculateFarmerWithdrawalBill, deriveLedgerStatus, roundCurrency } from "@/lib/financeSettlement";
import { recordPaymentAudit, recordSaudaAudit } from "@/lib/statusHistory";
import { handleApiError } from "@/lib/apiError";
import { sendTransactionalSms } from "@/lib/notifications";
// import { broadcastAppNotification } from "@/lib/appNotifications";
import { consumeVerifiedOtp } from "@/lib/verification";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";
import { reconcileRoomCounter } from "@/lib/inventoryReconciliation";
import { LOADING_UNLOADING_LABOUR } from "@/data/contractorServices";
import { captureP2002, isP2002 } from "@/lib/p2002Monitor";

const allowedUnloadingServices = new Set([LOADING_UNLOADING_LABOUR, "Loading Labour", "Unloading Labour", "Mixed Labour", "Other"]);

function buildSaleStatus(entry, nextDispatchedPackets) {
  const totalPackets = Number(entry?.packets || 0);
  return nextDispatchedPackets >= totalPackets ? "SETTLED" : "PARTIAL";
}

function isFarmerWithdrawalDispatch(dispatchType) {
  return String(dispatchType || "").trim().toLowerCase() === "farmer withdrawal";
}

const nikasiSchema = z.object({
  nikasiDate: z.string().nullable().optional(),
  lotId: z.string().min(1),
  farmerId: z.string().min(1),
  vendorId: z.string().optional().nullable(),
  dispatchType: z.string().trim().min(2),
  dispatchTo: z.string().trim().nullable().optional(),
  unloadingContractorId: z.string().optional().nullable(),
  packetsDispatched: z.number().int().positive(),
  weightQtl: z.number().positive().optional(),
  addBardanaToBill: z.boolean().optional(),
  paymentMode: z.enum(["Cash", "Bank", "UPI", "Pay Later"]).optional().nullable(),
  paidAmount: z.number().min(0).optional(),
  vehicleNumber: z.string().trim().nullable().optional(),
  driverName: z.string().trim().nullable().optional(),
  remarkEnglish: z.string().trim().nullable().optional(),
  remarkHindi: z.string().trim().nullable().optional(),
  verificationToken: z.string().trim().optional().default(""),
});

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "50", 10)));
  const skip = (page - 1) * limit;

  // Build filter conditions
  const whereConditions = { coldStorageId };
  const status = searchParams.get("status");
  const dispatchType = searchParams.get("dispatchType");
  const farmerId = searchParams.get("farmerId");
  const vendorId = searchParams.get("vendorId");
  const lotId = searchParams.get("lotId");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");

  if (status) whereConditions.status = status;
  if (dispatchType) whereConditions.dispatchType = { contains: dispatchType, mode: "insensitive" };
  if (farmerId) whereConditions.farmerId = farmerId;
  if (vendorId) whereConditions.vendorId = vendorId;
  if (lotId) whereConditions.lotId = lotId;
  if (dateFrom || dateTo) {
    whereConditions.createdAt = {};
    if (dateFrom) whereConditions.createdAt.gte = new Date(dateFrom);
    if (dateTo) whereConditions.createdAt.lte = new Date(dateTo);
  }

  const [rows, total] = await Promise.all([
    prisma.nikasiTransaction.findMany({
      where: whereConditions,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        lot: {
          select: {
            id: true,
            amadNumber: true,
            commodity: true,
            packets: true,
          },
        },
        farmer: {
          select: {
            id: true,
            name: true,
            phone: true,
            village: true,
          },
        },
        vendor: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        unloadingContractor: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.nikasiTransaction.count({ where: whereConditions }),
  ]);

  return NextResponse.json(rows, {
    headers: { "X-Total-Count": String(total) },
  });
}

export async function POST(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  try {
    const body = await request.json();
    const data = nikasiSchema.parse(body);
    const farmerWithdrawal = isFarmerWithdrawalDispatch(data.dispatchType);

    const lot = await prisma.amadLot.findFirst({
      where: { id: data.lotId, coldStorageId },
      include: {
        dispatchItems: {
          where: { status: { not: "CANCELLED" } },
          select: { packetsDispatched: true },
        },
      },
    });

    if (!lot) {
      return NextResponse.json({ error: "Amad lot not found" }, { status: 404 });
    }

    if (lot.farmerId !== data.farmerId) {
      return NextResponse.json({ error: "Selected lot does not belong to this farmer" }, { status: 400 });
    }

    const approvalFarmer = await prisma.farmer.findUnique({
      where: { id: data.farmerId, coldStorageId },
      select: {
        id: true,
        name: true,
        phone: true,
      },
    });

    if (!approvalFarmer) {
      return NextResponse.json({ error: "Farmer not found" }, { status: 404 });
    }

    const activeSaudaEntries = await prisma.saudaEntry.findMany({
      where: {
        lotId: data.lotId,
        coldStorageId,
        status: { not: "CANCELLED" },
      },
      orderBy: { createdAt: "asc" },
    });

    const dispatchedPackets = lot.dispatchItems.reduce((sum, item) => sum + item.packetsDispatched, 0);
    const availablePackets = lot.packets - dispatchedPackets;
    const reservedPacketsOutstanding = activeSaudaEntries.reduce(
      (sum, entry) => sum + Math.max(0, Number(entry.packets || 0) - Number(entry.dispatchedPackets || 0)),
      0
    );
    const freePacketsForNonSaudaDispatch = Math.max(0, availablePackets - reservedPacketsOutstanding);

    if (data.packetsDispatched > availablePackets) {
      return NextResponse.json({ error: `Only ${availablePackets} packets are available for dispatch` }, { status: 400 });
    }

    if ((farmerWithdrawal || !data.vendorId) && data.packetsDispatched > freePacketsForNonSaudaDispatch) {
      return NextResponse.json(
        {
          error: `Only ${freePacketsForNonSaudaDispatch} packets are free for farmer/general dispatch on this lot. Remaining packets are reserved against active Sauda and can only be dispatched to the linked vendor.`,
        },
        { status: 400 }
      );
    }

    let saleAllocations = [];
    let farmerWithdrawalPayload = null;

    if (farmerWithdrawal) {
      if (data.vendorId) {
        return NextResponse.json({ error: "Farmer withdrawal cannot be linked to a vendor." }, { status: 400 });
      }

      try {
        farmerWithdrawalPayload = await calculateFarmerWithdrawalBill(prisma, {
          lotId: data.lotId,
          packetsWithdrawn: data.packetsDispatched,
          includeRemainingBardana: Boolean(data.addBardanaToBill),
          paymentMode: data.paymentMode || "Pay Later",
          paidAmount: data.paidAmount,
        });
      } catch (withdrawalError) {
        console.error("[Farmer Withdrawal Calc]", withdrawalError.message);
        return NextResponse.json({ error: "Unable to calculate farmer withdrawal bill" }, { status: 400 });
      }
    } else if (data.vendorId) {
      const saudaEntries = activeSaudaEntries.filter(
        (entry) => entry.farmerId === data.farmerId && entry.vendorId === data.vendorId
      );

      const packetsCommitted = saudaEntries.reduce(
        (sum, entry) => sum + Math.max(0, Number(entry.packets || 0) - Number(entry.dispatchedPackets || 0)),
        0
      );

      if (packetsCommitted < data.packetsDispatched) {
        return NextResponse.json(
          {
            error: `Only ${packetsCommitted} packets are linked with Sauda for this vendor on the selected lot. Create Sauda first or reduce dispatch quantity.`,
          },
          { status: 400 }
        );
      }

      let packetsToAllocate = data.packetsDispatched;
      saleAllocations = saudaEntries.reduce((allocations, entry) => {
        if (packetsToAllocate <= 0) {
          return allocations;
        }

        const availableForDispatch = Math.max(0, Number(entry.packets || 0) - Number(entry.dispatchedPackets || 0));
        const allocatedPackets = Math.min(packetsToAllocate, availableForDispatch);

        if (allocatedPackets <= 0) {
          return allocations;
        }

        packetsToAllocate -= allocatedPackets;
        allocations.push({
          id: entry.id,
          nextDispatchedPackets: Number(entry.dispatchedPackets || 0) + allocatedPackets,
          allocatedAmount: roundCurrency(allocatedPackets * Number(entry.ratePerQtl || 0)),
          nextStatus: buildSaleStatus(entry, Number(entry.dispatchedPackets || 0) + allocatedPackets),
        });
        return allocations;
      }, []);
    }

    let unloadingContractor = null;
    if (!farmerWithdrawal && data.unloadingContractorId) {
      unloadingContractor = await prisma.vendor.findFirst({
        where: { id: data.unloadingContractorId, coldStorageId },
      });

      if (!unloadingContractor) {
        return NextResponse.json({ error: "Loading/unloading labour contractor not found" }, { status: 404 });
      }

      if ((unloadingContractor.vendorSubtype || "").toLowerCase() !== "contractor") {
        return NextResponse.json({ error: "Selected unloading vendor is not marked as a contractor" }, { status: 400 });
      }

      if (!allowedUnloadingServices.has(unloadingContractor.contractorService || "")) {
        return NextResponse.json({ error: "Selected contractor is not configured for unloading service" }, { status: 400 });
      }
    }

    if (!approvalFarmer.phone) {
      return NextResponse.json(
        { error: "The selected farmer does not have a verified mobile number for Nikasi approval." },
        { status: 400 }
      );
    }

    if (!data.verificationToken) {
      return NextResponse.json(
        { error: "Nikasi OTP approval is required before saving." },
        { status: 400 }
      );
    }

    const nikasiNumber = await generateNikasiNumber(coldStorageId);
    const weightQtl = data.weightQtl ?? Number((data.packetsDispatched * 0.5).toFixed(2));
    const createdAt = data.nikasiDate ? new Date(data.nikasiDate) : undefined;
    const invoiceCount = farmerWithdrawal
      ? (farmerWithdrawalPayload?.storageRentAmount > 0 ? 1 : 0) + (farmerWithdrawalPayload?.bardanaAddedAmount > 0 ? 1 : 0)
      : (data.vendorId ? 1 : 0) + (data.unloadingContractorId ? 2 : 0);
    const invoiceNumbers = invoiceCount > 0 ? await generateInvoiceNumbers(invoiceCount, coldStorageId) : [];
    const saleAmount = roundCurrency(saleAllocations.reduce((sum, entry) => sum + entry.allocatedAmount, 0));
    const voucherNumbers = await reserveVoucherNumbers(
      farmerWithdrawal
        ? (farmerWithdrawalPayload?.storageRentAmount > 0 ? 1 : 0)
        + (farmerWithdrawalPayload?.bardanaAddedAmount > 0 ? 1 : 0)
        + (farmerWithdrawalPayload?.paidAmount > 0 ? 1 : 0)
        : (saleAmount > 0 ? 1 : 0) + (data.unloadingContractorId ? 1 : 0),
      coldStorageId
    );
    const farmerPhone = approvalFarmer.phone;
    let invoiceIndex = 0;

    const created = await prisma.$transaction(async (tx) => {
      // Consume OTP inside transaction — rolls back if anything else fails
      const verification = await consumeVerifiedOtp({
        phone: farmerPhone,
        purpose: "NIKASI_APPROVAL",
        verificationToken: data.verificationToken,
        prismaClient: tx,
      });

      if (!verification.success) {
        throw new Error(verification.error);
      }

      // Re-check inventory availability inside transaction to prevent race conditions
      const freshLot = await tx.amadLot.findUnique({
        where: { id: data.lotId },
        include: {
          dispatchItems: {
            where: { status: { not: "CANCELLED" } },
            select: { packetsDispatched: true },
          },
        },
      });
      const freshDispatched = freshLot.dispatchItems.reduce((sum, item) => sum + item.packetsDispatched, 0);
      const freshAvailable = freshLot.packets - freshDispatched;
      const freshActiveSaudaEntries = await tx.saudaEntry.findMany({
        where: {
          lotId: data.lotId,
          coldStorageId,
          status: { not: "CANCELLED" },
        },
        select: {
          packets: true,
          dispatchedPackets: true,
        },
      });
      const freshReservedPacketsOutstanding = freshActiveSaudaEntries.reduce(
        (sum, entry) => sum + Math.max(0, Number(entry.packets || 0) - Number(entry.dispatchedPackets || 0)),
        0
      );
      const freshFreePacketsForNonSaudaDispatch = Math.max(0, freshAvailable - freshReservedPacketsOutstanding);
      const willEmptyLot = data.packetsDispatched === freshAvailable;

      if (data.packetsDispatched > freshAvailable) {
        throw new Error(`Only ${freshAvailable} packets are available for dispatch`);
      }

      if ((farmerWithdrawal || !data.vendorId) && data.packetsDispatched > freshFreePacketsForNonSaudaDispatch) {
        throw new Error(
          `Only ${freshFreePacketsForNonSaudaDispatch} packets are free for farmer/general dispatch on this lot. Remaining packets are reserved against active Sauda and can only be dispatched to the linked vendor.`
        );
      }

      const nikasi = await tx.nikasiTransaction.create({
        data: {
          coldStorageId,
          nikasiNumber,
          ...(createdAt ? { createdAt } : {}),
          lotId: data.lotId,
          farmerId: data.farmerId,
          vendorId: farmerWithdrawal ? null : data.vendorId || null,
          unloadingContractorId: farmerWithdrawal ? null : data.unloadingContractorId || null,
          dispatchMode: farmerWithdrawal ? "FARMER_WITHDRAWAL" : "SALE_DISPATCH",
          storageRentAmount: farmerWithdrawalPayload?.storageRentAmount || 0,
          bardanaAddedAmount: farmerWithdrawalPayload?.bardanaAddedAmount || 0,
          totalBillAmount: farmerWithdrawalPayload?.totalBillAmount || 0,
          paymentMode: farmerWithdrawalPayload?.paymentMode || null,
          paidAmount: farmerWithdrawalPayload?.paidAmount || 0,
          balanceDueAmount: farmerWithdrawalPayload?.balanceDueAmount || 0,
          unloadingChargeAmount: 0,
          dispatchType: data.dispatchType,
          dispatchTo: farmerWithdrawal ? (data.dispatchTo || "Farmer") : (data.dispatchTo || "Dispatch"),
          packetsDispatched: data.packetsDispatched,
          weightQtl,
          vehicleNumber: farmerWithdrawal ? null : data.vehicleNumber || null,
          driverName: farmerWithdrawal ? null : data.driverName || null,
          remarkEnglish: data.remarkEnglish || null,
          remarkHindi: data.remarkHindi || null,
          status: "DISPATCHED",
          createdByUserId: session.user.id,
        },
        include: {
          lot: true,
          farmer: true,
          vendor: true,
          unloadingContractor: true,
        },
      });

      const billingSetting = await tx.billingSetting.findUnique({ where: { coldStorageId } });
      const unloadingRate = Number(unloadingContractor?.serviceChargePerPacket || billingSetting?.unloadingCharge || 0);
      const unloadingChargeAmount = !farmerWithdrawal && data.unloadingContractorId
        ? Number((data.packetsDispatched * unloadingRate).toFixed(2))
        : 0;

      if (unloadingChargeAmount > 0) {
        await tx.nikasiTransaction.update({
          where: { id: nikasi.id },
          data: { unloadingChargeAmount },
        });
        nikasi.unloadingChargeAmount = unloadingChargeAmount;
      }

      await tx.amadLot.update({
        where: { id: data.lotId },
        data: {
          status: willEmptyLot ? "DISPATCHED" : "PARTIALLY_DISPATCHED",
        },
      });

      await tx.room.update({
        where: { id: lot.roomId },
        data: {
          currentPackets: { decrement: data.packetsDispatched },
        },
      });

      if (lot.rackId) {
        await tx.rack.update({
          where: { id: lot.rackId },
          data: {
            currentPackets: { decrement: data.packetsDispatched },
          },
        });
      }

      await tx.inventoryLedger.create({
        data: {
          coldStorageId,
          lotId: data.lotId,
          roomId: lot.roomId,
          rackId: lot.rackId,
          movementType: "OUT",
          packetsChange: -data.packetsDispatched,
          weightChangeQtl: -weightQtl,
          referenceType: "NIKASI",
          referenceId: nikasi.id,
          note: `Dispatch recorded through ${nikasiNumber}`,
        },
      });

      // Immediately verify room counters inside the transaction and fix if mismatch
      try {
        await reconcileRoomCounter(lot.roomId, tx);
      } catch (err) {
        // Non-fatal: log and continue; reconciliation failures shouldn't block nikasi
        console.warn("[ReconcileRoom] Failed to reconcile after nikasi:", err instanceof Error ? err.message : err);
      }

      if (farmerWithdrawal && farmerWithdrawalPayload) {
        if (farmerWithdrawalPayload.storageRentAmount > 0) {
          const rentPaidAmount = Math.min(farmerWithdrawalPayload.paidAmount, farmerWithdrawalPayload.storageRentAmount);

          await tx.billingEntry.create({
            data: {
              coldStorageId,
              invoiceNumber: invoiceNumbers[invoiceIndex++],
              farmerId: data.farmerId,
              lotId: data.lotId,
              nikasiId: nikasi.id,
              chargeType: "RENT",
              description: `Farmer withdrawal rent for ${nikasiNumber}`,
              periodLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(createdAt || new Date()),
              amount: farmerWithdrawalPayload.storageRentAmount,
              paidAmount: rentPaidAmount,
              status: deriveLedgerStatus(farmerWithdrawalPayload.storageRentAmount, rentPaidAmount),
              createdByUserId: session.user.id,
            },
          });
        }

        if (farmerWithdrawalPayload.bardanaAddedAmount > 0) {
          const bardanaPaidAmount = Math.min(
            Math.max(0, farmerWithdrawalPayload.paidAmount - farmerWithdrawalPayload.storageRentAmount),
            farmerWithdrawalPayload.bardanaAddedAmount
          );

          await tx.billingEntry.create({
            data: {
              coldStorageId,
              invoiceNumber: invoiceNumbers[invoiceIndex++],
              farmerId: data.farmerId,
              lotId: data.lotId,
              nikasiId: nikasi.id,
              chargeType: "BARDANA",
              description: `Farmer withdrawal bardana billed for ${nikasiNumber}`,
              periodLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(createdAt || new Date()),
              amount: farmerWithdrawalPayload.bardanaAddedAmount,
              paidAmount: bardanaPaidAmount,
              status: deriveLedgerStatus(farmerWithdrawalPayload.bardanaAddedAmount, bardanaPaidAmount),
              createdByUserId: session.user.id,
            },
          });
        }

        if (farmerWithdrawalPayload.paidAmount > farmerWithdrawalPayload.storageRentAmount && farmerWithdrawalPayload.bardanaAddedAmount > 0) {
          await allocateBardanaBalance(tx, {
            farmerId: data.farmerId,
            amountToApply: farmerWithdrawalPayload.paidAmount - farmerWithdrawalPayload.storageRentAmount,
          });
        }

        await postFarmerWithdrawalVoucher(tx, {
          coldStorageId,
          voucherNumbers,
          createdByUserId: session.user.id,
          nikasi,
          storageRentAmount: farmerWithdrawalPayload.storageRentAmount,
          bardanaAmount: farmerWithdrawalPayload.bardanaAddedAmount,
          paymentReceivedAmount: farmerWithdrawalPayload.paidAmount,
          paymentMode: farmerWithdrawalPayload.paymentMode,
        });

        return nikasi;
      }

      if (data.vendorId) {
        const dueDates = activeSaudaEntries
          .filter((entry) => saleAllocations.some((allocation) => allocation.id === entry.id))
          .map((entry) => entry.paymentDueDate)
          .filter(Boolean)
          .sort((left, right) => new Date(left) - new Date(right));

        for (const allocation of saleAllocations) {
          const saudaEntry = activeSaudaEntries.find((entry) => entry.id === allocation.id);
          await tx.saudaEntry.update({
            where: { id: allocation.id },
            data: {
              dispatchedPackets: allocation.nextDispatchedPackets,
              status: allocation.nextStatus,
              cancelLockedAt: createdAt || nikasi.createdAt,
            },
          });

          await recordSaudaAudit(tx, {
            saudaEntryId: allocation.id,
            action: "NIKASI_STARTED",
            fromStatus: saudaEntry?.status,
            toStatus: allocation.nextStatus,
            fromSettlementStatus: saudaEntry?.settlementStatus,
            toSettlementStatus: saudaEntry?.settlementStatus,
            note: `Nikasi ${nikasiNumber} allocated against Sauda ${saudaEntry?.saudaNumber || allocation.id}`,
            userId: session.user.id,
          });
        }

        await tx.billingEntry.create({
          data: {
            coldStorageId,
            invoiceNumber: invoiceNumbers[invoiceIndex++],
            vendorId: data.vendorId,
            lotId: data.lotId,
            nikasiId: nikasi.id,
            chargeType: "OTHER",
            description: `Commodity sale against ${nikasiNumber}`,
            periodLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(createdAt || new Date()),
            amount: saleAmount,
            paidAmount: 0,
            status: "PENDING",
            dueDate: dueDates[0] || null,
            createdByUserId: session.user.id,
          },
        });

        if (saleAmount > 0) {
          const farmerPayment = await tx.payment.create({
            data: {
              coldStorageId,
              farmerId: data.farmerId,
              direction: "OUTBOUND",
              status: "PENDING",
              amount: saleAmount,
              paymentMode: "Ledger",
              reference: nikasiNumber,
              note: `Sale credit posted for ${nikasiNumber}`,
              createdByUserId: session.user.id,
            },
          });

          await recordPaymentAudit(tx, {
            paymentId: farmerPayment.id,
            action: "CREATED",
            toStatus: farmerPayment.status,
            note: `Pending farmer payment created for ${nikasiNumber}`,
            userId: session.user.id,
          });

          const vendorPayment = await tx.payment.create({
            data: {
              coldStorageId,
              vendorId: data.vendorId,
              direction: "INBOUND",
              status: "PENDING",
              amount: saleAmount,
              paymentMode: "Ledger",
              reference: nikasiNumber,
              note: `Commodity purchase booked for ${nikasiNumber}`,
              createdByUserId: session.user.id,
            },
          });

          await recordPaymentAudit(tx, {
            paymentId: vendorPayment.id,
            action: "CREATED",
            toStatus: vendorPayment.status,
            note: `Pending vendor receivable created for ${nikasiNumber}`,
            userId: session.user.id,
          });
        }
      }

      if (unloadingContractor && unloadingChargeAmount > 0) {
        await tx.billingEntry.create({
          data: {
            coldStorageId,
            invoiceNumber: invoiceNumbers[invoiceIndex++],
            farmerId: data.farmerId,
            lotId: data.lotId,
            nikasiId: nikasi.id,
            chargeType: "UNLOADING",
            description: `${unloadingContractor.contractorService || LOADING_UNLOADING_LABOUR} charges for ${nikasiNumber} through ${unloadingContractor.name}`,
            periodLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(createdAt || new Date()),
            amount: unloadingChargeAmount,
            paidAmount: 0,
            status: deriveLedgerStatus(unloadingChargeAmount, 0),
            createdByUserId: session.user.id,
          },
        });

        await tx.billingEntry.create({
          data: {
            coldStorageId,
            invoiceNumber: invoiceNumbers[invoiceIndex++],
            vendorId: unloadingContractor.id,
            lotId: data.lotId,
            nikasiId: nikasi.id,
            chargeType: "OTHER",
            description: `Contractor payable for ${unloadingContractor.contractorService || LOADING_UNLOADING_LABOUR} on Nikasi ${nikasiNumber}`,
            periodLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(createdAt || new Date()),
            amount: unloadingChargeAmount,
            paidAmount: 0,
            status: deriveLedgerStatus(unloadingChargeAmount, 0),
            createdByUserId: session.user.id,
          },
        });
      }

      await postNikasiVoucher(tx, {
        coldStorageId,
        voucherNumbers,
        createdByUserId: session.user.id,
        nikasi,
        saleAmount,
        unloadingChargeAmount,
        dispatchType: data.dispatchType,
      });

      return nikasi;
    }, {
      maxWait: 5000,
      timeout: 10000 // 10 seconds should be sufficient for most operations
    });

    if (created.farmer?.phone) {
      sendTransactionalSms({
        coldStorageId,
        eventType: "NIKASI_CREATED",
        recipientPhone: created.farmer.phone,
        recipientName: created.farmer.name,
        message: `Annsetu Nikasi: ${created.nikasiNumber}, ${created.packetsDispatched} packets dispatched from lot ${created.lot?.amadNumber || "-"}.`,
        relatedModel: "NikasiTransaction",
        relatedId: created.id,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    if (created.vendor?.phone) {
      sendTransactionalSms({
        coldStorageId,
        eventType: "NIKASI_VENDOR_ALERT",
        recipientPhone: created.vendor.phone,
        recipientName: created.vendor.name,
        message: `Annsetu dispatch booked for ${created.vendor.name}: Nikasi ${created.nikasiNumber}, ${created.packetsDispatched} packets.`,
        relatedModel: "NikasiTransaction",
        relatedId: created.id,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    // broadcastAppNotification({
    //   coldStorageId,
    //   title: "Nikasi Dispatch Created",
    //   message: `Nikasi ${created.nikasiNumber}: ${created.packetsDispatched} packets dispatched from lot ${created.lot?.amadNumber || "-"}.`,
    //   icon: "nikasi",
    //   actionUrl: `/dispatch`,
    // }).catch(() => {});

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    // Monitor P2002 unique constraint violations
    if (isP2002(error)) {
      captureP2002(error, {
        context: "Create Nikasi - POST /api/nikasi",
        coldStorageId,
        userId: session?.user?.id,
        meta: {
          dispatchType: data?.dispatchType,
          packetsDispatched: data?.packetsDispatched,
        },
      });
    }
    return handleApiError(error);
  }
}
