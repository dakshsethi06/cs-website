import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { generateSaudaNumber, generateSaudaNumbers, generateSaudaNumbersWithRetry } from "@/lib/identifiers";
import { withAuth } from "@/lib/apiAuth";
import { postSaudaAdvanceVoucher, reserveVoucherNumbers } from "@/lib/voucherPosting";
import { deriveSaudaDueState, roundCurrency } from "@/lib/financeSettlement";
import { recordSaudaAudit } from "@/lib/statusHistory";
import { handleApiError } from "@/lib/apiError";
import { sendTransactionalSms } from "@/lib/notifications";
import { consumeVerifiedOtp } from "@/lib/verification";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";
import { captureP2002, isP2002 } from "@/lib/p2002Monitor";
import { reconcileRoomCounter } from "@/lib/inventoryReconciliation";

const saudaLineSchema = z.object({
  lotId: z.string().min(1),
  farmerId: z.string().min(1),
  packets: z.number().int().positive(),
  weightQtl: z.number().positive().optional(),
  ratePerPacket: z.number().positive(),
  advanceAmount: z.number().min(0).optional(),
  advanceSettledIn: z.enum(["FARMER", "COLD_STORAGE"]).optional().default("FARMER"),
  paymentDueDays: z.number().int().positive().optional(),
});

const singleSaudaSchema = z.object({
  saudaDate: z.string().nullable().optional(),
  lotId: z.string().min(1),
  farmerId: z.string().min(1),
  vendorId: z.string().min(1),
  packets: z.number().int().positive(),
  weightQtl: z.number().positive().optional(),
  ratePerPacket: z.number().positive(),
  advanceAmount: z.number().min(0).optional(),
  advanceSettledIn: z.enum(["FARMER", "COLD_STORAGE"]).optional().default("FARMER"),
  paymentDueDays: z.number().int().positive().optional(),
  destination: z.string().trim().nullable().optional(),
  noteEnglish: z.string().trim().nullable().optional(),
  noteHindi: z.string().trim().nullable().optional(),
  verificationToken: z.string().trim().optional().default(""),
});

const batchSaudaSchema = z.object({
  saudaDate: z.string().nullable().optional(),
  vendorId: z.string().min(1),
  advanceAmount: z.number().min(0).optional(),
  paymentDueDays: z.number().int().positive().optional(),
  destination: z.string().trim().nullable().optional(),
  noteEnglish: z.string().trim().nullable().optional(),
  noteHindi: z.string().trim().nullable().optional(),
  verificationToken: z.string().trim().optional().default(""),
  items: z.array(saudaLineSchema).min(1),
});

function normalizeRequestBody(body) {
  if (Array.isArray(body?.items)) {
    const data = batchSaudaSchema.parse(body);
    return { isBatch: true, data };
  }

  const data = singleSaudaSchema.parse(body);
  return {
    isBatch: false,
    data: {
      saudaDate: data.saudaDate,
      vendorId: data.vendorId,
      advanceAmount: data.advanceAmount,
      paymentDueDays: data.paymentDueDays,
      destination: data.destination,
      noteEnglish: data.noteEnglish,
      noteHindi: data.noteHindi,
      items: [
        {
          lotId: data.lotId,
          farmerId: data.farmerId,
          packets: data.packets,
          weightQtl: data.weightQtl,
          ratePerPacket: data.ratePerPacket,
          advanceAmount: data.advanceAmount,
          advanceSettledIn: data.advanceSettledIn,
          paymentDueDays: data.paymentDueDays,
        },
      ],
    },
  };
}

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
  const vendorId = searchParams.get("vendorId");
  const farmerId = searchParams.get("farmerId");
  const lotId = searchParams.get("lotId");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");
  const saudaNumber = searchParams.get("saudaNumber");

  if (status) whereConditions.status = status;
  if (vendorId) whereConditions.vendorId = vendorId;
  if (farmerId) whereConditions.farmerId = farmerId;
  if (lotId) whereConditions.lotId = lotId;
  if (saudaNumber) whereConditions.saudaNumber = saudaNumber;
  if (dateFrom || dateTo) {
    whereConditions.createdAt = {};
    if (dateFrom) whereConditions.createdAt.gte = new Date(dateFrom);
    if (dateTo) whereConditions.createdAt.lte = new Date(dateTo);
  }

  const [rows, total] = await Promise.all([
    prisma.saudaEntry.findMany({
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
      },
    }),
    prisma.saudaEntry.count({ where: whereConditions }),
  ]);

  // Batch-aggregate vendor payments based on filtered rows
  const saudaNumbers = rows.map((r) => r.saudaNumber).filter(Boolean);
  const paymentSums = saudaNumbers.length
    ? await prisma.payment.groupBy({
      by: ["reference"],
      where: {
        coldStorageId,
        direction: "INBOUND",
        status: { not: "CANCELLED" },
        reference: { in: saudaNumbers },
      },
      _sum: { amount: true },
    })
    : [];
  const paymentMap = new Map(paymentSums.map((p) => [p.reference, Number(p._sum.amount || 0)]));

  return NextResponse.json(
    rows.map((row) => {
      const totalVendorReceived = paymentMap.get(row.saudaNumber) || 0;
      return {
        ...row,
        ...deriveSaudaDueState(row),
        totalVendorReceived,
        dueAmount: Math.max(0, Number(row.dueAmount || 0) - totalVendorReceived),
      };
    }),
    { headers: { "X-Total-Count": String(total) } }
  );
}

export async function POST(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  try {
    const body = await request.json();
    const { isBatch, data } = normalizeRequestBody(body);
    const itemLotIds = data.items.map((item) => item.lotId);
    const uniqueLotIds = new Set(itemLotIds);

    if (uniqueLotIds.size !== itemLotIds.length) {
      return NextResponse.json({ error: "Please use each lot only once in a Sauda receipt." }, { status: 400 });
    }

    const [lots, vendor, reservedPacketsByLot] = await Promise.all([
      prisma.amadLot.findMany({
        where: { id: { in: [...uniqueLotIds] }, coldStorageId },
        include: {
          dispatchItems: {
            where: { status: { not: "CANCELLED" } },
            select: { packetsDispatched: true },
          },
        },
      }),
      prisma.vendor.findUnique({ where: { id: data.vendorId, coldStorageId } }),
      prisma.saudaEntry.groupBy({
        by: ["lotId"],
        where: {
          coldStorageId,
          lotId: { in: [...uniqueLotIds] },
          status: { not: "CANCELLED" },
        },
        _sum: {
          packets: true,
        },
      }),
    ]);

    if (lots.length !== uniqueLotIds.size) {
      return NextResponse.json({ error: "One or more selected Amad lots were not found" }, { status: 404 });
    }

    if (!vendor) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    if ((vendor.vendorSubtype || "").toLowerCase() === "contractor") {
      return NextResponse.json({ error: "Contractors cannot be used as Sauda buyers" }, { status: 400 });
    }

    const lotMap = new Map(lots.map((lot) => [lot.id, lot]));
    const reservedPacketsMap = new Map(
      reservedPacketsByLot.map((entry) => [entry.lotId, Number(entry._sum.packets || 0)])
    );

    const preparedItems = data.items.map((item) => {
      const lot = lotMap.get(item.lotId);
      if (!lot) {
        throw new Error("Selected Amad lot not found");
      }

      if (lot.farmerId !== item.farmerId) {
        throw new Error("Selected lot does not belong to the chosen farmer");
      }

      const dispatchedPackets = lot.dispatchItems.reduce((sum, dispatchItem) => sum + dispatchItem.packetsDispatched, 0);
      const reservedPackets = reservedPacketsMap.get(item.lotId) || 0;
      const availablePackets = lot.packets - dispatchedPackets - reservedPackets;

      if (item.packets > availablePackets) {
        throw new Error(`Only ${availablePackets} packets are currently free for lot ${lot.amadNumber}.`);
      }

      const weightQtl = item.weightQtl ?? roundCurrency(item.packets * 0.5);
      const grossAmount = roundCurrency(item.packets * item.ratePerPacket);

      return {
        lot,
        farmerId: item.farmerId,
        packets: item.packets,
        weightQtl,
        ratePerQtl: item.ratePerPacket,
        advanceAmount: item.advanceAmount,
        advanceSettledIn: item.advanceSettledIn ?? "FARMER",
        paymentDueDays: item.paymentDueDays ?? data.paymentDueDays,
        grossAmount,
      };
    });

    const totalGross = roundCurrency(preparedItems.reduce((sum, item) => sum + item.grossAmount, 0));

    let allocatedAdvances = [];
    const hasItemSpecificAdvances = data.items.some((item) => item.advanceAmount !== undefined && item.advanceAmount > 0);

    if (hasItemSpecificAdvances) {
      allocatedAdvances = data.items.map((item) => roundCurrency(item.advanceAmount || 0));
    } else {
      const topLevelAdvance = roundCurrency(data.advanceAmount || 0);
      let remainingAdvance = topLevelAdvance;
      allocatedAdvances = preparedItems.map((item, index) => {
        if (index === preparedItems.length - 1) {
          return roundCurrency(remainingAdvance);
        }

        const allocated = totalGross > 0 ? roundCurrency((topLevelAdvance * item.grossAmount) / totalGross) : 0;
        remainingAdvance = roundCurrency(remainingAdvance - allocated);
        return allocated;
      });
    }

    const totalAdvance = roundCurrency(allocatedAdvances.reduce((sum, advance) => sum + advance, 0));

    if (totalAdvance > totalGross) {
      return NextResponse.json({ error: "Advance amount cannot exceed gross value." }, { status: 400 });
    }

    if (!vendor.phone) {
      return NextResponse.json(
        { error: "The selected vendor does not have a mobile number for Sauda approval." },
        { status: 400 }
      );
    }

    if (!data.verificationToken) {
      return NextResponse.json(
        { error: "Sauda OTP approval is required before saving." },
        { status: 400 }
      );
    }

    const saudaNumbers = isBatch
      ? await generateSaudaNumbers(preparedItems.length, coldStorageId)
      : [await generateSaudaNumber(coldStorageId)];
    const advanceVoucherNumbers = await reserveVoucherNumbers(allocatedAdvances.filter((amount) => amount > 0).length, coldStorageId);
    const createdAt = data.saudaDate ? new Date(data.saudaDate) : undefined;
    const vendorPhone = vendor.phone;

    const createdEntries = await prisma.$transaction(async (tx) => {
      // Consume OTP inside transaction — rolls back if anything else fails
      const verification = await consumeVerifiedOtp({
        phone: vendorPhone,
        purpose: "SAUDA_APPROVAL",
        verificationToken: data.verificationToken,
        prismaClient: tx,
      });

      if (!verification.success) {
        throw new Error(verification.error);
      }

      // Re-check lot availability inside transaction to prevent race conditions
      const freshLots = await tx.amadLot.findMany({
        where: { id: { in: [...uniqueLotIds] }, coldStorageId },
        include: {
          dispatchItems: {
            where: { status: { not: "CANCELLED" } },
            select: { packetsDispatched: true },
          },
        },
      });
      const freshLotMap = new Map(freshLots.map((l) => [l.id, l]));
      const freshReserved = await tx.saudaEntry.groupBy({
        by: ["lotId"],
        where: { coldStorageId, lotId: { in: [...uniqueLotIds] }, status: { not: "CANCELLED" } },
        _sum: { packets: true },
      });
      const freshReservedMap = new Map(freshReserved.map((r) => [r.lotId, Number(r._sum.packets || 0)]));

      for (const item of preparedItems) {
        const fl = freshLotMap.get(item.lot.id);
        if (!fl) throw new Error("Selected Amad lot not found");
        const dispatched = fl.dispatchItems.reduce((s, d) => s + d.packetsDispatched, 0);
        const reserved = freshReservedMap.get(item.lot.id) || 0;
        const available = fl.packets - dispatched - reserved;
        if (item.packets > available) {
          throw new Error(`Only ${available} packets are currently free for lot ${fl.amadNumber}.`);
        }
      }

      const entries = [];
      let advanceVoucherIndex = 0;

      for (const [index, item] of preparedItems.entries()) {
        const advanceAmount = allocatedAdvances[index];
        const dueAmount = roundCurrency(item.grossAmount - advanceAmount);
        const status = dueAmount <= 0 ? "SETTLED" : advanceAmount > 0 ? "PARTIAL" : "OPEN";
        const paymentDueDays = item.paymentDueDays ?? null;
        const paymentDueDate = paymentDueDays
          ? new Date((createdAt || new Date()).getTime() + paymentDueDays * 24 * 60 * 60 * 1000)
          : null;

        const createdEntry = await tx.saudaEntry.create({
          data: {
            coldStorageId,
            saudaNumber: saudaNumbers[index],
            ...(createdAt ? { createdAt } : {}),
            lotId: item.lot.id,
            farmerId: item.farmerId,
            vendorId: data.vendorId,
            commodity: item.lot.commodity,
            variety: item.lot.kism || null,
            packets: item.packets,
            weightQtl: item.weightQtl,
            ratePerQtl: item.ratePerQtl,
            grossAmount: item.grossAmount,
            advanceAmount,
            advanceSettledIn: item.advanceSettledIn || "FARMER",
            dueAmount,
            paymentDueDays,
            paymentDueDate,
            destination: data.destination || null,
            status,
            settlementStatus: dueAmount <= 0 ? "CLOSED" : "PENDING",
            noteEnglish: data.noteEnglish || null,
            noteHindi: data.noteHindi || null,
            createdByUserId: session.user.id,
          },
          include: {
            lot: true,
            farmer: true,
            vendor: true,
          },
        });

        await recordSaudaAudit(tx, {
          saudaEntryId: createdEntry.id,
          action: "CREATED",
          toStatus: createdEntry.status,
          toSettlementStatus: createdEntry.settlementStatus,
          note: `Sauda ${createdEntry.saudaNumber} created`,
          userId: session.user.id,
        });

        // Sync room counter inside transaction for the affected lot's room
        try {
          await reconcileRoomCounter(item.lot.roomId, tx);
        } catch (err) {
          console.warn("[ReconcileRoom] Failed to reconcile after sauda:", err instanceof Error ? err.message : err);
        }

        if (advanceAmount > 0) {
          await postSaudaAdvanceVoucher(tx, {
            coldStorageId,
            voucherNumber: advanceVoucherNumbers[advanceVoucherIndex++],
            createdByUserId: session.user.id,
            saudaEntryId: createdEntry.id,
            farmerId: createdEntry.farmerId,
            vendorId: createdEntry.vendorId,
            lotId: createdEntry.lotId,
            advanceAmount,
            voucherDate: createdAt || createdEntry.createdAt,
            narration: `Advance booked against ${createdEntry.saudaNumber}`,
          });
        }

        entries.push(createdEntry);
      }

      return entries;
    });

    for (const entry of createdEntries) {
      if (entry.farmer?.phone) {
        await sendTransactionalSms({
          coldStorageId,
          eventType: "SAUDA_FARMER_ALERT",
          recipientPhone: entry.farmer.phone,
          recipientName: entry.farmer.name,
          message: `Annsetu Sauda ${entry.saudaNumber}: ${entry.packets} packets agreed at Rs ${entry.ratePerQtl}/packet. Advance Rs ${entry.advanceAmount}.`,
          relatedModel: "SaudaEntry",
          relatedId: entry.id,
          createdByUserId: session.user.id,
        });
      }

      if (entry.vendor?.phone) {
        await sendTransactionalSms({
          coldStorageId,
          eventType: "SAUDA_VENDOR_ALERT",
          recipientPhone: entry.vendor.phone,
          recipientName: entry.vendor.name,
          message: `Annsetu Sauda ${entry.saudaNumber} created for ${entry.vendor.name}: ${entry.packets} packets of ${entry.commodity}.`,
          relatedModel: "SaudaEntry",
          relatedId: entry.id,
          createdByUserId: session.user.id,
        });
      }
    }

    if (!isBatch) {
      return NextResponse.json(createdEntries[0], { status: 201 });
    }

    return NextResponse.json(
      {
        receiptNumber: saudaNumbers[0],
        entries: createdEntries,
        summary: {
          totalGross,
          totalAdvance,
          totalDue: roundCurrency(totalGross - totalAdvance),
          totalPackets: preparedItems.reduce((sum, item) => sum + item.packets, 0),
          totalWeightQtl: roundCurrency(preparedItems.reduce((sum, item) => sum + item.weightQtl, 0)),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    // Monitor P2002 unique constraint violations
    if (isP2002(error)) {
      captureP2002(error, {
        context: "Create Sauda - POST /api/sauda",
        coldStorageId,
        userId: session?.user?.id,
        meta: {
          isBatch,
          itemCount: data?.items?.length,
          vendorId: data?.vendorId,
        },
      });
    }
    return handleApiError(error);
  }
}
