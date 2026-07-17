import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { formatISTDate, daysBetweenISTDates, isBetweenIST, startOfISTDay, endOfISTDay, addISTDays } from "@/lib/timezoneIST";

const ROOM_COLORS = ["#2D5A27", "#4CAF50", "#81C784", "#C8E6C9", "#A5D6A7"];
const COMMODITY_COLORS = ["#2D5A27", "#81C784", "#C8E6C9", "#E8F5E9", "#4CAF50"];
const AGING_COLORS = ["#2D5A27", "#4CAF50", "#81C784", "#C8E6C9"];

function roundNumber(value, decimals = 1) {
  return Number(Number(value || 0).toFixed(decimals));
}

function toMtFromQtl(valueQtl) {
  return Number(valueQtl || 0) / 10;
}

// Note: All time boundaries now use Asia/Kolkata (IST) via imported functions
// startOfDayIST, endOfDayIST, startOfYesterdayIST, etc. are used below

function formatCompactCurrency(value) {
  return `₹${new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value || 0))}`;
}

function formatDayLabel(value) {
  return formatISTDate(value, {
    month: "short",
    day: "numeric",
  });
}

function formatAmountLabel(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function getCommodityIcon(commodity) {
  const label = String(commodity || "").toLowerCase();

  if (label.includes("potato") || label.includes("aloo")) {
    return "AL";
  }
  if (label.includes("onion") || label.includes("pyaj")) {
    return "ON";
  }
  if (label.includes("tomato")) {
    return "TM";
  }
  if (label.includes("cabbage")) {
    return "CB";
  }

  return "PK";
}

async function getRemainingFromLot(lot) {
  const dispatchedPackets = (lot.dispatchItems || [])
    .filter((item) => item.status !== "CANCELLED")
    .reduce((sum, item) => sum + Number(item.packetsDispatched || 0), 0);

  const packets = Number(lot.packets || 0);
  const availablePackets = Math.max(0, packets - dispatchedPackets);
  const availableWeightQtl = packets > 0 ? (Number(lot.weightQtl || 0) * availablePackets) / packets : 0;
  const ageDays = Math.max(0, daysBetweenISTDates(new Date(), lot.createdAt));

  return {
    dispatchedPackets,
    availablePackets,
    availableWeightQtl,
    availableWeightMt: toMtFromQtl(availableWeightQtl),
    ageDays,
  };
}

async function getRemainingLots(coldStorageId) {
  const lots = await prisma.amadLot.findMany({
    where: { coldStorageId, status: { in: ["STORED", "PARTIALLY_DISPATCHED"] } },
    select: {
      id: true,
      commodity: true,
      packets: true,
      weightQtl: true,
      createdAt: true,
      farmer: {
        select: {
          name: true,
        },
      },
      room: {
        select: {
          name: true,
        },
      },
      dispatchItems: {
        where: {
          status: { not: "CANCELLED" },
        },
        select: {
          packetsDispatched: true,
          status: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const enriched = await Promise.all(
    lots.map(async (lot) => ({
      ...lot,
      metrics: await getRemainingFromLot(lot),
    }))
  );

  return enriched.filter((lot) => lot.metrics.availablePackets > 0);
}

export async function getStats(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  // All time boundaries use Asia/Kolkata (IST) for consistent business day definitions
  const todayStart = startOfISTDay();
  const todayEnd = endOfISTDay();
  const yesterdayStart = startOfISTDay(addISTDays(todayStart, -1));
  const yesterdayEnd = endOfISTDay(addISTDays(todayStart, -1));

  const [farmerCount, todayFarmerCount, yesterdayFarmerCount, rooms, roomMovements, lots, billingAgg, todayBillingAgg, yesterdayBillingAgg] = await Promise.all([
    prisma.farmer.count({ where: { coldStorageId } }),
    prisma.farmer.count({
      where: { coldStorageId, createdAt: { gte: todayStart, lte: todayEnd } },
    }),
    prisma.farmer.count({
      where: { coldStorageId, createdAt: { gte: yesterdayStart, lte: yesterdayEnd } },
    }),
    prisma.room.findMany({
      where: { coldStorageId },
      select: {
        capacityPackets: true,
        currentPackets: true,
      },
    }),
    prisma.inventoryLedger.findMany({
      where: {
        coldStorageId,
        roomId: { not: null },
        createdAt: { gte: todayStart },
      },
      select: {
        packetsChange: true,
      },
    }),
    prisma.amadLot.findMany({
      where: { coldStorageId, status: { in: ["STORED", "PARTIALLY_DISPATCHED"] } },
      select: {
        createdAt: true,
        packets: true,
        weightQtl: true,
        dispatchItems: {
          select: {
            packetsDispatched: true,
            status: true,
          },
        },
      },
    }),
    prisma.billingEntry.aggregate({
      where: { coldStorageId, farmerId: { not: null } },
      _sum: { amount: true, paidAmount: true },
    }),
    prisma.billingEntry.aggregate({
      where: { coldStorageId, farmerId: { not: null }, createdAt: { gte: todayStart, lte: todayEnd } },
      _sum: { amount: true, paidAmount: true },
    }),
    prisma.billingEntry.aggregate({
      where: { coldStorageId, farmerId: { not: null }, createdAt: { gte: yesterdayStart, lte: yesterdayEnd } },
      _sum: { amount: true, paidAmount: true },
    }),
  ]);

  const totalCapacityPackets = rooms.reduce((sum, room) => sum + Number(room.capacityPackets || 0), 0);
  const occupiedPackets = rooms.reduce((sum, room) => sum + Number(room.currentPackets || 0), 0);
  const occupancyPercent = totalCapacityPackets > 0 ? Math.round((occupiedPackets / totalCapacityPackets) * 100) : 0;
  const todayRoomNetChange = roomMovements.reduce((sum, entry) => sum + Number(entry.packetsChange || 0), 0);
  const previousOccupiedPackets = Math.max(0, occupiedPackets - todayRoomNetChange);
  const previousOccupancyPercent = totalCapacityPackets > 0
    ? Math.round((previousOccupiedPackets / totalCapacityPackets) * 100)
    : 0;

  // Compute total inventory using ledger-aware remaining metrics
  const lotMetrics = await Promise.all(lots.map((lot) => getRemainingFromLot(lot)));
  const totalInventoryMt = roundNumber(
    lotMetrics.reduce((sum, m) => sum + toMtFromQtl(m.availableWeightQtl), 0),
    1
  );

  const todaysAmadMt = roundNumber(
    lots
      .filter((lot) => isBetweenIST(new Date(lot.createdAt), todayStart, todayEnd))
      .reduce((sum, lot) => sum + toMtFromQtl(lot.weightQtl), 0),
    1
  );
  const yesterdaysAmadMt = roundNumber(
    lots
      .filter((lot) => isBetweenIST(new Date(lot.createdAt), yesterdayStart, yesterdayEnd))
      .reduce((sum, lot) => sum + toMtFromQtl(lot.weightQtl), 0),
    1
  );

  const pendingRent = roundNumber(
    Math.max(Number(billingAgg._sum.amount || 0) - Number(billingAgg._sum.paidAmount || 0), 0),
    0
  );
  const pendingAddedToday = roundNumber(
    Math.max(Number(todayBillingAgg._sum.amount || 0) - Number(todayBillingAgg._sum.paidAmount || 0), 0),
    0
  );
  const pendingAddedYesterday = roundNumber(
    Math.max(Number(yesterdayBillingAgg._sum.amount || 0) - Number(yesterdayBillingAgg._sum.paidAmount || 0), 0),
    0
  );

  const todayLoadingChange = yesterdaysAmadMt > 0
    ? Math.round(((todaysAmadMt - yesterdaysAmadMt) / yesterdaysAmadMt) * 100)
    : todaysAmadMt > 0
      ? 100
      : 0;

  return NextResponse.json({
    totalFarmers: {
      value: farmerCount,
      change: Math.abs(todayFarmerCount - yesterdayFarmerCount),
      changeLabel: "from yesterday",
      trend: todayFarmerCount >= yesterdayFarmerCount ? "up" : "down",
    },
    totalInventory: {
      value: totalInventoryMt,
      unit: "MT",
      progress: occupancyPercent,
    },
    occupancy: {
      value: occupancyPercent,
      unit: "%",
      change: Math.abs(occupancyPercent - previousOccupancyPercent),
      changeLabel: "from yesterday",
      trend: occupancyPercent >= previousOccupancyPercent ? "up" : "down",
    },
    todaysLoading: {
      value: todaysAmadMt,
      unit: "MT",
      change: Math.abs(todayLoadingChange),
      changeLabel: "",
      trend: todayLoadingChange >= 0 ? "up" : "down",
      progress: totalCapacityPackets > 0 ? Math.min(100, Math.round((todaysAmadMt / Math.max(totalInventoryMt, 1)) * 100)) : 0,
    },
    pendingRent: {
      value: pendingRent,
      change: Math.abs(pendingAddedToday - pendingAddedYesterday),
      trend: pendingAddedToday >= pendingAddedYesterday ? "up" : "down",
    },
  });
}

export async function getRoomUtilization(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  // Use IST for business day boundaries
  const todayStart = startOfISTDay();

  const [rooms, roomMovements] = await Promise.all([
    prisma.room.findMany({
      where: { coldStorageId },
      orderBy: { code: "asc" },
      select: {
        id: true,
        name: true,
        currentPackets: true,
        capacityPackets: true,
      },
    }),
    prisma.inventoryLedger.findMany({
      where: {
        coldStorageId,
        roomId: { not: null },
        createdAt: { gte: todayStart },
      },
      select: {
        roomId: true,
        packetsChange: true,
      },
    }),
  ]);

  const netByRoom = roomMovements.reduce((map, entry) => {
    map.set(entry.roomId, (map.get(entry.roomId) || 0) + Number(entry.packetsChange || 0));
    return map;
  }, new Map());

  const totalCapacity = rooms.reduce((sum, room) => sum + Number(room.capacityPackets || 0), 0);
  const totalCurrent = rooms.reduce((sum, room) => sum + Number(room.currentPackets || 0), 0);
  const totalPrevious = rooms.reduce(
    (sum, room) => sum + Math.max(0, Number(room.currentPackets || 0) - (netByRoom.get(room.id) || 0)),
    0
  );

  return NextResponse.json({
    overall: totalCapacity > 0 ? Math.round((totalCurrent / totalCapacity) * 100) : 0,
    change: totalCapacity > 0 ? Math.abs(Math.round((totalCurrent / totalCapacity) * 100) - Math.round((totalPrevious / totalCapacity) * 100)) : 0,
    changeLabel: "from today start",
    rooms: rooms.map((room, index) => ({
      name: room.name,
      currentPackets: Number(room.currentPackets || 0),
      capacityPackets: Number(room.capacityPackets || 0),
      utilization: Number(room.capacityPackets || 0) > 0
        ? Math.round((Number(room.currentPackets || 0) / Number(room.capacityPackets || 1)) * 100)
        : 0,
      color: ROOM_COLORS[index % ROOM_COLORS.length],
    })),
  });
}

export async function getPaymentAlerts(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const alertSetting = await prisma.alertSetting.findUnique({ where: { coldStorageId } });
  const overdueAfterDays = Number(alertSetting?.overduePaymentDays || 15);
  const reminderDays = Math.max(3, Math.floor(overdueAfterDays / 2));

  const entries = await prisma.billingEntry.findMany({
    where: {
      coldStorageId,
      farmerId: { not: null },
      status: { not: "PAID" },
    },
    include: {
      farmer: {
        select: {
          name: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  const today = startOfISTDay();

  const alerts = entries
    .map((entry) => {
      const balance = Math.max(Number(entry.amount || 0) - Number(entry.paidAmount || 0), 0);
      if (balance <= 0) {
        return null;
      }

      const dueDate = entry.dueDate ? new Date(entry.dueDate) : null;
      const ageDays = Math.max(0, Math.floor((today.getTime() - startOfISTDay(new Date(entry.createdAt)).getTime()) / (1000 * 60 * 60 * 24)));
      const dueDelta = dueDate ? Math.floor((startOfISTDay(dueDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)) : null;

      let type = "reminder";
      let message = "Payment reminder sent";
      let daysInfo = `${ageDays} days in ledger`;

      if ((dueDelta !== null && dueDelta < 0) || ageDays >= overdueAfterDays) {
        type = "overdue";
        message = entry.chargeType === "RENT" ? "Rent payment overdue" : "Storage payment overdue";
        daysInfo = `Overdue by ${Math.max(1, Math.abs(dueDelta ?? ageDays - overdueAfterDays))} days`;
      } else if ((dueDelta !== null && dueDelta <= reminderDays) || ageDays >= reminderDays) {
        type = "pending";
        message = entry.chargeType === "RENT" ? "Monthly rent pending" : "Payment pending";
        daysInfo = dueDelta !== null && dueDelta >= 0 ? `Due in ${dueDelta} days` : `Pending for ${ageDays} days`;
      }

      return {
        id: entry.id,
        type,
        farmerName: entry.farmer?.name || "Farmer",
        amount: roundNumber(balance, 0),
        message,
        daysInfo,
      };
    })
    .filter(Boolean)
    .sort((left, right) => {
      const priority = { overdue: 0, pending: 1, reminder: 2 };
      return priority[left.type] - priority[right.type] || right.amount - left.amount;
    });

  const overdueCount = new Set(alerts.filter((item) => item.type === "overdue").map((item) => item.farmerName)).size;
  const pendingCount = new Set(alerts.filter((item) => item.type !== "overdue").map((item) => item.farmerName)).size;
  const totalOverdue = alerts
    .filter((item) => item.type === "overdue")
    .reduce((sum, item) => sum + item.amount, 0);

  return NextResponse.json({
    totalOverdue: formatAmountLabel(totalOverdue),
    stats: {
      overdueCount,
      pendingCount,
    },
    alerts: alerts.slice(0, 4),
  });
}

export async function getCommodityDistribution(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const lots = await getRemainingLots(coldStorageId);
  const totals = new Map();

  for (const lot of lots) {
    const key = lot.commodity || "Others";
    totals.set(key, (totals.get(key) || 0) + lot.metrics.availableWeightMt);
  }

  const rows = [...totals.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 4)
    .map(([name, value], index) => ({
      name,
      value: roundNumber(value, 1),
      color: COMMODITY_COLORS[index % COMMODITY_COLORS.length],
    }));

  return NextResponse.json(rows.length > 0 ? rows : [{ name: "No Stock", value: 1, color: COMMODITY_COLORS[0] }]);
}

export async function getStockAging(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const lots = await getRemainingLots(coldStorageId);
  const buckets = [
    { range: "0-30 days", min: 0, max: 30, value: 0 },
    { range: "30-60 days", min: 31, max: 60, value: 0 },
    { range: "60-90 days", min: 61, max: 90, value: 0 },
    { range: "90+ days", min: 91, max: Number.POSITIVE_INFINITY, value: 0 },
  ];

  for (const lot of lots) {
    const bucket = buckets.find((item) => lot.metrics.ageDays >= item.min && lot.metrics.ageDays <= item.max);
    if (bucket) {
      bucket.value += lot.metrics.availableWeightMt;
    }
  }

  return NextResponse.json(
    buckets.map((bucket, index) => ({
      range: bucket.range,
      value: roundNumber(bucket.value, 1),
      unit: "MT",
      color: AGING_COLORS[index % AGING_COLORS.length],
    }))
  );
}

export async function getPaymentCollection(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const [farmers, farmerDueAgg, vendorDueAgg, rentDueAgg] = await Promise.all([
    prisma.farmer.findMany({
      where: { coldStorageId },
      select: {
        openingBalance: true,
        balanceType: true,
        interestRate: true,
      },
    }),
    prisma.billingEntry.aggregate({
      where: { coldStorageId, farmerId: { not: null } },
      _sum: { amount: true, paidAmount: true },
    }),
    prisma.billingEntry.aggregate({
      where: { coldStorageId, vendorId: { not: null } },
      _sum: { amount: true, paidAmount: true },
    }),
    prisma.billingEntry.aggregate({
      where: { coldStorageId, chargeType: "RENT" },
      _sum: { amount: true, paidAmount: true },
    }),
  ]);

  const farmerDue = Math.max(Number(farmerDueAgg._sum.amount || 0) - Number(farmerDueAgg._sum.paidAmount || 0), 0);
  const vendorDue = Math.max(Number(vendorDueAgg._sum.amount || 0) - Number(vendorDueAgg._sum.paidAmount || 0), 0);
  const rentDue = Math.max(Number(rentDueAgg._sum.amount || 0) - Number(rentDueAgg._sum.paidAmount || 0), 0);
  const interestGenerated = farmers.reduce((sum, farmer) => {
    const opening = Number(farmer.openingBalance || 0);
    if (opening <= 0 || farmer.balanceType === "CREDIT") {
      return sum;
    }

    return sum + opening * (Number(farmer.interestRate || 0) / 100);
  }, 0);

  const items = [
    { id: 1, label: "Farmer Due", amount: roundNumber(farmerDue, 0), icon: "user", color: "#FF9800" },
    { id: 2, label: "Vendor Due", amount: roundNumber(vendorDue, 0), icon: "truck", color: "#FF9800" },
    { id: 3, label: "Rent Due", amount: roundNumber(rentDue, 0), icon: "home", color: "#4CAF50" },
    { id: 4, label: "Interest Generated", amount: roundNumber(interestGenerated, 0), icon: "trending-up", color: "#2196F3" },
  ];

  const maxAmount = Math.max(...items.map((item) => item.amount), 1);

  return NextResponse.json({
    totalValue: formatCompactCurrency(items.reduce((sum, item) => sum + item.amount, 0)),
    items: items.map((item) => ({
      ...item,
      progress: Math.max(8, Math.round((item.amount / maxAmount) * 100)),
    })),
  });
}

export async function getRecentActivity(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const [lots, dispatches, payments] = await Promise.all([
    prisma.amadLot.findMany({
      where: { coldStorageId },
      include: {
        farmer: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.nikasiTransaction.findMany({
      where: { coldStorageId },
      include: {
        vendor: { select: { name: true } },
        farmer: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.payment.findMany({
      where: { coldStorageId },
      include: {
        farmer: { select: { name: true } },
        vendor: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const rows = [
    ...lots.map((lot) => ({
      id: `amad-${lot.id}`,
      createdAt: lot.createdAt,
      icon: "package",
      color: "#4CAF50",
      title: "Amad entry",
      description: `added ${lot.packets} packets from ${lot.farmer?.name || "farmer"}`,
      date: formatDayLabel(lot.createdAt),
    })),
    ...dispatches.map((dispatch) => ({
      id: `nikasi-${dispatch.id}`,
      createdAt: dispatch.createdAt,
      icon: "truck",
      color: "#2196F3",
      title: "Nikasi entry",
      description: `dispatched ${dispatch.packetsDispatched} packets to ${dispatch.vendor?.name || dispatch.dispatchTo}`,
      date: formatDayLabel(dispatch.createdAt),
    })),
    ...payments.map((payment) => ({
      id: `payment-${payment.id}`,
      createdAt: payment.createdAt,
      icon: "check-circle",
      color: payment.direction === "INBOUND" ? "#4CAF50" : "#F59E0B",
      title: payment.direction === "INBOUND" ? "Payment received" : "Ledger posted",
      description: `₹${formatAmountLabel(payment.amount)} ${payment.direction === "INBOUND" ? "from" : "to"} ${payment.farmer?.name || payment.vendor?.name || "party"}`,
      date: formatDayLabel(payment.createdAt),
    })),
  ]
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
    .slice(0, 5);

  return NextResponse.json(rows);
}

export async function getInventoryPreview(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const lots = await getRemainingLots(coldStorageId);

  const rows = lots
    .sort((left, right) => right.metrics.ageDays - left.metrics.ageDays)
    .slice(0, 3)
    .map((lot) => ({
      id: lot.id,
      icon: getCommodityIcon(lot.commodity),
      ageRange: `${lot.metrics.ageDays} days`,
      count: lot.metrics.availablePackets,
      location: `${lot.farmer?.name || "Farmer"} • ${lot.room?.name || "Room"}`,
      quantity: `${roundNumber(lot.metrics.availableWeightMt, 1)} MT`,
      color: "#4CAF50",
    }));

  return NextResponse.json(rows);
}
