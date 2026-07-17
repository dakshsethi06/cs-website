import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { generateBardanaNumber } from "@/lib/identifiers";
import { withAuth } from "@/lib/apiAuth";
import { postBardanaVoucher, reserveVoucherNumbers } from "@/lib/voucherPosting";
import { deriveLedgerStatus } from "@/lib/financeSettlement";
import { handleApiError } from "@/lib/apiError";
import { sendTransactionalSms } from "@/lib/notifications";
// import { broadcastAppNotification } from "@/lib/appNotifications";
import { consumeVerifiedOtp } from "@/lib/verification";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";


const nullableString = z.string().trim().nullable().optional();

const bardanaItemSchema = z.object({
  itemType: z.string().trim().min(1),
  quantity: z.number().int().positive(),
  rate: z.number().nonnegative(),
  note: nullableString,
});

const bardanaSchema = z.object({
  date: z.string().nullable().optional(),
  partyType: z.enum(["Farmer", "Vendor"]),
  partyId: z.string().min(1),
  contactNumber: nullableString,
  marfat: nullableString,
  paymentType: z.enum(["Paid Now", "Add to Account", "Partial Payment"]),
  paymentMethod: nullableString,
  paidAmount: z.number().min(0).optional(),
  direction: z.enum(["INWARD", "OUTWARD", "RETURN", "PURCHASE"]).optional(),
  verificationToken: z.string().trim().optional().default(""),
  items: z.array(bardanaItemSchema).min(1),
});

function roundAmount(value) {
  return Number(Number(value || 0).toFixed(2));
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Date(value).toISOString().slice(0, 10);
}

function normalizeBardanaReceipts(rows) {
  const grouped = new Map();

  for (const row of rows) {
    const key = row.parchiNumber;
    const current = grouped.get(key);
    const party = row.farmer || row.vendor;
    const item = {
      id: row.id,
      bardanaType: row.itemType,
      quantity: row.quantity,
      rate: Number(row.rate || 0),
      amount: Number(row.amount || 0),
      remark: row.note || "",
    };

    if (!current) {
      grouped.set(key, {
        receiptId: key,
        parchiNumber: key,
        date: formatDate(row.createdAt),
        createdAt: row.createdAt,
        partyId: row.farmerId || row.vendorId || null,
        partyName: party?.name || "-",
        partyType: row.farmerId ? "Farmer" : "Vendor",
        contactNumber: row.contactNumber || party?.phone || "",
        marfat: row.marfat || "",
        paymentType: row.paymentType || "Paid Now",
        paymentMethod: row.paymentMethod || null,
        paidAmount: Number(row.paidAmount || 0),
        remainingBalance: Number(row.balanceAmount || 0),
        totalAmount: Number(row.paidAmount || 0) + Number(row.balanceAmount || 0),
        status: (row.status || "OPEN").toLowerCase(),
        items: [item],
      });
      continue;
    }

    current.items.push(item);
  }

  return Array.from(grouped.values())
    .map((receipt) => ({
      ...receipt,
      itemCount: receipt.items.length,
      totalAmount: roundAmount(receipt.items.reduce((sum, item) => sum + item.amount, 0)),
    }))
    .map((receipt) => ({
      ...receipt,
      paidAmount: receipt.paymentType === "Add to Account" ? 0 : roundAmount(receipt.paidAmount),
      remainingBalance:
        receipt.paymentType === "Add to Account"
          ? receipt.totalAmount
          : receipt.paymentType === "Paid Now"
            ? 0
            : roundAmount(receipt.remainingBalance),
    }))
    .map((receipt) => ({
      ...receipt,
      status:
        receipt.remainingBalance <= 0
          ? "completed"
          : receipt.paidAmount > 0
            ? "partial"
            : "pending",
    }))
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
}

export async function GET(request) {
  try {
    const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
    if (denied) return denied;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(500, Math.max(1, parseInt(searchParams.get("limit") || "200", 10)));
    const skip = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      prisma.bardanaEntry.findMany({
        where: { coldStorageId },
        orderBy: [
          { createdAt: "desc" },
          { parchiNumber: "desc" },
        ],
        skip,
        take: limit,
        include: {
          farmer: true,
          vendor: true,
          lot: true,
        },
      }),
      prisma.bardanaEntry.count({ where: { coldStorageId } }),
    ]);

    return NextResponse.json(normalizeBardanaReceipts(rows), {
      headers: { "X-Total-Count": String(total) },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  try {
    const body = await request.json();
    const data = bardanaSchema.parse(body);
    const partyField = data.partyType === "Farmer" ? "farmerId" : "vendorId";

    const [farmer, vendor] = await Promise.all([
      data.partyType === "Farmer" ? prisma.farmer.findFirst({ where: { id: data.partyId, coldStorageId } }) : null,
      data.partyType === "Vendor" ? prisma.vendor.findFirst({ where: { id: data.partyId, coldStorageId } }) : null,
    ]);

    if (data.partyType === "Farmer" && !farmer) {
      return NextResponse.json({ error: "Farmer not found" }, { status: 404 });
    }

    if (data.partyType === "Vendor" && !vendor) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    const cleanItems = data.items.filter((item) => item.itemType && item.quantity > 0);
    if (cleanItems.length === 0) {
      return NextResponse.json({ error: "Please add at least one bardana item." }, { status: 400 });
    }

    const approvalPhone = data.contactNumber || farmer?.phone || vendor?.phone || "";

    if (!approvalPhone) {
      return NextResponse.json(
        { error: "A party mobile number is required for Bardana OTP approval." },
        { status: 400 }
      );
    }

    if (!data.verificationToken) {
      return NextResponse.json(
        { error: "Bardana OTP approval is required before saving." },
        { status: 400 }
      );
    }

    const parchiNumber = await generateBardanaNumber(coldStorageId);
    const totalAmount = roundAmount(
      cleanItems.reduce((sum, item) => sum + item.quantity * item.rate, 0)
    );

    let paidAmount = 0;
    let paymentMethod = null;

    if (data.paymentType === "Paid Now") {
      paidAmount = totalAmount;
      paymentMethod = data.paymentMethod || "Cash";
    } else if (data.paymentType === "Partial Payment") {
      paidAmount = roundAmount(data.paidAmount || 0);
      paymentMethod = data.paymentMethod || "Cash";
    }

    if (paidAmount > totalAmount) {
      return NextResponse.json({ error: "Paid amount cannot exceed total amount." }, { status: 400 });
    }

    const balanceAmount = roundAmount(totalAmount - paidAmount);
    const receiptStatus = deriveLedgerStatus(totalAmount, paidAmount);
    const status = receiptStatus === "PAID" ? "COMPLETED" : receiptStatus === "PARTIAL" ? "PARTIAL" : "PENDING";
    const createdAt = data.date ? new Date(data.date) : undefined;

    const [voucherNumber] = await reserveVoucherNumbers(1, coldStorageId);

    const createdRows = await prisma.$transaction(async (tx) => {
      // Consume OTP inside transaction — rolls back if anything else fails
      const verification = await consumeVerifiedOtp({
        phone: approvalPhone,
        purpose: "BARDANA_APPROVAL",
        verificationToken: data.verificationToken,
        prismaClient: tx,
      });

      if (!verification.success) {
        throw new Error(verification.error);
      }

      const rows = [];

      for (const item of cleanItems) {
        const row = await tx.bardanaEntry.create({
          data: {
            coldStorageId,
            parchiNumber,
            ...(createdAt ? { createdAt } : {}),
            [partyField]: data.partyId,
            contactNumber: data.contactNumber || null,
            marfat: data.marfat || null,
            itemType: item.itemType,
            quantity: item.quantity,
            rate: item.rate,
            amount: roundAmount(item.quantity * item.rate),
            direction: data.direction || "OUTWARD",
            paymentType: data.paymentType,
            paymentMethod,
            paidAmount,
            balanceAmount,
            status,
            note: item.note || null,
            createdByUserId: session.user.id,
          },
          include: {
            farmer: true,
            vendor: true,
            lot: true,
          },
        });

        rows.push(row);
      }

      await postBardanaVoucher(tx, {
        coldStorageId,
        voucherNumber,
        createdByUserId: session.user.id,
        sourceId: parchiNumber,
        voucherDate: createdAt || rows[0].createdAt,
        direction: data.direction || "OUTWARD",
        partyType: data.partyType,
        partyId: data.partyId,
        lotId: rows[0]?.lotId || null,
        totalAmount,
        paidAmount,
        balanceAmount,
        bardanaEntryIds: rows.map((row) => row.id),
      });

      return rows;
    });

    const receipts = normalizeBardanaReceipts(createdRows);

    if (receipts[0]?.contactNumber) {
      sendTransactionalSms({
        coldStorageId,
        eventType: "BARDANA_CREATED",
        recipientPhone: receipts[0].contactNumber,
        recipientName: receipts[0].partyName,
        message: `Annsetu Bardana ${receipts[0].parchiNumber}: total Rs ${receipts[0].totalAmount}, paid Rs ${receipts[0].paidAmount}, balance Rs ${receipts[0].remainingBalance}.`,
        relatedModel: "BardanaEntry",
        relatedId: createdRows[0]?.id || null,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    // broadcastAppNotification({
    //   coldStorageId,
    //   title: "Bardana Entry Added",
    //   message: `Bardana ${receipts[0].parchiNumber}: Rs ${receipts[0].totalAmount} for ${receipts[0].partyName}.`,
    //   icon: "bardana",
    //   actionUrl: `/bardana`,
    // }).catch(() => {});

    return NextResponse.json(receipts[0], { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
