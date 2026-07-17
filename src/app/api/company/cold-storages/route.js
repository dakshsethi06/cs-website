import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import { sendTransactionalEmail, sendTransactionalSms } from "@/lib/notifications";
import { consumeVerifiedOtp } from "@/lib/verification";
import { generateStorageCode } from "@/lib/identifiers";

const onboardingSchema = z.object({
  legalName: z.string().trim().min(2),
  displayName: z.string().trim().min(2),
  contactPerson: z.string().trim().min(2),
  phone: z.string().trim().min(10).max(15),
  email: z.union([z.string().trim().email(), z.literal("")]).default(""),
  city: z.string().trim().min(2),
  district: z.string().trim().optional().default(""),
  state: z.string().trim().min(2),
  address: z.string().trim().min(5),
  capacityQtl: z.number().positive(),
  roomCount: z.number().int().positive(),
  licenseNumber: z.string().trim().optional().default(""),
  gstNumber: z.string().trim().optional().default(""),
  reviewNotes: z.string().trim().optional().default(""),
  verificationToken: z.string().trim().optional().default(""),
  consentGiven: z.boolean().optional(),
  consentPurpose: z.string().trim().optional().default(""),
  consentVersion: z.string().trim().optional().default(""),
});

function toItem(item) {
  return {
    id: item.id,
    storageCode: item.storageCode,
    legalName: item.legalName,
    displayName: item.displayName,
    contactPerson: item.contactPerson,
    phone: item.phone,
    email: item.email,
    city: item.city,
    district: item.district || "-",
    state: item.state,
    address: item.address,
    capacityQtl: Number(item.capacityQtl),
    roomCount: item.roomCount,
    licenseNumber: item.licenseNumber || "-",
    gstNumber: item.gstNumber || "-",
    status: item.status,
    reviewNotes: item.reviewNotes || "",
    requestedAt: item.requestedAt,
    reviewedAt: item.reviewedAt,
    approvedAt: item.approvedAt,
    reviewer: item.reviewer
      ? {
        id: item.reviewer.id,
        name: item.reviewer.name,
        email: item.reviewer.email,
      }
      : null,
  };
}

export async function GET(request) {
  const { session, denied } = await withAuth(request, ["COMPANY_ADMIN"]);
  if (denied) return denied;

  const storages = await prisma.coldStorageOnboarding.findMany({
    orderBy: [{ status: "asc" }, { requestedAt: "desc" }],
    include: {
      reviewer: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  return NextResponse.json({
    summary: {
      total: storages.length,
      pending: storages.filter((item) => item.status === "PENDING").length,
      approved: storages.filter((item) => item.status === "APPROVED").length,
      rejected: storages.filter((item) => item.status === "REJECTED").length,
    },
    storages: storages.map(toItem),
  });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const data = onboardingSchema.parse(body);
    const normalizedPhone = data.phone.replace(/\D/g, "");

    const existingPending = await prisma.coldStorageOnboarding.findFirst({
      where: {
        status: "PENDING",
        OR: [
          { phone: normalizedPhone },
          ...(data.email ? [{ email: data.email }] : []),
        ],
      },
      select: { id: true },
    });

    if (existingPending) {
      return NextResponse.json(
        { error: "A registration request with this phone or email is already pending review." },
        { status: 409 }
      );
    }

    if (!data.verificationToken) {
      return NextResponse.json(
        { error: "Registration OTP verification is required before submitting the request." },
        { status: 400 }
      );
    }

    const verification = await consumeVerifiedOtp({
      phone: normalizedPhone,
      purpose: "REGISTRATION",
      verificationToken: data.verificationToken,
    });

    if (!verification.success) {
      return NextResponse.json({ error: verification.error }, { status: 400 });
    }

    const storageCode = await generateStorageCode();

    const created = await prisma.coldStorageOnboarding.create({
      data: {
        storageCode,
        legalName: data.legalName,
        displayName: data.displayName,
        contactPerson: data.contactPerson,
        phone: normalizedPhone,
        email: data.email,
        city: data.city,
        district: data.district || null,
        state: data.state,
        address: data.address,
        capacityQtl: data.capacityQtl,
        roomCount: data.roomCount,
        licenseNumber: data.licenseNumber || null,
        gstNumber: data.gstNumber || null,
        reviewNotes: data.reviewNotes || null,
        consentGiven: data.consentGiven ?? false,
        consentDate: data.consentGiven ? new Date() : null,
        consentPurpose: data.consentPurpose || null,
        consentVersion: data.consentVersion || null,
      },
      include: {
        reviewer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    await sendTransactionalSms({
      eventType: "REGISTRATION_SUBMITTED",
      recipientPhone: normalizedPhone,
      recipientName: data.contactPerson,
      message: `Annsetu registration received for ${created.displayName} (${created.storageCode}). We will review and contact you soon.`,
      relatedModel: "ColdStorageOnboarding",
      relatedId: created.id,
      metadata: {
        storageCode: created.storageCode,
        displayName: created.displayName,
      },
    });

    if (data.email) {
      const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      await sendTransactionalEmail({
        eventType: "REGISTRATION_SUBMITTED_EMAIL",
        recipientEmail: data.email,
        recipientName: data.contactPerson,
        subject: `Annsetu registration received for ${created.displayName}`,
        text: `Your registration request for ${created.displayName} (${created.storageCode}) has been received. Annsetu company admin will review it and contact you soon.`,
        html: `<p>Your registration request for <strong>${escapeHtml(created.displayName)}</strong> (${escapeHtml(created.storageCode)}) has been received.</p><p>Annsetu company admin will review it and contact you soon.</p>`,
        relatedModel: "ColdStorageOnboarding",
        relatedId: created.id,
        metadata: {
          storageCode: created.storageCode,
          displayName: created.displayName,
        },
      });
    }

    return NextResponse.json(toItem(created), { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
