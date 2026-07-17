import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { generateVendorCode, isUniqueViolation } from "@/lib/identifiers";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";
import { encrypt } from "@/lib/encryption";
// import { broadcastAppNotification } from "@/lib/appNotifications";
import { calculateVendorPendingPayment } from "@/lib/financeSettlement";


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
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const pinRegex = /^\d{6}$/;
const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const vendorSchema = z.object({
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

  const [vendors, total] = await Promise.all([
    prisma.vendor.findMany({
      where: { coldStorageId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        nikasiTransactions: {
          select: {
            weightQtl: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: "desc",
          },
        },
        _count: {
          select: {
            nikasiTransactions: true,
            billingEntries: true,
            payments: true,
          },
        },
      },
    }),
    prisma.vendor.count({ where: { coldStorageId } }),
  ]);

  // Calculate pending payment for each vendor from ledger account balance
  const shaped = await Promise.all(
    vendors.map(async (vendor) => {
      const pendingPayment = await calculateVendorPendingPayment(prisma, {
        vendorId: vendor.id,
        coldStorageId,
      });

      return {
        id: vendor.id,
        vendorCode: vendor.vendorCode,
        name: vendor.name,
        gender: vendor.gender,
        phone: vendor.phone,
        address: vendor.address,
        vendorType: vendor.vendorType,
        vendorSubtype: vendor.vendorSubtype,
        contractorService: vendor.contractorService,
        serviceChargePerPacket: vendor.serviceChargePerPacket || 0,
        active: vendor.active,
        status: vendor.active ? "active" : "inactive",
        totalPurchases: vendor.nikasiTransactions.reduce(
          (sum, transaction) => sum + transaction.weightQtl,
          0
        ),
        pendingPayment,
        lastTransaction: vendor.nikasiTransactions[0]?.createdAt || null,
        counts: vendor._count,
        createdAt: vendor.createdAt,
        updatedAt: vendor.updatedAt,
      };
    })
  );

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
    const data = vendorSchema.parse(body);

    // Ensure phone is unique within this cold storage (across farmers and vendors)
    if (data.phone) {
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
    }

    // Retry on unique constraint violation (concurrent ID generation race)
    let vendor;
    for (let attempt = 0; attempt < 3; attempt++) {
      const vendorCode = await generateVendorCode(coldStorageId);
      try {
        vendor = await prisma.vendor.create({
      data: {
        coldStorageId,
        vendorCode,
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
        serviceChargePerPacket: data.serviceChargePerPacket ?? 0,
        primaryCommodity: data.primaryCommodity || null,
        creditLimit: data.creditLimit ?? 0,
         paymentTerms: data.paymentTerms || null,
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

    // broadcastAppNotification({
    //   coldStorageId,
    //   title: "New Vendor Registered",
    //   message: `${vendor.name} (${vendor.vendorCode}) has been registered.`,
    //   icon: "vendor",
    //   actionUrl: `/party?tab=vendors`,
    // }).catch(() => {});

    return NextResponse.json(vendor, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
