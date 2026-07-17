import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { getISTMonthKey, startOfISTMonth } from "@/lib/timezoneIST";


const monthFormatter = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  timeZone: "Asia/Kolkata",
});

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const now = new Date();
  const recentWindowStart = startOfISTMonth(now, -5);

  const [billingEntries, rooms, lots, farmerRevenueAgg, farmerStockAgg] = await Promise.all([
    prisma.billingEntry.findMany({
      where: { coldStorageId, createdAt: { gte: recentWindowStart } },
      select: {
        createdAt: true,
        amount: true,
        chargeType: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.room.findMany({ where: { coldStorageId }, select: { capacityPackets: true } }),
    prisma.amadLot.findMany({
      where: { coldStorageId },
      select: {
        createdAt: true,
        packets: true,
        commodity: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.billingEntry.groupBy({
      by: ["farmerId"],
      where: { coldStorageId },
      _sum: { amount: true },
    }),
    prisma.amadLot.groupBy({
      by: ["farmerId"],
      where: { coldStorageId },
      _sum: { packets: true },
    }),
  ]);

  const recentMonths = [];
  for (let index = 5; index >= 0; index -= 1) {
    const date = startOfISTMonth(now, -index);
    recentMonths.push({
      key: getISTMonthKey(date),
      month: monthFormatter.format(date),
    });
  }

  const monthlyRevenue = recentMonths.map(({ key, month }) => {
    const monthEntries = billingEntries.filter(
      (entry) => getISTMonthKey(entry.createdAt) === key
    );

    return {
      month,
      revenue: monthEntries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0),
      expenses: monthEntries
        .filter((entry) => entry.chargeType === "TRANSPORT" || entry.chargeType === "OTHER")
        .reduce((sum, entry) => sum + Number(entry.amount || 0), 0),
    };
  });

  const occupancyTrend = recentMonths.map(({ key, month }) => {
    const monthLots = lots.filter(
      (lot) => getISTMonthKey(lot.createdAt) <= key
    );
    const totalCapacity = rooms.reduce((sum, room) => sum + room.capacityPackets, 0) || 1;
    const occupied = monthLots.reduce((sum, lot) => sum + lot.packets, 0);

    return {
      month,
      occupancy: Math.min(100, Math.round((occupied / totalCapacity) * 100)),
    };
  });

  const farmerIds = [...new Set([
    ...farmerRevenueAgg.map((row) => row.farmerId).filter(Boolean),
    ...farmerStockAgg.map((row) => row.farmerId).filter(Boolean),
  ])];
  const farmers = farmerIds.length > 0
    ? await prisma.farmer.findMany({
        where: { coldStorageId, id: { in: farmerIds } },
        select: { id: true, name: true },
      })
    : [];
  const farmerNameMap = new Map(farmers.map((farmer) => [farmer.id, farmer.name]));
  const farmerRevenueMap = new Map(
    farmerRevenueAgg.map((row) => [row.farmerId, Number(row._sum.amount || 0)])
  );
  const farmerStockMap = new Map(
    farmerStockAgg.map((row) => [row.farmerId, Number(row._sum.packets || 0)])
  );

  const topFarmers = farmerIds
    .map((farmerId) => ({
      name: farmerNameMap.get(farmerId) || "Unknown Farmer",
      stock: `${farmerStockMap.get(farmerId) || 0} pkts`,
      revenue: farmerRevenueMap.get(farmerId) || 0,
    }))
    .sort((left, right) => right.revenue - left.revenue)
    .slice(0, 5);

  const totalPackets = lots.reduce((sum, lot) => sum + lot.packets, 0) || 1;
  const commodityMap = new Map();
  for (const lot of lots) {
    const current = commodityMap.get(lot.commodity) || 0;
    commodityMap.set(lot.commodity, current + lot.packets);
  }

  const commodityBreakdown = [...commodityMap.entries()].map(([commodity, stock]) => ({
    commodity,
    stock: `${stock} pkts`,
    percentage: Math.round((stock / totalPackets) * 100),
  }));

  return NextResponse.json({
    monthlyRevenue,
    occupancyTrend,
    topFarmers,
    commodityBreakdown,
  });
}
