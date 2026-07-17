import { NextResponse } from "next/server";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import prisma from "@/lib/prisma";

/**
 * GET /api/notifications — List recent in-app notifications for the current user's cold storage
 */
export async function GET(request) {
  try {
    const { session, coldStorageId, denied } = await withAuth(request);
    if (denied) return denied;

    const notifications = await prisma.appNotification.findMany({
      where: { coldStorageId },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return NextResponse.json({ notifications }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * PATCH /api/notifications — Mark notifications as read
 * Body: { ids: string[] } or { all: true }
 */
export async function PATCH(request) {
  try {
    const { session, coldStorageId, denied } = await withAuth(request);
    if (denied) return denied;

    const body = await request.json();

    if (body.all === true) {
      await prisma.appNotification.updateMany({
        where: { coldStorageId, isRead: false },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true, message: "All notifications marked as read." });
    }

    if (Array.isArray(body.ids) && body.ids.length > 0) {
      await prisma.appNotification.updateMany({
        where: {
          id: { in: body.ids },
          coldStorageId,
        },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true, message: `${body.ids.length} notification(s) marked as read.` });
    }

    return NextResponse.json({ error: "Provide { ids: [...] } or { all: true }." }, { status: 400 });
  } catch (error) {
    return handleApiError(error);
  }
}
