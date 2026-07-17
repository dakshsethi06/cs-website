import { NextResponse } from "next/server";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import prisma from "@/lib/prisma";
import { sendTransactionalEmail, sendTransactionalSms } from "@/lib/notifications";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "support");

async function ensureUploadDir() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

async function saveFile(file, prefix) {
  await ensureUploadDir();
  const ext = path.extname(file.name) || ".bin";
  const uniqueName = `${prefix}-${crypto.randomUUID()}${ext}`;
  const filePath = path.join(UPLOAD_DIR, uniqueName);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(filePath, buffer);
  return `/uploads/support/${uniqueName}`;
}

/**
 * POST /api/support — Submit a new support request (any authenticated user)
 */
export async function POST(request) {
  try {
    const { session, coldStorageId, denied } = await withAuth(request);
    if (denied) return denied;

    const formData = await request.formData();
    const description = formData.get("description");
    const subject = formData.get("subject") || "General Query";

    if (!description || String(description).trim().length === 0) {
      return NextResponse.json({ error: "Description is required." }, { status: 400 });
    }

    // Save image files
    const imageUrls = [];
    const imageFiles = formData.getAll("images");
    for (const file of imageFiles) {
      if (file && typeof file !== "string" && file.size > 0) {
        const url = await saveFile(file, "img");
        imageUrls.push(url);
      }
    }

    // Save voice memo
    let voiceMemoUrl = null;
    const voiceFile = formData.get("voiceMemo");
    if (voiceFile && typeof voiceFile !== "string" && voiceFile.size > 0) {
      voiceMemoUrl = await saveFile(voiceFile, "voice");
    }

    const supportRequest = await prisma.supportRequest.create({
      data: {
        subject: String(subject).trim(),
        description: String(description).trim(),
        imageUrls,
        voiceMemoUrl,
        userId: session.user.id,
        coldStorageId: coldStorageId || null,
      },
      include: { user: { select: { name: true, email: true, phone: true } } },
    });

    // Send notifications (fire-and-forget, don't block the response)
    const userName = supportRequest.user.name || "User";
    const notifMessage = `Hi ${userName}, your support request (${supportRequest.subject || "General Query"}) has been raised successfully. Our team will review it shortly. Request ID: ${supportRequest.id.slice(-8).toUpperCase()}`;

    if (supportRequest.user.email) {
      sendTransactionalEmail({
        coldStorageId: coldStorageId || null,
        eventType: "SUPPORT_REQUEST_RAISED",
        recipientEmail: supportRequest.user.email,
        recipientName: userName,
        subject: "Support Request Received — Annsetu",
        text: notifMessage,
        relatedModel: "SupportRequest",
        relatedId: supportRequest.id,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    if (supportRequest.user.phone) {
      sendTransactionalSms({
        coldStorageId: coldStorageId || null,
        eventType: "SUPPORT_REQUEST_RAISED",
        recipientPhone: supportRequest.user.phone,
        recipientName: userName,
        message: notifMessage,
        relatedModel: "SupportRequest",
        relatedId: supportRequest.id,
        createdByUserId: session.user.id,
      }).catch(() => { });
    }

    return NextResponse.json({ success: true, supportRequest }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * GET /api/support — List all support requests (COMPANY_ADMIN only)
 */
export async function GET(request) {
  try {
    const { session, denied } = await withAuth(request, ["COMPANY_ADMIN"]);
    if (denied) return denied;

    const supportRequests = await prisma.supportRequest.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { id: true, name: true, email: true, phone: true, role: true },
        },
      },
    });

    return NextResponse.json({ supportRequests }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
