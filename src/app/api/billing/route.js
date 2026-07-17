import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { formatISTDate, getISTMonthKey, startOfISTMonth } from "@/lib/timezoneIST";

const paymentTransitions = {
  PENDING: ["PARTIAL", "PAID", "CANCELLED"],
  PARTIAL: ["PAID", "CANCELLED"],
  PAID: [],
  CANCELLED: [],
};

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return formatISTDate(value, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function normalizeStatus(entry) {
  if (entry.status === "PAID") {
    return "paid";
  }

  if (entry.status === "PARTIAL") {
    return "pending";
  }

  if (entry.dueDate && new Date(entry.dueDate) < new Date()) {
    return "overdue";
  }

  return "pending";
}

function deriveInvoiceSection(entry) {
  if (entry.nikasi?.dispatchMode === "FARMER_WITHDRAWAL") {
    if (entry.chargeType === "BARDANA") {
      return "Farmer Withdrawal Bardana";
    }

    if (entry.chargeType === "RENT") {
      return "Farmer Withdrawal Rent";
    }
  }

  if (entry.nikasiId) {
    return "Nikasi";
  }

  if (entry.description.includes("Storage rent for Amad")) {
    return "Amad Rent";
  }

  if (entry.description.includes("charges for Amad")) {
    return "Amad Loading";
  }

  if (entry.chargeType === "BARDANA") {
    return "Bardana";
  }

  return "General";
}

function deriveInvoiceStatusDetail(entry) {
  if (entry.chargeType === "BARDANA") {
    if (Number(entry.paidAmount || 0) <= 0) {
      return "Carried Forward";
    }

    if (Number(entry.paidAmount || 0) >= Number(entry.amount || 0)) {
      return "Fully Paid";
    }

    return "Partially Paid";
  }

  if (entry.description.includes("Storage rent for Amad")) {
    return entry.status === "PAID" ? "Rent cleared" : "Rent pending against farmer";
  }

  if (entry.description.includes("charges for Amad")) {
    return entry.status === "PAID" ? "Loading cleared" : "Loading pending against farmer";
  }

  if (entry.nikasi?.dispatchMode === "FARMER_WITHDRAWAL" && entry.chargeType === "RENT") {
    return Number(entry.paidAmount || 0) > 0 ? "Billed now and partly collected" : "Billed now";
  }

  return entry.status === "PAID" ? "Settled" : "Pending";
}

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "50", 10)));
  const skip = (page - 1) * limit;

  const [entries, entryCount, payments, paymentCount] = await Promise.all([
    prisma.billingEntry.findMany({
      where: { coldStorageId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        farmer: { select: { id: true, name: true } },
        vendor: { select: { id: true, name: true } },
        nikasi: { select: { id: true, dispatchMode: true } },
      },
    }),
    prisma.billingEntry.count({ where: { coldStorageId } }),
    prisma.payment.findMany({
      where: { coldStorageId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        farmer: { select: { id: true, name: true } },
        vendor: { select: { id: true, name: true } },
      },
    }),
    prisma.payment.count({ where: { coldStorageId } }),
  ]);

  const invoices = entries.map((entry) => ({
    id: entry.invoiceNumber || entry.id.slice(0, 8).toUpperCase(),
    billingEntryId: entry.id,
    date: formatDate(entry.createdAt),
    farmer: entry.farmer?.name || entry.vendor?.name || "-",
    type: entry.description,
    section: deriveInvoiceSection(entry),
    period: entry.periodLabel || formatDate(entry.createdAt),
    amount: Number(entry.amount || 0),
    paid: Number(entry.paidAmount || 0),
    status: normalizeStatus(entry),
    statusDetail: deriveInvoiceStatusDetail(entry),
    chargeType: entry.chargeType,
  }));

  const paymentRows = payments.map((payment) => ({
    id: payment.id,
    date: formatDate(payment.createdAt),
    party: payment.farmer?.name || payment.vendor?.name || "-",
    partyType: payment.farmerId ? "Farmer" : "Vendor",
    direction: payment.direction,
    amount: Number(payment.amount || 0),
    paymentMode: payment.paymentMode,
    reference: payment.reference || "-",
    note: payment.note || "",
    status: payment.status,
    allowedTransitions: paymentTransitions[payment.status] || [],
  }));

  const totalRevenue = invoices.reduce((sum, invoice) => sum + invoice.amount, 0);
  const totalCollected = invoices.reduce((sum, invoice) => sum + invoice.paid, 0);
  const totalPending = invoices.reduce(
    (sum, invoice) => sum + Math.max(invoice.amount - invoice.paid, 0),
    0
  );
  const currentMonth = getISTMonthKey(startOfISTMonth(new Date()));
  const thisMonth = invoices
    .filter((invoice) => getISTMonthKey(invoice.createdAt) === currentMonth)
    .reduce((sum, invoice) => sum + invoice.amount, 0);

  const response = NextResponse.json({
    summary: {
      totalRevenue,
      totalPending,
      totalCollected,
      thisMonth,
      paymentEntries: paymentCount,
    },
    invoices,
    payments: paymentRows,
  });
  response.headers.set("X-Total-Invoices", String(entryCount));
  response.headers.set("X-Total-Payments", String(paymentCount));
  return response;
}
