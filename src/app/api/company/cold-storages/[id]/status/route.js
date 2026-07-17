import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { ValidationError, handleApiError } from "@/lib/apiError";
import { normalizeEmailAddress } from "@/lib/mail";
import { normalizePhoneNumber } from "@/lib/sms";
import { ledgerAccountDefinitions } from "@/lib/ledgerAccounts";
import { sendTransactionalEmail, sendTransactionalSms } from "@/lib/notifications";


const statusSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNotes: z.string().trim().optional().default(""),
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

function buildProvisionedAdminEmail(item) {
  const normalizedEmail = normalizeEmailAddress(item.email);
  if (normalizedEmail) {
    return normalizedEmail;
  }

  const fallbackSlug = String(item.storageCode || item.id || "cold-storage")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${fallbackSlug || "cold-storage"}@annsetu.local`;
}

/** Generate a human-readable temporary password (8 chars: uppercase + lowercase + digits) */
function generateTempPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(8);
  let password = "";
  for (let i = 0; i < 8; i++) {
    password += chars[bytes[i] % chars.length];
  }
  return password;
}

async function provisionApprovedColdStorage(tx, item) {
  const existingUser = await tx.user.findFirst({
    where: { coldStorageId: item.id },
    select: { id: true },
  });

  if (existingUser) {
    return { alreadyProvisioned: true };
  }

  const normalizedPhone = normalizePhoneNumber(item.phone);
  const adminEmail = buildProvisionedAdminEmail(item);

  const conflictingUser = await tx.user.findFirst({
    where: {
      OR: [
        { email: adminEmail },
        ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
      ],
    },
    select: {
      id: true,
      coldStorageId: true,
    },
  });

  if (conflictingUser) {
    throw ValidationError(
      "Cannot create the cold storage admin account because this email or mobile number is already linked to another user."
    );
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);

  await tx.user.create({
    data: {
      name: item.contactPerson || item.displayName,
      email: adminEmail,
      phone: normalizedPhone || null,
      passwordHash,
      role: "ADMIN",
      active: true,
      coldStorageId: item.id,
    },
  });

  // Provision system ledger accounts required for all financial operations
  for (const account of ledgerAccountDefinitions) {
    await tx.ledgerAccount.upsert({
      where: { coldStorageId_accountCode: { coldStorageId: item.id, accountCode: account.accountCode } },
      create: { ...account, coldStorageId: item.id },
      update: {},
    });
  }

  return { alreadyProvisioned: false, adminEmail, tempPassword };
}

export async function PUT(request, { params }) {
  const { session, denied } = await withAuth(request, ["COMPANY_ADMIN"]);
  if (denied) return denied;

  try {
    const { id } = await params;
    const body = await request.json();
    const data = statusSchema.parse(body);

    const existing = await prisma.coldStorageOnboarding.findUnique({
      where: { id },
      select: {
        id: true,
        storageCode: true,
        displayName: true,
        contactPerson: true,
        phone: true,
        email: true,
        status: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Registration request not found." }, { status: 404 });
    }

    if (existing.status !== "PENDING") {
      return NextResponse.json({ error: "This registration request has already been reviewed." }, { status: 409 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const reviewed = await tx.coldStorageOnboarding.update({
        where: { id },
        data: {
          status: data.status,
          reviewNotes: data.reviewNotes || null,
          reviewedAt: new Date(),
          approvedAt: data.status === "APPROVED" ? new Date() : null,
          reviewerId: session.user.id,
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

      let provisionResult = null;
      if (data.status === "APPROVED") {
        provisionResult = await provisionApprovedColdStorage(tx, reviewed);
      }

      return { reviewed, provisionResult };
    });

    const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    // --- Send Approval Notifications ---
    if (data.status === "APPROVED" && updated.provisionResult && !updated.provisionResult.alreadyProvisioned) {
      const { adminEmail, tempPassword } = updated.provisionResult;
      const displayName = updated.reviewed.displayName;
      const storageCode = updated.reviewed.storageCode;
      const contactPerson = updated.reviewed.contactPerson;
      const phone = updated.reviewed.phone;

      // Send approval SMS with login credentials
      await sendTransactionalSms({
        eventType: "REGISTRATION_APPROVED",
        recipientPhone: phone,
        recipientName: contactPerson,
        message: `Congratulations! Your Annsetu registration for ${displayName} (${storageCode}) has been approved. Login: ${adminEmail} | Temp Password: ${tempPassword} — Please change your password after first login.`,
        relatedModel: "ColdStorageOnboarding",
        relatedId: updated.reviewed.id,
        metadata: { storageCode, displayName },
      });

      // Send approval email with professional HTML template
      if (adminEmail && !adminEmail.endsWith("@annsetu.local")) {
        await sendTransactionalEmail({
          eventType: "REGISTRATION_APPROVED_EMAIL",
          recipientEmail: adminEmail,
          recipientName: contactPerson,
          subject: `✅ Annsetu Registration Approved — ${displayName}`,
          text: [
            `Dear ${contactPerson},`,
            ``,
            `Congratulations! Your registration request for ${displayName} (${storageCode}) has been approved by the Annsetu admin team.`,
            ``,
            `Your account has been created. Here are your login credentials:`,
            ``,
            `  Login Email : ${adminEmail}`,
            `  Temp Password : ${tempPassword}`,
            ``,
            `⚠️  Please change your password immediately after your first login for security purposes.`,
            ``,
            `If you have any questions, feel free to contact us.`,
            ``,
            `Regards,`,
            `Annsetu Team`,
          ].join("\n"),
          html: `
<div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
  <div style="background: linear-gradient(135deg, #2e7d32, #43a047); padding: 28px 32px; text-align: center;">
    <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 600;">🎉 Registration Approved!</h1>
  </div>
  <div style="padding: 28px 32px; color: #333333; line-height: 1.7;">
    <p style="margin: 0 0 16px;">Dear <strong>${escapeHtml(contactPerson)}</strong>,</p>
    <p style="margin: 0 0 16px;">Congratulations! Your registration request for <strong>${escapeHtml(displayName)}</strong> (Code: <code style="background: #f5f5f5; padding: 2px 6px; border-radius: 4px; font-size: 13px;">${escapeHtml(storageCode)}</code>) has been <span style="color: #2e7d32; font-weight: 600;">approved</span> by the Annsetu admin team.</p>
    <p style="margin: 0 0 16px;">Your admin account has been created. Use the credentials below to log in:</p>
    <div style="background: #f8faf8; border: 1px solid #c8e6c9; border-radius: 8px; padding: 20px 24px; margin: 20px 0;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 8px 0; color: #666; font-size: 14px; width: 130px;">📧 Login Email</td>
          <td style="padding: 8px 0; font-weight: 600; font-size: 15px;">${escapeHtml(adminEmail)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #666; font-size: 14px;">🔑 Temp Password</td>
          <td style="padding: 8px 0; font-weight: 600; font-size: 15px; font-family: 'Courier New', monospace; letter-spacing: 1px; color: #d32f2f;">${escapeHtml(tempPassword)}</td>
        </tr>
      </table>
    </div>
    <div style="background: #fff3e0; border-left: 4px solid #ff9800; padding: 12px 16px; border-radius: 0 6px 6px 0; margin: 20px 0;">
      <p style="margin: 0; font-size: 14px; color: #e65100;">⚠️ <strong>Important:</strong> Please change your password immediately after your first login for security purposes.</p>
    </div>
    <p style="margin: 16px 0 0; font-size: 14px; color: #666;">If you have any questions, feel free to contact us.</p>
  </div>
  <div style="background: #fafafa; padding: 16px 32px; border-top: 1px solid #e0e0e0; text-align: center;">
    <p style="margin: 0; font-size: 12px; color: #999;">This is an automated message from Annsetu. Please do not reply to this email.</p>
  </div>
</div>`,
          relatedModel: "ColdStorageOnboarding",
          relatedId: updated.reviewed.id,
          metadata: { storageCode, displayName },
        });
      }
    }

    // --- Send Rejection Notifications ---
    if (data.status === "REJECTED") {
      const displayName = updated.reviewed.displayName;
      const storageCode = updated.reviewed.storageCode;
      const contactPerson = updated.reviewed.contactPerson;
      const phone = updated.reviewed.phone;
      const email = updated.reviewed.email;
      const reviewNotes = data.reviewNotes || "No additional details provided.";

      await sendTransactionalSms({
        eventType: "REGISTRATION_REJECTED",
        recipientPhone: phone,
        recipientName: contactPerson,
        message: `Annsetu registration for ${displayName} (${storageCode}) was not approved. Reason: ${reviewNotes}. Please contact us for more details.`,
        relatedModel: "ColdStorageOnboarding",
        relatedId: updated.reviewed.id,
        metadata: { storageCode, displayName },
      });

      const normalizedEmail = normalizeEmailAddress(email);
      if (normalizedEmail && !normalizedEmail.endsWith("@annsetu.local")) {
        await sendTransactionalEmail({
          eventType: "REGISTRATION_REJECTED_EMAIL",
          recipientEmail: normalizedEmail,
          recipientName: contactPerson,
          subject: `Annsetu Registration Update — ${displayName}`,
          text: [
            `Dear ${contactPerson},`,
            ``,
            `We regret to inform you that your registration request for ${displayName} (${storageCode}) was not approved at this time.`,
            ``,
            `Reason: ${reviewNotes}`,
            ``,
            `If you believe this was in error or need further assistance, please contact us.`,
            ``,
            `Regards,`,
            `Annsetu Team`,
          ].join("\n"),
          html: `
<div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
  <div style="background: linear-gradient(135deg, #c62828, #e53935); padding: 28px 32px; text-align: center;">
    <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 600;">Registration Update</h1>
  </div>
  <div style="padding: 28px 32px; color: #333333; line-height: 1.7;">
    <p style="margin: 0 0 16px;">Dear <strong>${escapeHtml(contactPerson)}</strong>,</p>
    <p style="margin: 0 0 16px;">We regret to inform you that your registration request for <strong>${escapeHtml(displayName)}</strong> (Code: <code style="background: #f5f5f5; padding: 2px 6px; border-radius: 4px; font-size: 13px;">${escapeHtml(storageCode)}</code>) was <span style="color: #c62828; font-weight: 600;">not approved</span> at this time.</p>
    <div style="background: #fce4ec; border: 1px solid #ef9a9a; border-radius: 8px; padding: 16px 20px; margin: 20px 0;">
      <p style="margin: 0 0 4px; font-size: 13px; color: #666; text-transform: uppercase; letter-spacing: 0.5px;">Reason</p>
      <p style="margin: 0; font-size: 15px; color: #333;">${escapeHtml(reviewNotes)}</p>
    </div>
    <p style="margin: 16px 0 0; font-size: 14px; color: #666;">If you believe this was in error or need further assistance, please contact us.</p>
  </div>
  <div style="background: #fafafa; padding: 16px 32px; border-top: 1px solid #e0e0e0; text-align: center;">
    <p style="margin: 0; font-size: 12px; color: #999;">This is an automated message from Annsetu. Please do not reply to this email.</p>
  </div>
</div>`,
          relatedModel: "ColdStorageOnboarding",
          relatedId: updated.reviewed.id,
          metadata: { storageCode, displayName },
        });
      }
    }

    return NextResponse.json(toItem(updated.reviewed));
  } catch (error) {
    return handleApiError(error);
  }
}
