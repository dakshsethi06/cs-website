import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { decrypt, encrypt, maskPan, maskBankAccount } from "@/lib/encryption";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";
import { calculateVendorPendingPayment } from "@/lib/financeSettlement";

const nullableString = z.string().trim().nullable().optional();
const emptyToNull = (val) => (val === "" || val === undefined ? null : val);

const phoneRegex = /^\d{10}$/;
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const pinRegex = /^\d{6}$/;
const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const bankAccountSchema = z.object({
  id: z.string().optional(),
  bankName: nullableString,
  branch: nullableString,
  accountNumber: nullableString,
  ifsc: nullableString,
  upi: nullableString,
  isPrimary: z.boolean().optional(),
});

const vendorUpdateSchema = z.object({
  name: z.string().trim().min(2),
  gender: nullableString,
  contactPerson: nullableString,
  phone: z.string().trim().regex(phoneRegex, "Invalid mobile number format"),
  email: z.preprocess(emptyToNull, z.string().trim().email("Invalid email").nullable().optional()),
  altPhone: z.preprocess(emptyToNull, z.string().trim().regex(phoneRegex, "Invalid alternate mobile number format").nullable().optional()),
  gstNumber: z.preprocess(emptyToNull, z.string().trim().regex(gstRegex, "Invalid GST number format").nullable().optional()),
  panNumber: z.preprocess(emptyToNull, z.string().trim().regex(panRegex, "Invalid PAN format").nullable().optional()),
  city: nullableString,
  district: nullableString,
  state: nullableString,
  pinCode: z.preprocess(emptyToNull, z.string().trim().regex(pinRegex, "Invalid PIN code format").nullable().optional()),
  address: nullableString,
  vendorType: nullableString,
  vendorSubtype: nullableString,
  contractorService: nullableString,
  serviceChargePerPacket: z.number().optional().nullable(),
  primaryCommodity: nullableString,
  creditLimit: z.number().optional().nullable(),
  paymentTerms: nullableString,
  notes: nullableString,
  banks: z.array(bankAccountSchema).optional().default([]),
});


function formatDate(value) {
  if (!value) {
    return null;
  }

  return new Date(value).toISOString().slice(0, 10);
}

export async function GET(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const { id: vendorId } = await params;

  const vendor = await prisma.vendor.findFirst({
    where: { id: vendorId, coldStorageId },
    include: {
      bankAccounts: {
        orderBy: { createdAt: "asc" },
      },
      nikasiTransactions: {
        orderBy: { createdAt: "desc" },
        include: {
          lot: true,
          farmer: true,
        },
      },
      saudaEntries: {
        orderBy: { createdAt: "desc" },
        include: {
          farmer: true,
          lot: true,
        },
      },
      billingEntries: {
        orderBy: { createdAt: "desc" },
      },
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!vendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  const purchases = vendor.nikasiTransactions.map((entry) => ({
    id: entry.id,
    nikasiNumber: entry.nikasiNumber,
    date: formatDate(entry.createdAt),
    farmer: entry.farmer?.name || "-",
    commodity: entry.lot?.commodity || "-",
    variety: entry.lot?.kism || "-",
    packets: entry.packetsDispatched,
    weight: Number(entry.weightQtl || 0),
    destination: entry.dispatchTo || vendor.name,
    vehicle: entry.vehicleNumber || "-",
    status: entry.status,
  }));

  const deals = vendor.saudaEntries.map((entry) => ({
    id: entry.id,
    saudaNumber: entry.saudaNumber,
    date: formatDate(entry.createdAt),
    farmer: entry.farmer?.name || "-",
    commodity: entry.commodity || entry.lot?.commodity || "-",
    packets: entry.packets,
    dispatchedPackets: Number(entry.dispatchedPackets || 0),
    grossAmount: Number(entry.grossAmount || 0),
    dueAmount: Number(entry.dueAmount || 0),
    status: entry.status || "OPEN",
  }));

  const billing = vendor.billingEntries.map((entry) => ({
    id: entry.id,
    invoiceNumber: entry.invoiceNumber || entry.id.slice(0, 8).toUpperCase(),
    date: formatDate(entry.createdAt),
    type: entry.chargeType,
    description: entry.description,
    period: entry.periodLabel || formatDate(entry.createdAt),
    amount: Number(entry.amount || 0),
    paid: Number(entry.paidAmount || 0),
    balance: Number(entry.amount || 0) - Number(entry.paidAmount || 0),
    status: String(entry.status || "PENDING").toLowerCase(),
  }));

  const payments = vendor.payments.map((entry) => ({
    id: entry.id,
    date: formatDate(entry.createdAt),
    direction: entry.direction,
    amount: Number(entry.amount || 0),
    mode: entry.paymentMode || "Ledger",
    note: entry.note || "-",
    reference: entry.reference || "-",
  }));

  const pendingPayment = await calculateVendorPendingPayment(prisma, {
    vendorId: vendor.id,
    coldStorageId,
  });
  const purchaseWeight = purchases.reduce((sum, entry) => sum + entry.weight, 0);
  const saleLiability = payments
    .filter((entry) => entry.direction === "INBOUND")
    .reduce((sum, entry) => sum + entry.amount, 0);

  const isAdmin = session.user.role === "ADMIN";
  const decPan = decrypt(vendor.panNumber);

  const decryptedBankAccounts = vendor.bankAccounts.map((ba) => ({
    ...ba,
    accountNumber: decrypt(ba.accountNumber),
    ifsc: decrypt(ba.ifsc),
    upi: decrypt(ba.upi),
  }));

  return NextResponse.json({
    vendor: {
      id: vendor.id,
      vendorCode: vendor.vendorCode,
      name: vendor.name,
      gender: vendor.gender || "-",
      contactPerson: vendor.contactPerson || "-",
      phone: vendor.phone || "-",
      altPhone: vendor.altPhone || "-",
      email: vendor.email || "-",
      gstNumber: vendor.gstNumber || "-",
      panNumber: isAdmin ? decPan : maskPan(decPan) || "-",
      city: vendor.city || "-",
      district: vendor.district || "-",
      state: vendor.state || "-",
      pinCode: vendor.pinCode || "-",
      fullAddress: vendor.address || "-",
      vendorType: vendor.vendorType || "-",
      vendorSubtype: vendor.vendorSubtype || "-",
      contractorService: vendor.contractorService || "-",
      primaryCommodity: vendor.primaryCommodity || "-",
      paymentTerms: vendor.paymentTerms || "-",
      creditLimit: Number(vendor.creditLimit || 0),
      pendingPayment,
      saleLiability,
      totalPurchases: purchaseWeight,
      notes: vendor.notes || "",
      status: vendor.active ? "active" : "inactive",
      bankDetails: decryptedBankAccounts[0]
        ? {
            bankName: decryptedBankAccounts[0].bankName,
            branch: decryptedBankAccounts[0].branch,
            accountNumber: isAdmin ? decryptedBankAccounts[0].accountNumber : maskBankAccount(decryptedBankAccounts[0].accountNumber),
            ifsc: decryptedBankAccounts[0].ifsc,
            upi: decryptedBankAccounts[0].upi,
          }
        : {
            bankName: "-",
            branch: "-",
            accountNumber: "-",
            ifsc: "-",
            upi: "-",
          },
      bankAccounts: isAdmin
        ? decryptedBankAccounts
        : decryptedBankAccounts.map((ba) => ({
            ...ba,
            accountNumber: maskBankAccount(ba.accountNumber),
          })),
    },
    purchases,
    deals,
    billing,
    payments,
  });
}

export async function PUT(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  const { id: vendorId } = await params;

  try {
    const body = await request.json();
    const data = vendorUpdateSchema.parse(body);

    const vendor = await prisma.vendor.findFirst({ where: { id: vendorId, coldStorageId } });
    if (!vendor) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    // Check phone uniqueness if changed
    if (data.phone && data.phone !== vendor.phone) {
      const [existingFarmer, existingVendor] = await Promise.all([
        prisma.farmer.findFirst({ where: { coldStorageId, phone: data.phone }, select: { id: true } }),
        prisma.vendor.findFirst({ where: { coldStorageId, phone: data.phone, id: { not: vendorId } }, select: { id: true } }),
      ]);
      if (existingFarmer || existingVendor) {
        return NextResponse.json(
          { error: "This mobile number is already registered to another party in this cold storage." },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.vendor.update({
        where: { id: vendorId },
        data: {
          name: data.name,
          gender: data.gender || null,
          contactPerson: data.contactPerson || null,
          phone: data.phone || null,
          email: data.email || null,
          altPhone: data.altPhone || null,
          gstNumber: data.gstNumber || null,
          panNumber: encrypt(data.panNumber) || null,
          city: data.city || null,
          district: data.district || null,
          state: data.state || null,
          pinCode: data.pinCode || null,
          address: data.address || null,
          vendorType: data.vendorType || null,
          vendorSubtype: data.vendorSubtype || null,
          contractorService: data.contractorService || null,
          serviceChargePerPacket: data.serviceChargePerPacket ?? vendor.serviceChargePerPacket,
          primaryCommodity: data.primaryCommodity || null,
          creditLimit: data.creditLimit ?? vendor.creditLimit,
          paymentTerms: data.paymentTerms || null,
          notes: data.notes || null,
        },
      });

      // Replace bank accounts
      if (data.banks.length > 0) {
        await tx.vendorBankAccount.deleteMany({ where: { vendorId } });
        await tx.vendorBankAccount.createMany({
          data: data.banks
            .filter((bank) => Object.values(bank).some((v) => v && v !== false))
            .map((bank, index) => ({
              vendorId,
              bankName: bank.bankName || null,
              branch: bank.branch || null,
              accountNumber: encrypt(bank.accountNumber) || null,
              ifsc: encrypt(bank.ifsc) || null,
              upi: encrypt(bank.upi) || null,
              isPrimary: bank.isPrimary ?? index === 0,
            })),
        });
      }

      return result;
    });

    return NextResponse.json({ id: updated.id, name: updated.name });
  } catch (error) {
    return handleApiError(error);
  }
}
