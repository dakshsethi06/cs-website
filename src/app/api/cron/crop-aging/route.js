import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { triggerCropAgingAlerts } from "@/lib/cropAgingAlerts";

// ── Timing-safe auth ────────────────────────────────────────────────────
// SHA-256 both values so timingSafeEqual always compares 32-byte digests,
// avoiding the fatal TypeError when input lengths differ.

function hashToken(val) {
  return createHash("sha256").update(val).digest();
}

function authorize(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron] CRON_SECRET is not set");
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Server misconfiguration" },
        { status: 500 }
      ),
    };
  }

  const provided = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;

  const isValid = timingSafeEqual(
    hashToken(provided),
    hashToken(expected)
  );

  return isValid
    ? { ok: true }
    : {
        ok: false,
        response: NextResponse.json(
          { error: "Unauthorized" },
          { status: 401 }
        ),
      };
}

// ── Per-facility timeout ────────────────────────────────────────────────
// Wraps a promise in a Promise.race with a setTimeout reject so a single
// hung DB call cannot freeze the entire chunk and hit the 120s App Runner limit.
// The Postgres-level statement_timeout (15s) kills the actual query on the DB side.

const FACILITY_TIMEOUT_MS = parseInt(
  process.env.FACILITY_TIMEOUT_MS || "10000",
  10
);

function withTimeout(fn, ms = FACILITY_TIMEOUT_MS) {
  return Promise.race([
    fn(),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms)
    ),
  ]);
}

// ── POST /api/cron/crop-aging ───────────────────────────────────────────

export async function POST(request) {
  // 1. Auth — must be the very first operation, before any DB calls
  const auth = authorize(request);
  if (!auth.ok) return auth.response;

  try {
    // 2. Fetch all active facilities
    const facilities = await prisma.coldStorageOnboarding.findMany({
      where: { status: "APPROVED" },
      select: { id: true },
    });

    if (facilities.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No active facilities found.",
        successCount: 0,
        failureCount: 0,
        failedFacilities: [],
      });
    }

    // 3. Split into chunks for predictable wall-clock time
    const chunkSize = parseInt(process.env.CRON_CHUNK_SIZE || "10", 10);
    const chunks = [];
    for (let i = 0; i < facilities.length; i += chunkSize) {
      chunks.push(facilities.slice(i, i + chunkSize));
    }

    let successCount = 0;
    let failureCount = 0;
    const failedFacilities = [];

    // 4. Process chunks sequentially, facilities within each chunk concurrently
    for (const chunk of chunks) {
      const results = await Promise.allSettled(
        chunk.map((facility) =>
          withTimeout(() => triggerCropAgingAlerts(facility.id))
        )
      );

      results.forEach((result, index) => {
        if (result.status === "fulfilled") {
          successCount++;
        } else {
          failureCount++;
          failedFacilities.push({
            facilityId: chunk[index].id,
            reason: result.reason?.message ?? "Unknown error",
          });
        }
      });
    }

    // Log failures for CloudWatch metric filters
    if (failedFacilities.length > 0) {
      console.error(
        "[cron] crop-aging failures:",
        JSON.stringify(failedFacilities)
      );
    }

    return NextResponse.json({
      success: true,
      successCount,
      failureCount,
      failedFacilities,
    });
  } catch (error) {
    console.error("[cron] Critical error in crop-aging:", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
