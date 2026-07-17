import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { LEDGER_ACCOUNT_CODES } from "@/lib/ledgerAccounts";
import { createVoucherRecord, postPaymentVoucher, postReceiptVoucher, reserveVoucherNumbers } from "@/lib/voucherPosting";
import { handleApiError } from "@/lib/apiError";
// import { broadcastAppNotification } from "@/lib/appNotifications";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";

function summarizePaymentStatuses(payments) {
  if (!payments.length) {
    return null;
  }

  const counts = payments.reduce((acc, payment) => {
    acc[payment.status] = (acc[payment.status] || 0) + 1;
    return acc;
  }, {});

  let aggregateStatus = "PENDING";
  if (counts.CANCELLED && counts.CANCELLED === payments.length) {
    aggregateStatus = "CANCELLED";
  } else if (counts.PAID && counts.PAID === payments.length) {
    aggregateStatus = "PAID";
  } else if (counts.PARTIAL || (counts.PAID && counts.PAID < payments.length)) {
    aggregateStatus = "PARTIAL";
  }

  const label = Object.entries(counts)
    .map(([status, count]) => `${status.toLowerCase()} ${count}`)
    .join(" • ");

  return {
    aggregateStatus,
    totalCount: payments.length,
    label,
  };
}

function deriveBardanaSourceStatus(rows) {
  if (!rows.length) {
    return null;
  }

  const totalAmount = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const totalPaid = rows.reduce((sum, row) => sum + Number(row.paidAmount || 0), 0);
  const totalBalance = rows.reduce((sum, row) => sum + Number(row.balanceAmount || 0), 0);
  const paymentType = rows[0].paymentType || "Paid Now";

  if (paymentType === "Add to Account" && totalBalance > 0) {
    return { key: "carried_forward", label: "Carried Forward" };
  }

  if (totalPaid <= 0 && totalBalance > 0) {
    return { key: "billed_now", label: "Billed Now" };
  }

  if (totalPaid >= totalAmount || totalBalance <= 0) {
    return { key: "fully_paid", label: "Fully Paid" };
  }

  return { key: "partially_paid", label: "Partially Paid" };
}

function deriveSaudaSourceStatus(sauda, totalVendorReceived) {
  if (!sauda) {
    return null;
  }

  if (sauda.settlementStatus === "CLOSED" || sauda.status === "CLOSED") {
    return { key: "closed", label: "Closed" };
  }

  if (sauda.settlementStatus === "READY_FOR_TRANSFER" || sauda.settlementStatus === "PARTIAL") {
    return { key: "settlement_in_progress", label: "Settlement In Progress" };
  }

  if (Number(sauda.dispatchedPackets || 0) >= Number(sauda.packets || 0) && totalVendorReceived < Number(sauda.dueAmount || 0)) {
    return { key: "vendor_payment_pending", label: "Vendor Payment Pending" };
  }

  if (Number(sauda.dispatchedPackets || 0) >= Number(sauda.packets || 0)) {
    return { key: "dispatched", label: "Dispatched" };
  }

  if (Number(sauda.dispatchedPackets || 0) > 0) {
    return { key: "partially_dispatched", label: "Partially Dispatched" };
  }

  return { key: "reserved", label: "Reserved" };
}

function deriveNikasiSourceLabel(nikasi) {
  if (!nikasi) {
    return null;
  }

  return nikasi.dispatchMode === "FARMER_WITHDRAWAL" ? "Farmer Withdrawal" : "Sale Dispatch";
}

function deriveVoucherSourceContext(voucher, context) {
  if (voucher.sourceModule === "BARDANA") {
    const rows = context.bardanaByVoucherId.get(voucher.id) || [];
    return {
      label: "Bardana",
      status: deriveBardanaSourceStatus(rows),
      detail: rows[0]?.direction ? `${rows[0].direction} receipt` : "",
    };
  }

  if (voucher.sourceModule === "AMAD") {
    const sourceLot = context.lotMap.get(voucher.sourceId);
    const farmerDue = (context.billingByLotId.get(voucher.sourceId) || []).find((entry) => {
      if (voucher.voucherType === "AMAD_RENT") {
        return entry.chargeType === "RENT" && entry.farmerId;
      }

      return entry.farmerId && entry.description.includes("charges for Amad");
    });

    return {
      label: voucher.voucherType === "AMAD_RENT" ? "Amad Rent" : "Amad Loading",
      status: farmerDue
        ? { key: String(farmerDue.status || "PENDING").toLowerCase(), label: farmerDue.status === "PAID" ? "Cleared" : "Pending Due" }
        : null,
      detail: sourceLot ? `${sourceLot.amadNumber} • ${sourceLot.commodity}` : "",
    };
  }

  if (voucher.sourceModule === "SAUDA") {
    const sauda = context.saudaMap.get(voucher.sourceId);
    const payments = sauda ? context.paymentsByReference.get(sauda.saudaNumber) || [] : [];
    return {
      label: "Sauda",
      status: deriveSaudaSourceStatus(sauda, payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)),
      detail: sauda?.saudaNumber || "",
    };
  }

  if (voucher.sourceModule === "NIKASI") {
    const nikasi = context.nikasiMap.get(voucher.sourceId);
    const relatedBilling = context.billingByNikasiId.get(voucher.sourceId) || [];
    const entry = voucher.voucherType === "JOURNAL"
      ? relatedBilling.find((item) => item.chargeType === "BARDANA")
      : relatedBilling.find((item) => item.chargeType === "RENT") || relatedBilling[0];

    return {
      label: deriveNikasiSourceLabel(nikasi) || voucher.sourceModule,
      status: entry
        ? { key: String(entry.status || "PENDING").toLowerCase(), label: entry.status === "PAID" ? "Paid" : entry.status === "PARTIAL" ? "Partially Paid" : "Billed" }
        : null,
      detail: nikasi?.nikasiNumber || "",
    };
  }

  if (voucher.sourceModule === "RECEIPT" || voucher.sourceModule === "PAYMENT") {
    const payment = context.paymentById.get(voucher.sourceId);
    return {
      label: voucher.sourceModule === "RECEIPT" ? "Receipt" : "Payment",
      status: payment ? { key: String(payment.status).toLowerCase(), label: payment.status } : null,
      detail: payment?.reference || "",
    };
  }

  return {
    label: voucher.sourceModule,
    status: voucher.status ? { key: String(voucher.status).toLowerCase(), label: voucher.status } : null,
    detail: "",
  };
}

const nullableString = z.string().trim().nullable().optional();
const dateField = z.string().trim().nullable().optional();
const amountField = z.coerce.number().positive();
const counterAccountSchema = z.enum([LEDGER_ACCOUNT_CODES.CASH, LEDGER_ACCOUNT_CODES.BANK]);

const manualVoucherSchema = z.discriminatedUnion("voucherType", [
  z.object({
    voucherType: z.literal("RECEIPT"),
    voucherDate: dateField,
    amount: amountField,
    partyType: z.enum(["Farmer", "Vendor"]),
    partyId: z.string().min(1),
    lotId: nullableString,
    paymentMode: nullableString,
    counterAccountCode: counterAccountSchema.optional(),
    reference: nullableString,
    note: nullableString,
  }),
  z.object({
    voucherType: z.literal("PAYMENT"),
    voucherDate: dateField,
    amount: amountField,
    partyType: z.enum(["Farmer", "Vendor"]),
    partyId: z.string().min(1),
    lotId: nullableString,
    paymentMode: nullableString,
    counterAccountCode: counterAccountSchema.optional(),
    reference: nullableString,
    note: nullableString,
  }),
  z.object({
    voucherType: z.literal("CONTRA"),
    voucherDate: dateField,
    amount: amountField,
    debitAccountCode: counterAccountSchema,
    creditAccountCode: counterAccountSchema,
    reference: nullableString,
    note: nullableString,
  }).refine((value) => value.debitAccountCode !== value.creditAccountCode, {
    message: "Select different debit and credit accounts for contra voucher",
    path: ["creditAccountCode"],
  }),
  z.object({
    voucherType: z.literal("JOURNAL"),
    voucherDate: dateField,
    amount: amountField,
    debitAccountCode: z.string().min(1),
    creditAccountCode: z.string().min(1),
    debitPartyType: z.enum(["Farmer", "Vendor"]).optional(),
    debitPartyId: nullableString,
    creditPartyType: z.enum(["Farmer", "Vendor"]).optional(),
    creditPartyId: nullableString,
    lotId: nullableString,
    reference: nullableString,
    note: nullableString,
  }).refine((value) => value.debitAccountCode !== value.creditAccountCode, {
    message: "Select different debit and credit accounts for journal voucher",
    path: ["creditAccountCode"],
  }),
]);

function toVoucherDate(value) {
  return value ? new Date(`${value}T00:00:00.000Z`) : new Date();
}

async function assertPartyExists(tx, partyType, partyId, coldStorageId) {
  if (!partyType || !partyId) {
    return;
  }

  if (partyType === "Farmer") {
    const farmer = await tx.farmer.findFirst({ where: { id: partyId, coldStorageId }, select: { id: true } });
    if (!farmer) {
      throw new Error("Farmer not found");
    }
    return;
  }

  const vendor = await tx.vendor.findFirst({ where: { id: partyId, coldStorageId }, select: { id: true } });
  if (!vendor) {
    throw new Error("Vendor not found");
  }
}

// Batched version — validates multiple parties in 2 queries instead of N queries
async function assertPartiesExist(tx, parties, coldStorageId) {
  const farmerIds = [...new Set(parties.filter((p) => p.partyType === "Farmer" && p.partyId).map((p) => p.partyId))];
  const vendorIds = [...new Set(parties.filter((p) => p.partyType === "Vendor" && p.partyId).map((p) => p.partyId))];

  const [foundFarmers, foundVendors] = await Promise.all([
    farmerIds.length ? tx.farmer.findMany({ where: { id: { in: farmerIds }, coldStorageId }, select: { id: true } }) : [],
    vendorIds.length ? tx.vendor.findMany({ where: { id: { in: vendorIds }, coldStorageId }, select: { id: true } }) : [],
  ]);

  const foundFarmerIds = new Set(foundFarmers.map((f) => f.id));
  const foundVendorIds = new Set(foundVendors.map((v) => v.id));

  for (const { partyType, partyId } of parties) {
    if (!partyType || !partyId) continue;
    if (partyType === "Farmer" && !foundFarmerIds.has(partyId)) throw new Error("Farmer not found");
    if (partyType === "Vendor" && !foundVendorIds.has(partyId)) throw new Error("Vendor not found");
  }
}

async function assertLotExists(tx, lotId, coldStorageId) {
  if (!lotId) {
    return;
  }

  const lot = await tx.amadLot.findFirst({ where: { id: lotId, coldStorageId }, select: { id: true } });
  if (!lot) {
    throw new Error("Lot not found");
  }
}

function buildDateRange(searchParams) {
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (!from && !to) {
    return undefined;
  }

  const range = {};

  if (from) {
    range.gte = new Date(`${from}T00:00:00.000Z`);
  }

  if (to) {
    range.lte = new Date(`${to}T23:59:59.999Z`);
  }

  return range;
}

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const voucherType = searchParams.get("voucherType");
  const sourceModule = searchParams.get("sourceModule");
  const createdByUserId = searchParams.get("createdByUserId");
  const partyId = searchParams.get("partyId");
  const lotId = searchParams.get("lotId");
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const voucherDate = buildDateRange(searchParams);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get("limit") || "200", 10)));
  const skip = (page - 1) * limit;

  const andConditions = [];

  if (voucherType) {
    andConditions.push({ voucherType });
  }

  if (sourceModule) {
    andConditions.push({ sourceModule });
  }

  if (createdByUserId) {
    andConditions.push({ createdByUserId });
  }

  if (voucherDate) {
    andConditions.push({ voucherDate });
  }

  if (partyId) {
    andConditions.push({
      lines: {
        some: {
          OR: [{ farmerId: partyId }, { vendorId: partyId }],
        },
      },
    });
  }

  if (lotId) {
    andConditions.push({
      lines: {
        some: { lotId },
      },
    });
  }

  const where = andConditions.length > 0 ? { AND: [{ coldStorageId }, ...andConditions] } : { coldStorageId };

  const [vouchers, total] = await Promise.all([
    prisma.voucher.findMany({
      where,
      orderBy: [{ voucherDate: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit,
      include: {
        lines: {
          orderBy: { createdAt: "asc" },
          include: {
            ledgerAccount: true,
          },
        },
        audits: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    }),
    prisma.voucher.count({ where }),
  ]);

  const userIds = [...new Set(vouchers.map((voucher) => voucher.createdByUserId).filter(Boolean))];
  const farmerIds = [...new Set(vouchers.flatMap((voucher) => voucher.lines.map((line) => line.farmerId)).filter(Boolean))];
  const vendorIds = [...new Set(vouchers.flatMap((voucher) => voucher.lines.map((line) => line.vendorId)).filter(Boolean))];
  const lotIds = [...new Set(vouchers.flatMap((voucher) => voucher.lines.map((line) => line.lotId)).filter(Boolean))];

  const [users, farmers, vendors, lots] = await Promise.all([
    userIds.length ? prisma.user.findMany({ where: { id: { in: userIds }, coldStorageId }, select: { id: true, name: true, role: true } }) : [],
    farmerIds.length ? prisma.farmer.findMany({ where: { id: { in: farmerIds }, coldStorageId }, select: { id: true, name: true, accountNumber: true } }) : [],
    vendorIds.length ? prisma.vendor.findMany({ where: { id: { in: vendorIds }, coldStorageId }, select: { id: true, name: true, vendorCode: true } }) : [],
    lotIds.length ? prisma.amadLot.findMany({ where: { id: { in: lotIds }, coldStorageId }, select: { id: true, amadNumber: true, commodity: true } }) : [],
  ]);

  const userMap = new Map(users.map((user) => [user.id, user]));
  const farmerMap = new Map(farmers.map((farmer) => [farmer.id, farmer]));
  const vendorMap = new Map(vendors.map((vendor) => [vendor.id, vendor]));
  const lotMap = new Map(lots.map((lot) => [lot.id, lot]));

  const nikasiIds = [...new Set(vouchers.filter((voucher) => voucher.sourceModule === "NIKASI" && voucher.sourceId).map((voucher) => voucher.sourceId))];
  const saudaIds = [...new Set(vouchers.filter((voucher) => voucher.sourceModule === "SAUDA" && voucher.sourceId).map((voucher) => voucher.sourceId))];
  const paymentIds = [...new Set(vouchers.filter((voucher) => ["PAYMENT", "RECEIPT"].includes(voucher.sourceModule) && voucher.sourceId).map((voucher) => voucher.sourceId))];
  const voucherIds = vouchers.map((voucher) => voucher.id);

  const [nikasis, saudas, paymentsById, bardanaRows, billingEntries] = await Promise.all([
    nikasiIds.length
      ? prisma.nikasiTransaction.findMany({
          where: { id: { in: nikasiIds }, coldStorageId },
          select: {
            id: true,
            nikasiNumber: true,
            dispatchMode: true,
          },
        })
      : [],
    saudaIds.length
      ? prisma.saudaEntry.findMany({
          where: { id: { in: saudaIds }, coldStorageId },
          select: {
            id: true,
            saudaNumber: true,
            packets: true,
            dispatchedPackets: true,
            dueAmount: true,
            status: true,
            settlementStatus: true,
          },
        })
      : [],
    paymentIds.length
      ? prisma.payment.findMany({
          where: { id: { in: paymentIds }, coldStorageId },
          select: {
            id: true,
            status: true,
            reference: true,
            amount: true,
          },
        })
      : [],
    voucherIds.length
      ? prisma.bardanaEntry.findMany({
          where: { voucherId: { in: voucherIds }, coldStorageId },
          select: {
            voucherId: true,
            amount: true,
            paidAmount: true,
            balanceAmount: true,
            paymentType: true,
            direction: true,
          },
        })
      : [],
    [...new Set([...lotIds, ...nikasiIds])].length
      ? prisma.billingEntry.findMany({
          where: {
            coldStorageId,
            OR: [
              lotIds.length ? { lotId: { in: lotIds } } : undefined,
              nikasiIds.length ? { nikasiId: { in: nikasiIds } } : undefined,
            ].filter(Boolean),
          },
          select: {
            id: true,
            lotId: true,
            nikasiId: true,
            farmerId: true,
            chargeType: true,
            description: true,
            status: true,
          },
        })
      : [],
  ]);

  const paymentReferences = [...new Set([
    ...nikasis.map((nikasi) => nikasi.nikasiNumber),
    ...saudas.map((sauda) => sauda.saudaNumber),
  ])];
  const referencePayments = paymentReferences.length
    ? await prisma.payment.findMany({
        where: {
          coldStorageId,
          reference: { in: paymentReferences },
          status: { not: "CANCELLED" },
        },
        select: {
          id: true,
          status: true,
          reference: true,
          amount: true,
        },
      })
    : [];

  const nikasiMap = new Map(nikasis.map((item) => [item.id, item]));
  const saudaMap = new Map(saudas.map((item) => [item.id, item]));
  const paymentById = new Map(paymentsById.map((item) => [item.id, item]));
  const bardanaByVoucherId = bardanaRows.reduce((map, row) => {
    const current = map.get(row.voucherId) || [];
    current.push(row);
    map.set(row.voucherId, current);
    return map;
  }, new Map());
  const billingByLotId = billingEntries.reduce((map, entry) => {
    const current = map.get(entry.lotId) || [];
    current.push(entry);
    map.set(entry.lotId, current);
    return map;
  }, new Map());
  const billingByNikasiId = billingEntries.reduce((map, entry) => {
    if (!entry.nikasiId) {
      return map;
    }

    const current = map.get(entry.nikasiId) || [];
    current.push(entry);
    map.set(entry.nikasiId, current);
    return map;
  }, new Map());
  const paymentsByReference = referencePayments.reduce((map, payment) => {
    const current = map.get(payment.reference) || [];
    current.push(payment);
    map.set(payment.reference, current);
    return map;
  }, new Map());

  const sourceContextMaps = {
    bardanaByVoucherId,
    billingByLotId,
    billingByNikasiId,
    lotMap,
    nikasiMap,
    paymentById,
    paymentsByReference,
    saudaMap,
  };

  const shaped = vouchers.map((voucher) => {
    const parties = voucher.lines.flatMap((line) => {
      const farmer = line.farmerId ? farmerMap.get(line.farmerId) : null;
      const vendor = line.vendorId ? vendorMap.get(line.vendorId) : null;
      return [
        farmer ? { id: farmer.id, type: "Farmer", name: farmer.name, code: farmer.accountNumber } : null,
        vendor ? { id: vendor.id, type: "Vendor", name: vendor.name, code: vendor.vendorCode } : null,
      ].filter(Boolean);
    });

    const lotsForVoucher = voucher.lines
      .map((line) => (line.lotId ? lotMap.get(line.lotId) : null))
      .filter(Boolean);

    const createdBy = voucher.createdByUserId ? userMap.get(voucher.createdByUserId) : null;
    const sourceContext = deriveVoucherSourceContext(voucher, sourceContextMaps);
    const paymentStatusSummary = (() => {
      if (voucher.sourceModule === "RECEIPT" || voucher.sourceModule === "PAYMENT") {
        const payment = paymentById.get(voucher.sourceId);
        return payment ? summarizePaymentStatuses([payment]) : null;
      }

      if (voucher.sourceModule === "SAUDA") {
        const sauda = saudaMap.get(voucher.sourceId);
        return sauda ? summarizePaymentStatuses(paymentsByReference.get(sauda.saudaNumber) || []) : null;
      }

      if (voucher.sourceModule === "NIKASI") {
        const nikasi = nikasiMap.get(voucher.sourceId);
        return nikasi ? summarizePaymentStatuses(paymentsByReference.get(nikasi.nikasiNumber) || []) : null;
      }

      return null;
    })();

    return {
      id: voucher.id,
      voucherNumber: voucher.voucherNumber,
      voucherType: voucher.voucherType,
      sourceModule: voucher.sourceModule,
      sourceId: voucher.sourceId,
      voucherDate: voucher.voucherDate.toISOString().slice(0, 10),
      narration: voucher.narration || "-",
      totalAmount: Number(voucher.totalAmount || 0),
      status: voucher.status,
      aggregateStatus: paymentStatusSummary?.aggregateStatus || voucher.status,
      createdByUserId: voucher.createdByUserId,
      createdByName: createdBy?.name || "System",
      createdByRole: createdBy?.role || "-",
      sourceLabel: sourceContext?.label || voucher.sourceModule,
      sourceStatus: sourceContext?.status || null,
      sourceDetail: sourceContext?.detail || "",
      paymentStatusSummary,
      parties,
      lots: lotsForVoucher.map((lot) => ({ id: lot.id, amadNumber: lot.amadNumber, commodity: lot.commodity })),
      lines: voucher.lines.map((line) => ({
        id: line.id,
        ledgerAccountCode: line.ledgerAccount.accountCode,
        ledgerAccountName: line.ledgerAccount.accountName,
        farmerId: line.farmerId,
        vendorId: line.vendorId,
        lotId: line.lotId,
        debitAmount: Number(line.debitAmount || 0),
        creditAmount: Number(line.creditAmount || 0),
        note: line.note || "",
      })),
      lastAudit: voucher.audits[0]
        ? {
            action: voucher.audits[0].action,
            note: voucher.audits[0].note || "",
            userId: voucher.audits[0].userId,
          }
        : null,
    };
  });

  const filtered = search
    ? shaped.filter((voucher) => {
        const haystack = [
          voucher.voucherNumber,
          voucher.voucherType,
          voucher.sourceModule,
          voucher.narration,
          voucher.createdByName,
          ...voucher.parties.map((party) => `${party.name} ${party.code || ""}`),
          ...voucher.lots.map((lot) => `${lot.amadNumber} ${lot.commodity || ""}`),
        ]
          .join(" ")
          .toLowerCase();

        return haystack.includes(search);
      })
    : shaped;

  return NextResponse.json({
    summary: {
      totalVouchers: filtered.length,
      totalAmount: filtered.reduce((sum, voucher) => sum + voucher.totalAmount, 0),
      byType: filtered.reduce((acc, voucher) => {
        acc[voucher.voucherType] = (acc[voucher.voucherType] || 0) + 1;
        return acc;
      }, {}),
    },
    filters: {
      users: users.map((user) => ({ id: user.id, name: user.name, role: user.role })),
      voucherTypes: [...new Set(vouchers.map((voucher) => voucher.voucherType))],
      sourceModules: [...new Set(vouchers.map((voucher) => voucher.sourceModule))],
    },
    vouchers: filtered,
  }, { headers: { "X-Total-Count": String(total) } });
}

export async function POST(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  try {
    const body = await request.json();
    const data = manualVoucherSchema.parse(body);
    const [voucherNumber] = await reserveVoucherNumbers(1, coldStorageId);

    const created = await prisma.$transaction(async (tx) => {
      if (data.voucherType === "RECEIPT") {
        await assertPartiesExist(tx, [{ partyType: data.partyType, partyId: data.partyId }], coldStorageId);
        await assertLotExists(tx, data.lotId || null, coldStorageId);

        return postReceiptVoucher(tx, {
          coldStorageId,
          voucherNumber,
          createdByUserId: session.user.id,
          voucherDate: toVoucherDate(data.voucherDate),
          amount: data.amount,
          farmerId: data.partyType === "Farmer" ? data.partyId : null,
          vendorId: data.partyType === "Vendor" ? data.partyId : null,
          lotId: data.lotId || null,
          reference: data.reference || null,
          paymentMode: data.paymentMode || (data.counterAccountCode === LEDGER_ACCOUNT_CODES.BANK ? "Bank" : "Cash"),
          counterAccountCode: data.counterAccountCode || LEDGER_ACCOUNT_CODES.CASH,
          note: data.note || null,
        });
      }

      if (data.voucherType === "PAYMENT") {
        await assertPartiesExist(tx, [{ partyType: data.partyType, partyId: data.partyId }], coldStorageId);
        await assertLotExists(tx, data.lotId || null, coldStorageId);

        return postPaymentVoucher(tx, {
          coldStorageId,
          voucherNumber,
          createdByUserId: session.user.id,
          voucherDate: toVoucherDate(data.voucherDate),
          amount: data.amount,
          farmerId: data.partyType === "Farmer" ? data.partyId : null,
          vendorId: data.partyType === "Vendor" ? data.partyId : null,
          lotId: data.lotId || null,
          reference: data.reference || null,
          paymentMode: data.paymentMode || (data.counterAccountCode === LEDGER_ACCOUNT_CODES.BANK ? "Bank" : "Cash"),
          counterAccountCode: data.counterAccountCode || LEDGER_ACCOUNT_CODES.CASH,
          note: data.note || null,
        });
      }

      if (data.voucherType === "CONTRA") {
        return {
          voucher: await createVoucherRecord(tx, {
            coldStorageId,
            voucherNumber,
            voucherType: "CONTRA",
            sourceModule: "CONTRA",
            sourceId: null,
            voucherDate: toVoucherDate(data.voucherDate),
            narration: data.note || `Contra voucher ${data.reference || voucherNumber}`,
            totalAmount: data.amount,
            createdByUserId: session.user.id,
            lines: [
              {
                accountCode: data.debitAccountCode,
                debitAmount: data.amount,
                creditAmount: 0,
              },
              {
                accountCode: data.creditAccountCode,
                debitAmount: 0,
                creditAmount: data.amount,
              },
            ],
            auditNote: data.reference || data.note || `Contra voucher ${voucherNumber} created`,
          }),
          payment: null,
        };
      }

      await assertPartiesExist(tx, [
        { partyType: data.debitPartyType, partyId: data.debitPartyId || null },
        { partyType: data.creditPartyType, partyId: data.creditPartyId || null },
      ], coldStorageId);
      await assertLotExists(tx, data.lotId || null, coldStorageId);

      return {
        voucher: await createVoucherRecord(tx, {
          coldStorageId,
          voucherNumber,
          voucherType: "JOURNAL",
          sourceModule: "JOURNAL",
          sourceId: null,
          voucherDate: toVoucherDate(data.voucherDate),
          narration: data.note || `Journal voucher ${data.reference || voucherNumber}`,
          totalAmount: data.amount,
          createdByUserId: session.user.id,
          lines: [
            {
              accountCode: data.debitAccountCode,
              farmerId: data.debitPartyType === "Farmer" ? data.debitPartyId || null : null,
              vendorId: data.debitPartyType === "Vendor" ? data.debitPartyId || null : null,
              lotId: data.lotId || null,
              debitAmount: data.amount,
              creditAmount: 0,
            },
            {
              accountCode: data.creditAccountCode,
              farmerId: data.creditPartyType === "Farmer" ? data.creditPartyId || null : null,
              vendorId: data.creditPartyType === "Vendor" ? data.creditPartyId || null : null,
              lotId: data.lotId || null,
              debitAmount: 0,
              creditAmount: data.amount,
            },
          ],
          auditNote: data.reference || data.note || `Journal voucher ${voucherNumber} created`,
        }),
        payment: null,
      };
    }, {
      timeout: 30000,
    });

    // broadcastAppNotification({
    //   coldStorageId,
    //   title: `New ${created.voucher.voucherType} Voucher`,
    //   message: `Voucher ${created.voucher.voucherNumber} (${created.voucher.voucherType}) created for Rs ${data.amount}.`,
    //   icon: "voucher",
    //   actionUrl: `/voucher`,
    // }).catch(() => {});

    return NextResponse.json(
      {
        id: created.voucher.id,
        voucherNumber: created.voucher.voucherNumber,
        voucherType: created.voucher.voucherType,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}