import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";


function getLotAvailability(lot) {
  const dispatchedPackets = (lot.dispatchItems || [])
    .reduce((sum, item) => sum + Number(item.packetsDispatched || 0), 0);

  const packets = Number(lot.packets || 0);
  const availablePackets = Math.max(0, packets - dispatchedPackets);
  const availableWeightQtl = packets > 0
    ? (Number(lot.weightQtl || 0) * availablePackets) / packets
    : 0;

  return {
    availablePackets,
    availableWeightQtl,
  };
}

function getAgeDays(createdAt) {
  return Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24))
  );
}

function getInventoryStatus(ageDays) {
  if (ageDays <= 14) {
    return "fresh";
  }
  if (ageDays <= 60) {
    return "good";
  }
  if (ageDays <= 90) {
    return "warning";
  }
  return "aging";
}

function formatMtFromQtl(weightQtl) {
  const mt = Number(weightQtl || 0) / 10;
  return Number.isInteger(mt) ? `${mt} MT` : `${mt.toFixed(1)} MT`;
}

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get("limit") || "200", 10)));
  const skip = (page - 1) * limit;

  // Build filter conditions
  const whereConditions = { coldStorageId, status: { in: ["STORED", "PARTIALLY_DISPATCHED"] } };
  const commodity = searchParams.get("commodity");
  const roomId = searchParams.get("roomId");
  const farmerId = searchParams.get("farmerId");
  const ageMinDays = searchParams.get("ageMinDays");
  const ageMaxDays = searchParams.get("ageMaxDays");
  const inventoryStatusFilter = searchParams.get("inventoryStatus"); // fresh, good, warning, aging

  if (commodity) whereConditions.commodity = { contains: commodity, mode: "insensitive" };
  if (roomId) whereConditions.roomId = roomId;
  if (farmerId) whereConditions.farmerId = farmerId;

  const activeStatuses = ["STORED", "PARTIALLY_DISPATCHED"];

  const [lots, total] = await Promise.all([
    prisma.amadLot.findMany({
      where: whereConditions,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        farmer: {
          select: {
            name: true,
          },
        },
        room: {
          select: {
            name: true,
            code: true,
          },
        },
        rack: {
          select: {
            code: true,
          },
        },
        dispatchItems: {
          where: {
            status: { not: "CANCELLED" },
          },
          select: {
            packetsDispatched: true,
          },
        },
      },
    }),
    prisma.amadLot.count({
      where: whereConditions,
    }),
  ]);

  const inventory = lots
    .map((lot) => {
      const { availablePackets, availableWeightQtl } = getLotAvailability(lot);

      if (availablePackets <= 0) {
        return null;
      }

      const age = getAgeDays(lot.createdAt);
      const inventoryStatus = getInventoryStatus(age);

      // Apply age and status filters after fetching
      if (ageMinDays && age < parseInt(ageMinDays, 10)) return null;
      if (ageMaxDays && age > parseInt(ageMaxDays, 10)) return null;
      if (inventoryStatusFilter && inventoryStatus !== inventoryStatusFilter) return null;

      return {
        id: lot.id,
        commodity: lot.commodity,
        variety: lot.kism || "General",
        farmer: lot.farmer?.name || "Unknown Farmer",
        room: lot.room?.name || lot.room?.code || "Unassigned",
        rack: lot.rack?.code || lot.manualRackCode || "N/A",
        bags: availablePackets,
        weight: formatMtFromQtl(availableWeightQtl),
        loadDate: new Date(lot.createdAt).toISOString().slice(0, 10),
        age,
        status: inventoryStatus,
      };
    })
    .filter(Boolean);

  const response = NextResponse.json(inventory);
  response.headers.set("X-Total-Count", String(total));
  return response;
}