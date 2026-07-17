import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiError";
import prisma from "@/lib/prisma";
import path from "path";
import fs from "fs/promises";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "support");

async function deleteFileIfExists(relativeUrl) {
  if (!relativeUrl) return;
  const fileName = path.basename(relativeUrl);
  const filePath = path.join(UPLOAD_DIR, fileName);
  try {
    await fs.unlink(filePath);
  } catch {
    // File may already be deleted or not exist
  }
}

/**
 * GET /api/maintenance/flush-support-attachments
 *
 * Finds all RESOLVED support requests where resolvedAt is older than 24 hours
 * and deletes their physical attachment files, then clears the DB references.
 */
export async function GET() {
  try {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const staleRequests = await prisma.supportRequest.findMany({
      where: {
        status: "RESOLVED",
        resolvedAt: { lt: cutoff },
        OR: [
          { imageUrls: { isEmpty: false } },
          { voiceMemoUrl: { not: null } },
        ],
      },
    });

    let filesDeleted = 0;

    for (const req of staleRequests) {
      // Delete image files
      for (const url of req.imageUrls) {
        await deleteFileIfExists(url);
        filesDeleted++;
      }

      // Delete voice memo
      if (req.voiceMemoUrl) {
        await deleteFileIfExists(req.voiceMemoUrl);
        filesDeleted++;
      }

      // Clear references in DB
      await prisma.supportRequest.update({
        where: { id: req.id },
        data: { imageUrls: { set: [] }, voiceMemoUrl: null },
      });
    }

    return NextResponse.json({
      success: true,
      processed: staleRequests.length,
      filesDeleted,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
