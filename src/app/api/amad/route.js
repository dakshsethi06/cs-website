import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { deriveMarka, generateInvoiceNumbers, generateUniqueFiveDigitNumber } from "@/lib/identifiers";
import { withAuth } from "@/lib/apiAuth";
import { postAmadVoucher, reserveVoucherNumbers } from "@/lib/voucherPosting";
import { deriveLedgerStatus } from "@/lib/financeSettlement";
import { handleApiError } from "@/lib/apiError";
import { sendTransactionalSms } from "@/lib/notifications";
// import { broadcastAppNotification } from "@/lib/appNotifications";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";
import { reconcileRoomCounter } from "@/lib/inventoryReconciliation";
import { LOADING_UNLOADING_LABOUR } from "@/data/contractorServices";


const allowedLoadingServices = new Set([LOADING_UNLOADING_LABOUR, "Loading Labour", "Unloading Labour", "Mixed Labour", "Other"]);

const amadSchema = z.object({
  amadNumber: z.string().regex(/^\d{5}$/).optional(),
  amadDate: z.string().nullable().optional(),
  farmerId: z.string().min(1),
  roomId: z.string().min(1),
  rackId: z.string().optional().nullable(),
  manualRackCode: z.string().trim().nullable().optional(),
  commodity: z.string().trim().min(2),
  kism: z.string().trim().nullable().optional(),
  source: z.string().trim().nullable().optional(),
  grading: z.string().trim().nullable().optional(),
  packets: z.number().int().positive(),
  weightQtl: z.number().positive().optional(),
  bardanaType: z.string().trim().nullable().optional(),
  vehicleNumber: z.string().trim().nullable().optional(),
  loadingContractorId: z.string().optional().nullable(),
  goodsCondition: z.string().trim().nullable().optional(),
  remarkEnglish: z.string().trim().nullable().optional(),
  remarkHindi: z.string().trim().nullable().optional(),
  allocations: z.array(z.object({
    roomId: z.string().min(1),
    rackId: z.string().optional().nullable(),
    packets: z.number().int().positive(),
  })).optional(),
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
  const commodity = searchParams.get("commodity");
  const farmerId = searchParams.get("farmerId");
  const roomId = searchParams.get("roomId");
  const amadNumber = searchParams.get("amadNumber");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");

  if (status) whereConditions.status = status;
  if (commodity) whereConditions.commodity = { contains: commodity, mode: "insensitive" };
  if (farmerId) whereConditions.farmerId = farmerId;
  if (roomId) whereConditions.roomId = roomId;
  if (amadNumber) whereConditions.amadNumber = amadNumber;
  if (dateFrom || dateTo) {
    whereConditions.createdAt = {};
    if (dateFrom) whereConditions.createdAt.gte = new Date(dateFrom);
    if (dateTo) whereConditions.createdAt.lte = new Date(dateTo);
  }

  const [lots, total] = await Promise.all([
    prisma.amadLot.findMany({
      where: whereConditions,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        inventoryLogs: {
          include: {
            room: {
              select: {
                id: true,
                name: true,
              },
            },
            rack: {
              select: {
                id: true,
                code: true,
              },
            },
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
        room: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        rack: {
          select: {
            id: true,
            code: true,
          },
        },
        loadingContractor: {
          select: {
            id: true,
            name: true,
          },
        },
        dispatchItems: {
          select: {
            id: true,
            packetsDispatched: true,
            status: true,
          },
        },
        saudaEntries: {
          where: { status: { not: "CANCELLED" } },
          select: {
            packets: true,
            dispatchedPackets: true,
          },
        },
      },
    }),
    prisma.amadLot.count({ where: whereConditions }),
  ]);

  const shaped = lots.map((lot) => {
    const dispatchedPackets = lot.dispatchItems
      .filter((item) => item.status !== "CANCELLED")
      .reduce((sum, item) => sum + item.packetsDispatched, 0);
    const dispatchablePackets = Math.max(0, lot.packets - dispatchedPackets);
    const reservedPacketsOutstanding = lot.saudaEntries.reduce(
      (sum, entry) => sum + Math.max(0, Number(entry.packets || 0) - Number(entry.dispatchedPackets || 0)),
      0
    );
    const packetsFreeForWithdrawal = Math.max(0, dispatchablePackets - reservedPacketsOutstanding);

    return {
      ...lot,
      packetsDispatchable: dispatchablePackets,
      packetsFreeForWithdrawal,
      saudaReservedPackets: reservedPacketsOutstanding,
      packetsAvailable: packetsFreeForWithdrawal,
    };
  });

  return NextResponse.json(shaped, {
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
    const data = amadSchema.parse(body);

    const [room, farmer, rack, existingLot, loadingContractor] = await Promise.all([
      prisma.room.findFirst({
        where: { id: data.roomId, coldStorageId },
      }),
      prisma.farmer.findFirst({
        where: { id: data.farmerId, coldStorageId },
        select: { id: true, name: true, phone: true },
      }),
      data.rackId
        ? prisma.rack.findFirst({ where: { id: data.rackId, roomId: data.roomId } })
        : null,
      data.amadNumber
        ? prisma.amadLot.findUnique({
          where: { coldStorageId_amadNumber: { coldStorageId, amadNumber: data.amadNumber } },
          select: { id: true },
        })
        : null,
      data.loadingContractorId
        ? prisma.vendor.findFirst({ where: { id: data.loadingContractorId, coldStorageId } })
        : null,
    ]);

    // Tenant-scoped pre-validation (fast-fail outside transaction)
    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    if (!farmer) {
      return NextResponse.json({ error: "Farmer not found" }, { status: 404 });
    }

    if (data.rackId && !rack) {
      return NextResponse.json({ error: "Rack not found" }, { status: 404 });
    }

    if (existingLot) {
      return NextResponse.json(
        { error: "Generated Amad number already exists. Please retry." },
        { status: 409 }
      );
    }

    if (data.loadingContractorId) {
      if (!loadingContractor) {
        return NextResponse.json({ error: "Loading/unloading labour contractor not found" }, { status: 404 });
      }

      if ((loadingContractor.vendorSubtype || "").toLowerCase() !== "contractor") {
        return NextResponse.json(
          { error: "Selected loading vendor is not marked as a contractor" },
          { status: 400 }
        );
      }

      if (!allowedLoadingServices.has(loadingContractor.contractorService || "")) {
        return NextResponse.json(
          { error: "Selected contractor is not configured for loading service" },
          { status: 400 }
        );
      }
    }

    const amadNumber = data.amadNumber || await generateUniqueFiveDigitNumber("amadLot", "amadNumber", coldStorageId);
    const marka = deriveMarka(amadNumber, data.packets);
    const weightQtl = data.weightQtl ?? Number((data.packets * 0.5).toFixed(2));
    const createdAt = data.amadDate ? new Date(data.amadDate) : undefined;
    const invoiceNumbers = await generateInvoiceNumbers(data.loadingContractorId ? 3 : 1, coldStorageId);
    const voucherNumbers = await reserveVoucherNumbers(data.loadingContractorId ? 2 : 1, coldStorageId);
    let invoiceIndex = 0;

    const created = await prisma.$transaction(async (tx) => {
      const allocations = (data.allocations && data.allocations.length > 0)
        ? data.allocations
        : [{ roomId: data.roomId, rackId: data.rackId, packets: data.packets }];

      // Re-check room capacity inside transaction to prevent race conditions
      for (const alloc of allocations) {
        const freshRoom = await tx.room.findFirst({ where: { id: alloc.roomId, coldStorageId } });
        if (!freshRoom) {
          throw new Error("Room not found");
        }
        if (freshRoom.currentPackets + alloc.packets > freshRoom.capacityPackets) {
          throw new Error(`Room ${freshRoom.name} capacity exceeded`);
        }

        if (alloc.rackId) {
          const freshRack = await tx.rack.findFirst({ where: { id: alloc.rackId, room: { coldStorageId } } });
          if (!freshRack) {
            throw new Error("Rack not found");
          }
          if (freshRack.currentPackets + alloc.packets > freshRack.capacityPackets) {
            throw new Error(`Rack ${freshRack.code} capacity exceeded`);
          }
        }
      }

      const lot = await tx.amadLot.create({
        data: {
          coldStorageId,
          amadNumber,
          marka,
          ...(createdAt ? { createdAt } : {}),
          farmerId: data.farmerId,
          roomId: data.roomId,
          rackId: data.rackId || null,
          manualRackCode: data.manualRackCode || null,
          commodity: data.commodity,
          kism: data.kism || null,
          source: data.source || null,
          grading: data.grading || null,
          packets: data.packets,
          weightQtl,
          bardanaType: data.bardanaType || null,
          vehicleNumber: data.vehicleNumber || null,
          loadingContractorId: data.loadingContractorId || null,
          loadingChargeAmount: 0,
          goodsCondition: data.goodsCondition || null,
          remarkEnglish: data.remarkEnglish || null,
          remarkHindi: data.remarkHindi || null,
          createdByUserId: session.user.id,
        },
        include: {
          farmer: true,
          room: true,
          rack: true,
          loadingContractor: true,
        },
      });

      const billingSetting = await tx.billingSetting.findUnique({ where: { coldStorageId } });
      const loadingRate = Number(
        loadingContractor?.serviceChargePerPacket || billingSetting?.loadingCharge || 0
      );
      const loadingChargeAmount = data.loadingContractorId
        ? Number((data.packets * loadingRate).toFixed(2))
        : 0;

      if (loadingChargeAmount > 0) {
        await tx.amadLot.update({
          where: { id: lot.id },
          data: { loadingChargeAmount },
        });
        lot.loadingChargeAmount = loadingChargeAmount;
      }

      for (const alloc of allocations) {
        await tx.room.update({
          where: { id: alloc.roomId },
          data: { currentPackets: { increment: alloc.packets } },
        });

        if (alloc.rackId) {
          await tx.rack.update({
            where: { id: alloc.rackId },
            data: { currentPackets: { increment: alloc.packets } },
          });
        }

        const allocWeight = Number(((alloc.packets * weightQtl) / data.packets).toFixed(2));
        await tx.inventoryLedger.create({
          data: {
            coldStorageId,
            lotId: lot.id,
            roomId: alloc.roomId,
            rackId: alloc.rackId || null,
            movementType: "IN",
            packetsChange: alloc.packets,
            weightChangeQtl: allocWeight,
            referenceType: "AMAD",
            referenceId: lot.id,
            note: "Lot stored through Amad entry allocation",
          },
        });
      }

      // Sync room counter immediately inside transaction
      const roomsToReconcile = [...new Set(allocations.map(a => a.roomId))];
      for (const rId of roomsToReconcile) {
        try {
          await reconcileRoomCounter(rId, tx);
        } catch (err) {
          console.warn("[ReconcileRoom] Failed to reconcile after amad:", err instanceof Error ? err.message : err);
        }
      }

      const rentAmount = Number((data.packets * Number(billingSetting?.rentPerPacket || 0)).toFixed(2));

      await tx.billingEntry.create({
        data: {
          coldStorageId,
          invoiceNumber: invoiceNumbers[invoiceIndex++],
          farmerId: data.farmerId,
          lotId: lot.id,
          chargeType: "RENT",
          description: `Storage rent for Amad ${amadNumber}`,
          periodLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(createdAt || new Date()),
          amount: rentAmount,
          paidAmount: 0,
          status: deriveLedgerStatus(rentAmount, 0),
          createdByUserId: session.user.id,
        },
      });

      if (loadingContractor && loadingChargeAmount > 0) {
        await tx.billingEntry.create({
          data: {
            coldStorageId,
            invoiceNumber: invoiceNumbers[invoiceIndex++],
            farmerId: data.farmerId,
            lotId: lot.id,
            chargeType: "LOADING",
            description: `${loadingContractor.contractorService || LOADING_UNLOADING_LABOUR} charges for Amad ${amadNumber} through ${loadingContractor.name}`,
            periodLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(createdAt || new Date()),
            amount: loadingChargeAmount,
            paidAmount: 0,
            status: deriveLedgerStatus(loadingChargeAmount, 0),
            createdByUserId: session.user.id,
          },
        });

        await tx.billingEntry.create({
          data: {
            coldStorageId,
            invoiceNumber: invoiceNumbers[invoiceIndex++],
            vendorId: loadingContractor.id,
            lotId: lot.id,
            chargeType: "OTHER",
            description: `Contractor payable for ${loadingContractor.contractorService || LOADING_UNLOADING_LABOUR} on Amad ${amadNumber}`,
            periodLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(createdAt || new Date()),
            amount: loadingChargeAmount,
            paidAmount: 0,
            status: deriveLedgerStatus(loadingChargeAmount, 0),
            createdByUserId: session.user.id,
          },
        });
      }

      await postAmadVoucher(tx, {
        coldStorageId,
        voucherNumbers,
        createdByUserId: session.user.id,
        lot,
        rentAmount,
        loadingChargeAmount,
        loadingContractor,
        voucherDate: createdAt || lot.createdAt,
      });

      return lot;
    });

    if (farmer.phone) {
      sendTransactionalSms({
        coldStorageId,
        eventType: "AMAD_CREATED",
        recipientPhone: farmer.phone,
        recipientName: farmer.name,
        message: `Annsetu Amad booked: ${created.amadNumber}, ${created.commodity}, ${created.packets} packets in ${created.room?.name || "storage"}.`,
        relatedModel: "AmadLot",
        relatedId: created.id,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    // broadcastAppNotification({
    //   coldStorageId,
    //   title: "New Amad Entry",
    //   message: `Amad ${created.amadNumber}: ${created.packets} packets of ${created.commodity} for ${farmer.name}.`,
    //   icon: "amad",
    //   actionUrl: `/inventory`,
    // }).catch(() => {});

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
