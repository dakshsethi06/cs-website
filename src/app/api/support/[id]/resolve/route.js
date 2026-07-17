import { NextResponse } from "next/server";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import prisma from "@/lib/prisma";
import { sendTransactionalEmail, sendTransactionalSms } from "@/lib/notifications";

/**
 * PATCH /api/support/[id]/resolve — Mark a support request as resolved (COMPANY_ADMIN only)
 */
export async function PATCH(request, { params }) {
  try {
    const { session, denied } = await withAuth(request, ["COMPANY_ADMIN"]);
    if (denied) return denied;

    const { id } = await params;

    const existing = await prisma.supportRequest.findUnique({
      where: { id },
      include: { user: { select: { name: true, email: true, phone: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: "Support request not found." }, { status: 404 });
    }

    if (existing.status === "RESOLVED") {
      return NextResponse.json({ error: "Support request is already resolved." }, { status: 400 });
    }

    const updated = await prisma.supportRequest.update({
      where: { id },
      data: {
        status: "RESOLVED",
        resolvedAt: new Date(),
      },
      include: { user: { select: { name: true, email: true, phone: true } } },
    });

    // Send resolution notifications
    const userName = updated.user.name || "User";
    const notifMessage = `Hi ${userName}, your support request (ID: ${id.slice(-8).toUpperCase()}) has been resolved. If the issue persists, please raise a new request. Thank you for using Annsetu.`;

    if (updated.user.email) {
      sendTransactionalEmail({
        coldStorageId: updated.coldStorageId || null,
        eventType: "SUPPORT_REQUEST_RESOLVED",
        recipientEmail: updated.user.email,
        recipientName: userName,
        subject: "Support Request Resolved — Annsetu",
        text: notifMessage,
        relatedModel: "SupportRequest",
        relatedId: id,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    if (updated.user.phone) {
      sendTransactionalSms({
        coldStorageId: updated.coldStorageId || null,
        eventType: "SUPPORT_REQUEST_RESOLVED",
        recipientPhone: updated.user.phone,
        recipientName: userName,
        message: notifMessage,
        relatedModel: "SupportRequest",
        relatedId: id,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    return NextResponse.json({ success: true, supportRequest: updated }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
