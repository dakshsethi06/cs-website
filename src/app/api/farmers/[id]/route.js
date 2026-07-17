import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { decrypt, encrypt, maskAadhaar, maskPan, maskBankAccount } from "@/lib/encryption";
import { logPiiAccess } from "@/lib/piiAudit";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";

const nullableString = z.string().trim().nullable().optional();
const emptyToNull = (val) => (val === "" || val === undefined ? null : val);

const phoneRegex = /^\d{10}$/;
const aadhaarRegex = /^\d{12}$/;
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const pinRegex = /^\d{6}$/;

const bankAccountSchema = z.object({
  id: z.string().optional(),
  bankName: nullableString,
  branch: nullableString,
  accountNumber: nullableString,
  ifsc: nullableString,
  upi: nullableString,
  isPrimary: z.boolean().optional(),
});

const farmerUpdateSchema = z.object({
  name: z.string().trim().min(2),
  gender: nullableString,
  fatherName: nullableString,
  phone: z.preprocess(emptyToNull, z.string().trim().regex(phoneRegex, "Phone must be exactly 10 digits").nullable().optional()),
  altPhone: z.preprocess(emptyToNull, z.string().trim().regex(phoneRegex, "Alt Phone must be exactly 10 digits").nullable().optional()),
  aadhaarNumber: z.preprocess(emptyToNull, z.string().trim().regex(aadhaarRegex, "Aadhaar must be exactly 12 digits").nullable().optional()),
  panNumber: z.preprocess(emptyToNull, z.string().trim().toUpperCase().regex(panRegex, "Invalid PAN format").nullable().optional()),
  village: nullableString,
  tehsil: nullableString,
  district: nullableString,
  state: nullableString,
  pinCode: z.preprocess(emptyToNull, z.string().trim().regex(pinRegex, "PIN code must be exactly 6 digits").nullable().optional()),
  address: nullableString,
  totalLandAcres: z.number().nonnegative().optional().nullable(),
  farmerCategory: nullableString,
  primaryCrop: nullableString,
  isLocalFarmer: z.boolean().optional(),
  creditLimit: z.number().optional().nullable(),
  interestRate: z.number().optional().nullable(),
  paymentDueDays: z.number().int().nonnegative().optional().nullable(),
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

  const { searchParams } = new URL(request.url);
  const lotLimit = Math.min(300, Math.max(20, parseInt(searchParams.get("lotLimit") || "120", 10)));
  const historyLimit = Math.min(500, Math.max(20, parseInt(searchParams.get("historyLimit") || "200", 10)));

  const { id: farmerId } = await params;

  const farmer = await prisma.farmer.findFirst({
    where: { id: farmerId, coldStorageId },
    include: {
      bankAccounts: {
        orderBy: { createdAt: "asc" },
      },
      amadLots: {
        orderBy: { createdAt: "desc" },
        take: lotLimit,
        include: {
          room: { select: { name: true } },
          rack: { select: { code: true } },
          dispatchItems: {
            where: { status: { not: "CANCELLED" } },
            select: {
              packetsDispatched: true,
            },
          },
        },
      },
      nikasiTransactions: {
        orderBy: { createdAt: "desc" },
        take: historyLimit,
        include: {
          lot: { select: { commodity: true } },
          vendor: { select: { name: true } },
        },
      },
        saudaEntries: {
          orderBy: { createdAt: "desc" },
          take: historyLimit,
          include: {
            vendor: { select: { name: true } },
            lot: { select: { commodity: true } },
          },
        },
      billingEntries: {
        orderBy: { createdAt: "desc" },
        take: historyLimit,
      },
        payments: {
          orderBy: { createdAt: "desc" },
          take: historyLimit,
        },
    },
  });

  if (!farmer) {
    return NextResponse.json({ error: "Farmer not found" }, { status: 404 });
  }

  const inventory = farmer.amadLots.map((lot) => {
    const dispatched = lot.dispatchItems.reduce(
      (sum, item) => sum + item.packetsDispatched,
      0
    );
    const packetsAvailable = lot.packets - dispatched;
    const daysStored = Math.max(
      0,
      Math.floor((Date.now() - new Date(lot.createdAt).getTime()) / (1000 * 60 * 60 * 24))
    );

    return {
      id: lot.id,
      lotNumber: lot.amadNumber,
      commodity: lot.commodity,
      variety: lot.kism || "-",
      room: lot.room?.name || "-",
      rack: lot.rack?.code || lot.manualRackCode || "-",
      quantity: `${packetsAvailable} pkts`,
      entryDate: formatDate(lot.createdAt),
      daysStored,
      packetsAvailable,
      status: lot.status,
    };
  });

  const loading = farmer.amadLots.map((lot) => ({
    id: lot.id,
    amadNumber: lot.amadNumber,
    date: formatDate(lot.createdAt),
    commodity: lot.commodity,
    variety: lot.kism || "-",
    packets: lot.packets,
    weight: Number(lot.weightQtl || 0),
    room: lot.room?.name || "-",
    rack: lot.rack?.code || lot.manualRackCode || "-",
    status: lot.status,
  }));

  const dispatch = farmer.nikasiTransactions.map((item) => ({
    id: item.id,
    nikasiNumber: item.nikasiNumber,
    date: formatDate(item.createdAt),
    commodity: item.lot?.commodity || "-",
    packets: item.packetsDispatched,
    weight: Number(item.weightQtl || 0),
    buyer: item.vendor?.name || item.dispatchTo,
    destination: item.dispatchTo,
    vehicle: item.vehicleNumber || "-",
    status: item.status,
  }));

  const bills = farmer.billingEntries.map((entry) => ({
    id: entry.id,
    invoiceNumber: entry.invoiceNumber || entry.id.slice(0, 8).toUpperCase(),
    date: formatDate(entry.createdAt),
    type: entry.chargeType,
    period: entry.periodLabel || formatDate(entry.createdAt),
    amount: Number(entry.amount || 0),
    paid: Number(entry.paidAmount || 0),
    status: entry.status.toLowerCase(),
    balance: Number(entry.amount || 0) - Number(entry.paidAmount || 0),
  }));

  const payments = farmer.payments.map((entry) => ({
    id: entry.id,
    date: formatDate(entry.createdAt),
    direction: entry.direction,
    amount: Number(entry.amount || 0),
    mode: entry.paymentMode || "Ledger",
    note: entry.note || "-",
    reference: entry.reference || "-",
  }));

  const saleTransactions = farmer.saudaEntries.map((entry) => ({
    id: entry.id,
    date: formatDate(entry.createdAt),
    saudaNumber: entry.saudaNumber,
    vendor: entry.vendor?.name || "-",
    commodity: entry.commodity || entry.lot?.commodity || "-",
    packets: entry.packets,
    dispatchedPackets: Number(entry.dispatchedPackets || 0),
    grossAmount: Number(entry.grossAmount || 0),
    dueAmount: Number(entry.dueAmount || 0),
    status: entry.status || "OPEN",
  }));

  const totalStock = inventory.reduce((sum, item) => sum + item.packetsAvailable, 0);
  const pendingRent = bills
    .filter((entry) => entry.status === "pending" || entry.status === "partial")
    .reduce((sum, entry) => sum + entry.balance, 0);
  const saleCredits = payments
    .filter((entry) => entry.direction === "OUTBOUND")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const signedOpeningBalance =
    farmer.balanceType === "CREDIT"
      ? -Number(farmer.openingBalance || 0)
      : Number(farmer.openingBalance || 0);
  const accountBalance = signedOpeningBalance + pendingRent - saleCredits;
  const roomNames = [...new Set(farmer.amadLots.map((lot) => lot.room?.name).filter(Boolean))];

  const isAdmin = session.user.role === "ADMIN";
  const decAadhaar = decrypt(farmer.aadhaarNumber);
  const decPan = decrypt(farmer.panNumber);

  // Decrypt bank accounts
  const decryptedBankAccounts = farmer.bankAccounts.map((ba) => ({
    ...ba,
    accountNumber: decrypt(ba.accountNumber),
    ifsc: decrypt(ba.ifsc),
    upi: decrypt(ba.upi),
  }));

  // Log PII access: Aadhaar/PAN access (revealed or masked)
  try {
    await logPiiAccess({ session, subjectId: farmer.id, field: "aadhaar", revealed: isAdmin });
    await logPiiAccess({ session, subjectId: farmer.id, field: "pan", revealed: isAdmin });
    // Bank account numbers access
    if (Array.isArray(decryptedBankAccounts) && decryptedBankAccounts.length > 0) {
      await Promise.all(
        decryptedBankAccounts.map((ba) =>
          logPiiAccess({ session, subjectId: farmer.id, field: "bank_account", revealed: isAdmin })
        )
      );
    }
  } catch (e) {
    // non-fatal
  }

  return NextResponse.json({
    farmer: {
      id: farmer.id,
      accountNumber: farmer.accountNumber,
      name: farmer.name,
      gender: farmer.gender || "-",
      fatherName: farmer.fatherName,
      phone: farmer.phone,
      altPhone: farmer.altPhone,
      aadhaar: isAdmin ? decAadhaar : maskAadhaar(decAadhaar),
      pan: isAdmin ? decPan : maskPan(decPan),
      joinDate: formatDate(farmer.joinDate || farmer.createdAt),
      village: farmer.village,
      tehsil: farmer.tehsil,
      district: farmer.district,
      state: farmer.state,
      pinCode: farmer.pinCode,
      fullAddress: farmer.address,
      totalLand: farmer.totalLandAcres ? `${farmer.totalLandAcres} Acres` : "-",
      primaryCrop: farmer.primaryCrop || "-",
      farmerCategory: farmer.farmerCategory || "-",
      isLocalFarmer: farmer.isLocalFarmer,
      interestRate: Number(farmer.interestRate || 0),
      creditLimit: Number(farmer.creditLimit || 0),
      openingBalance: Number(farmer.openingBalance || 0),
      balanceType: farmer.balanceType || null,
      paymentDueDays: farmer.paymentDueDays,
      notes: farmer.notes,
      status: farmer.active ? "active" : "inactive",
      totalStock,
      rooms: roomNames.length > 0 ? roomNames.join(", ") : "-",
      pendingRent,
      saleCredits,
      accountBalance,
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
    inventory,
    loading,
    dispatch,
    sales: saleTransactions,
    billing: bills,
    payments,
  });
}

export async function PUT(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  const { id: farmerId } = await params;

  try {
    const body = await request.json();
    const data = farmerUpdateSchema.parse(body);

    const farmer = await prisma.farmer.findFirst({ where: { id: farmerId, coldStorageId } });
    if (!farmer) {
      return NextResponse.json({ error: "Farmer not found" }, { status: 404 });
    }

    // Check phone uniqueness if changed
    if (data.phone && data.phone !== farmer.phone) {
      const [existingFarmer, existingVendor] = await Promise.all([
        prisma.farmer.findFirst({ where: { coldStorageId, phone: data.phone, id: { not: farmerId } }, select: { id: true } }),
        prisma.vendor.findFirst({ where: { coldStorageId, phone: data.phone }, select: { id: true } }),
      ]);
      if (existingFarmer || existingVendor) {
        return NextResponse.json(
          { error: "This mobile number is already registered to another party in this cold storage." },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.farmer.update({
        where: { id: farmerId },
        data: {
          name: data.name,
          gender: data.gender || null,
          fatherName: data.fatherName || null,
          phone: data.phone || null,
          altPhone: data.altPhone || null,
          aadhaarNumber: encrypt(data.aadhaarNumber) || null,
          panNumber: encrypt(data.panNumber) || null,
          village: data.village || null,
          tehsil: data.tehsil || null,
          district: data.district || null,
          state: data.state || null,
          pinCode: data.pinCode || null,
          address: data.address || null,
          totalLandAcres: data.totalLandAcres ?? null,
          farmerCategory: data.farmerCategory || null,
          primaryCrop: data.primaryCrop || null,
          isLocalFarmer: data.isLocalFarmer ?? farmer.isLocalFarmer,
          creditLimit: data.creditLimit ?? farmer.creditLimit,
          interestRate: data.interestRate ?? farmer.interestRate,
          paymentDueDays: data.paymentDueDays ?? farmer.paymentDueDays,
          notes: data.notes || null,
        },
      });

      // Replace bank accounts
      if (data.banks.length > 0) {
        await tx.farmerBankAccount.deleteMany({ where: { farmerId } });
        await tx.farmerBankAccount.createMany({
          data: data.banks
            .filter((bank) => Object.values(bank).some((v) => v && v !== false))
            .map((bank, index) => ({
              farmerId,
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
