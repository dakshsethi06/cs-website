import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { generateAccountNumber, isUniqueViolation } from "@/lib/identifiers";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import { sendTransactionalSms } from "@/lib/notifications";
// import { broadcastAppNotification } from "@/lib/appNotifications";
import { consumeVerifiedOtp } from "@/lib/verification";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";
import { encrypt } from "@/lib/encryption";

const nullableString = z.string().trim().nullable().optional();
const emptyToNull = (val) => (val === "" || val === undefined ? null : val);

const bankAccountSchema = z.object({
  bankName: nullableString,
  branch: nullableString,
  accountNumber: nullableString,
  ifsc: nullableString,
  upi: nullableString,
  isPrimary: z.boolean().optional(),
});

const phoneRegex = /^\d{10}$/;
const aadhaarRegex = /^\d{12}$/;
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const pinRegex = /^\d{6}$/;

const farmerSchema = z.object({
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
  estimatedQuantityMt: z.number().nonnegative().optional().nullable(),
  isLocalFarmer: z.boolean().optional(),
  openingBalance: z.number().optional().nullable(),
  balanceType: z.enum(["DEBIT", "CREDIT"]).optional().nullable(),
  creditLimit: z.number().optional().nullable(),
  interestRate: z.number().optional().nullable(),
  paymentDueDays: z.number().int().nonnegative().optional().nullable(),
  autoSmsReminder: z.boolean().optional(),
  notes: nullableString,
  banks: z.array(bankAccountSchema).optional().default([]),
  verificationToken: z.string().trim().optional().default(""),
  consentGiven: z.boolean().optional(),
  consentPurpose: nullableString,
  consentVersion: nullableString,
});

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get("limit") || "200", 10)));
  const skip = (page - 1) * limit;

  const [farmers, total] = await Promise.all([
    prisma.farmer.findMany({
      where: { coldStorageId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        amadLots: {
          where: {
            status: { not: "CANCELLED" },
          },
          select: {
            packets: true,
            room: {
              select: {
                name: true,
              },
            },
          },
        },
        billingEntries: {
          where: {
            status: {
              in: ["PENDING", "PARTIAL"],
            },
          },
          select: {
            amount: true,
          },
        },
        _count: {
          select: {
            amadLots: true,
            nikasiTransactions: true,
            billingEntries: true,
          },
        },
      },
    }),
    prisma.farmer.count({ where: { coldStorageId } }),
  ]);

  const shaped = farmers.map((farmer) => {
    const totalStock = farmer.amadLots.reduce((sum, lot) => sum + lot.packets, 0);
    const roomNames = [...new Set(farmer.amadLots.map((lot) => lot.room?.name).filter(Boolean))];
    const pendingRent = farmer.billingEntries.reduce((sum, entry) => sum + entry.amount, 0);

    return {
      id: farmer.id,
      accountNumber: farmer.accountNumber,
      name: farmer.name,
      gender: farmer.gender,
      phone: farmer.phone,
      village: farmer.village,
      address: farmer.address,
      active: farmer.active,
      status: farmer.active ? "active" : "inactive",
      totalStock,
      rooms: roomNames.length > 0 ? roomNames.join(", ") : "-",
      pendingRent,
      counts: farmer._count,
      createdAt: farmer.createdAt,
      updatedAt: farmer.updatedAt,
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
    const data = farmerSchema.parse(body);

    if (!data.phone) {
      return NextResponse.json(
        { error: "Farmer mobile number is required for OTP verification." },
        { status: 400 }
      );
    }

    if (!data.verificationToken) {
      return NextResponse.json(
        { error: "Farmer mobile OTP verification is required before saving." },
        { status: 400 }
      );
    }

    const verification = await consumeVerifiedOtp({
      phone: data.phone,
      purpose: "FARMER_MOBILE_VERIFICATION",
      verificationToken: data.verificationToken,
    });

    if (!verification.success) {
      return NextResponse.json({ error: verification.error }, { status: 400 });
    }

    // Ensure phone is unique within this cold storage (across farmers and vendors)
    const [existingFarmer, existingVendor] = await Promise.all([
      prisma.farmer.findFirst({ where: { coldStorageId, phone: data.phone }, select: { id: true } }),
      prisma.vendor.findFirst({ where: { coldStorageId, phone: data.phone }, select: { id: true } }),
    ]);
    if (existingFarmer) {
      return NextResponse.json(
        { error: "This mobile number is already registered to an existing party in this cold storage." },
        { status: 409 }
      );
    }
    if (existingVendor) {
      return NextResponse.json(
        { error: "This mobile number is already registered to an existing party in this cold storage." },
        { status: 409 }
      );
    }

    // Retry on unique constraint violation (concurrent ID generation race)
    let farmer;
    for (let attempt = 0; attempt < 3; attempt++) {
      const accountNumber = await generateAccountNumber(coldStorageId);
      try {
        farmer = await prisma.farmer.create({
          data: {
            coldStorageId,
            accountNumber,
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
            estimatedQuantityMt: data.estimatedQuantityMt ?? null,
            isLocalFarmer: data.isLocalFarmer ?? true,
            openingBalance: data.openingBalance ?? 0,
            balanceType: data.balanceType || null,
            creditLimit: data.creditLimit ?? 0,
            interestRate: data.interestRate ?? 0,
            paymentDueDays: data.paymentDueDays ?? null,
            autoSmsReminder: data.autoSmsReminder ?? false,
            notes: data.notes || null,
            consentGiven: data.consentGiven ?? false,
            consentDate: data.consentGiven ? new Date() : null,
            consentPurpose: data.consentPurpose || null,
            consentVersion: data.consentVersion || null,
            bankAccounts: {
              create: data.banks
                .filter((bank) => Object.values(bank).some((value) => value && value !== false))
                .map((bank, index) => ({
                  bankName: bank.bankName || null,
                  branch: bank.branch || null,
                  accountNumber: encrypt(bank.accountNumber) || null,
                  ifsc: encrypt(bank.ifsc) || null,
                  upi: encrypt(bank.upi) || null,
                  isPrimary: bank.isPrimary ?? index === 0,
                })),
            },
          },
          include: {
            bankAccounts: true,
          },
        });
        break; // success — exit retry loop
      } catch (err) {
        if (isUniqueViolation(err) && attempt < 2) continue;
        throw err;
      }
    }

    if (farmer.phone) {
      sendTransactionalSms({
        coldStorageId,
        eventType: "FARMER_ADDED",
        recipientPhone: farmer.phone,
        recipientName: farmer.name,
        message: `Annsetu: Farmer account created for ${farmer.name}. Your account number is ${farmer.accountNumber}.`,
        relatedModel: "Farmer",
        relatedId: farmer.id,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    // broadcastAppNotification({
    //   coldStorageId,
    //   title: "New Farmer Registered",
    //   message: `${farmer.name} (${farmer.accountNumber}) has been registered.`,
    //   icon: "farmer",
    //   actionUrl: `/party?tab=farmers`,
    // }).catch(() => {});

    return NextResponse.json(farmer, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
