import prisma from "@/lib/prisma";

export function formatVoucherDate(value) {
  if (!value) {
    return null;
  }

  return new Date(value).toISOString().slice(0, 10);
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function uniqueBy(items, getKey) {
  const mapped = new Map();

  for (const item of items) {
    mapped.set(getKey(item), item);
  }

  return [...mapped.values()];
}

export async function loadVoucherReferenceMaps({ vouchers = [], lines = [], extraUserIds = [] } = {}) {
  const allLines = [...lines, ...vouchers.flatMap((voucher) => voucher.lines || [])];
  const userIds = uniqueValues([
    ...extraUserIds,
    ...vouchers.map((voucher) => voucher.createdByUserId),
    ...vouchers.map((voucher) => voucher.approvedByUserId),
    ...vouchers.flatMap((voucher) => (voucher.audits || []).map((audit) => audit.userId)),
  ]);
  const farmerIds = uniqueValues(allLines.map((line) => line.farmerId));
  const vendorIds = uniqueValues(allLines.map((line) => line.vendorId));
  const lotIds = uniqueValues(allLines.map((line) => line.lotId));

  const [users, farmers, vendors, lots] = await Promise.all([
    userIds.length
      ? prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, role: true },
        })
      : [],
    farmerIds.length
      ? prisma.farmer.findMany({
          where: { id: { in: farmerIds } },
          select: { id: true, name: true, accountNumber: true, phone: true, village: true, district: true },
        })
      : [],
    vendorIds.length
      ? prisma.vendor.findMany({
          where: { id: { in: vendorIds } },
          select: { id: true, name: true, vendorCode: true, phone: true, city: true, district: true },
        })
      : [],
    lotIds.length
      ? prisma.amadLot.findMany({
          where: { id: { in: lotIds } },
          select: {
            id: true,
            amadNumber: true,
            commodity: true,
            kism: true,
            farmerId: true,
            room: { select: { name: true } },
            rack: { select: { code: true } },
            packets: true,
          },
        })
      : [],
  ]);

  return {
    userMap: new Map(users.map((user) => [user.id, user])),
    farmerMap: new Map(farmers.map((farmer) => [farmer.id, farmer])),
    vendorMap: new Map(vendors.map((vendor) => [vendor.id, vendor])),
    lotMap: new Map(lots.map((lot) => [lot.id, lot])),
  };
}

function buildPartyPayload(line, maps) {
  const farmer = line.farmerId ? maps.farmerMap.get(line.farmerId) : null;
  if (farmer) {
    return {
      id: farmer.id,
      type: "Farmer",
      name: farmer.name,
      code: farmer.accountNumber,
      phone: farmer.phone || "",
      place: [farmer.village, farmer.district].filter(Boolean).join(", "),
    };
  }

  const vendor = line.vendorId ? maps.vendorMap.get(line.vendorId) : null;
  if (vendor) {
    return {
      id: vendor.id,
      type: "Vendor",
      name: vendor.name,
      code: vendor.vendorCode,
      phone: vendor.phone || "",
      place: [vendor.city, vendor.district].filter(Boolean).join(", "),
    };
  }

  return null;
}

function buildLotPayload(line, maps) {
  const lot = line.lotId ? maps.lotMap.get(line.lotId) : null;

  if (!lot) {
    return null;
  }

  return {
    id: lot.id,
    amadNumber: lot.amadNumber,
    commodity: lot.commodity,
    variety: lot.kism || "-",
    room: lot.room?.name || "-",
    rack: lot.rack?.code || lot.manualRackCode || "-",
    packets: lot.packets || 0,
  };
}

export function shapeVoucherLine(line, maps, siblingLines = []) {
  return {
    id: line.id,
    ledgerAccountCode: line.ledgerAccount.accountCode,
    ledgerAccountName: line.ledgerAccount.accountName,
    accountGroup: line.ledgerAccount.accountGroup,
    nature: line.ledgerAccount.nature,
    debitAmount: Number(line.debitAmount || 0),
    creditAmount: Number(line.creditAmount || 0),
    note: line.note || "",
    party: buildPartyPayload(line, maps),
    lot: buildLotPayload(line, maps),
    offsetAccounts: uniqueBy(
      siblingLines
        .filter((sibling) => sibling.id !== line.id)
        .map((sibling) => ({
          accountCode: sibling.ledgerAccount.accountCode,
          accountName: sibling.ledgerAccount.accountName,
        })),
      (item) => item.accountCode
    ),
  };
}

export function shapeVoucher(voucher, maps) {
  const lines = voucher.lines.map((line) => shapeVoucherLine(line, maps, voucher.lines));
  const parties = uniqueBy(
    lines.map((line) => line.party).filter(Boolean),
    (party) => `${party.type}:${party.id}`
  );
  const lots = uniqueBy(
    lines.map((line) => line.lot).filter(Boolean),
    (lot) => lot.id
  );
  const createdBy = voucher.createdByUserId ? maps.userMap.get(voucher.createdByUserId) : null;
  const approvedBy = voucher.approvedByUserId ? maps.userMap.get(voucher.approvedByUserId) : null;

  return {
    id: voucher.id,
    voucherNumber: voucher.voucherNumber,
    voucherType: voucher.voucherType,
    sourceModule: voucher.sourceModule,
    sourceId: voucher.sourceId,
    voucherDate: formatVoucherDate(voucher.voucherDate),
    narration: voucher.narration || "-",
    totalAmount: Number(voucher.totalAmount || 0),
    status: voucher.status,
    createdAt: voucher.createdAt,
    updatedAt: voucher.updatedAt,
    createdBy: createdBy
      ? { id: createdBy.id, name: createdBy.name, role: createdBy.role }
      : { id: null, name: "System", role: "SYSTEM" },
    approvedBy: approvedBy
      ? { id: approvedBy.id, name: approvedBy.name, role: approvedBy.role }
      : null,
    totals: {
      debit: lines.reduce((sum, line) => sum + line.debitAmount, 0),
      credit: lines.reduce((sum, line) => sum + line.creditAmount, 0),
    },
    parties,
    lots,
    lines,
    audits: (voucher.audits || []).map((audit) => ({
      id: audit.id,
      action: audit.action,
      note: audit.note || "",
      userId: audit.userId,
      userName: audit.userId ? maps.userMap.get(audit.userId)?.name || "Unknown" : "System",
      createdAt: audit.createdAt,
    })),
  };
}