import prisma from "@/lib/prisma";
import { broadcastAppNotification } from "@/lib/appNotifications";

const WARNING_THRESHOLD_DAYS = 61;
const AGING_THRESHOLD_DAYS = 91;

/**
 * Returns the age in days since `createdAt`.
 */
function getAgeDays(createdAt) {
  return Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24))
  );
}

/**
 * Determines the alert type based on age.
 * Returns null if the lot is not old enough to warrant an alert.
 */
function getAlertType(ageDays) {
  if (ageDays >= AGING_THRESHOLD_DAYS) return "AGING";
  if (ageDays >= WARNING_THRESHOLD_DAYS) return "WARNING";
  return null;
}

/**
 * Returns a Date object representing IST midnight for the current IST calendar day.
 *
 * Why not toISOString().split('T')[0]?
 *   - That returns a string; Prisma requires a Date object for DateTime fields.
 *
 * Why IST and not UTC?
 *   - The business operates entirely in IST (UTC+5:30). At 11:30 PM IST,
 *     UTC is already the next calendar day. Using UTC midnight would generate
 *     alerts for the wrong date during the IST/UTC rollover window.
 *
 * IST has no DST — the +5:30 offset is fixed forever.
 */
function getAlertDateIST() {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // UTC+5:30, no DST
  const now = new Date();
  const nowIST = new Date(now.getTime() + IST_OFFSET_MS);

  const year = nowIST.getUTCFullYear();
  const month = nowIST.getUTCMonth();
  const date = nowIST.getUTCDate();

  // IST midnight = UTC 18:30 the prior day
  // e.g. IST midnight June 7 → stored as 2026-06-06T18:30:00.000Z in Postgres
  return new Date(Date.UTC(year, month, date) - IST_OFFSET_MS);
}

/**
 * Triggers crop aging alerts for a specific cold storage facility.
 *
 * Idempotency strategy:
 *   1. Pre-check query (performance optimisation — avoids unnecessary inserts on happy path)
 *   2. DB unique constraint @@unique([lotId, type, alertDate]) is the real guard
 *   3. P2002 errors are caught and silently continued — they mean another worker
 *      already inserted the alert (race condition absorbed as a silent success)
 *
 * Error contract:
 *   - P2002 (unique constraint) → silently continues (not a failure)
 *   - Any other error → thrown, so Promise.allSettled in the cron route tallies it as a failure
 *
 * @param {string} coldStorageId - The cold storage facility to check.
 */
export async function triggerCropAgingAlerts(coldStorageId) {
  if (!coldStorageId) return;

  const alertDate = getAlertDateIST();

  // ── Query 1: Fetch all active lots ──────────────────────────────────
  const lots = await prisma.amadLot.findMany({
    where: {
      coldStorageId,
      status: { in: ["STORED", "PARTIALLY_DISPATCHED"] },
    },
    select: {
      id: true,
      amadNumber: true,
      commodity: true,
      createdAt: true,
      farmer: { select: { name: true } },
    },
  });

  // Filter to only lots that are old enough to trigger an alert
  const agingLots = [];
  for (const lot of lots) {
    const ageDays = getAgeDays(lot.createdAt);
    const alertType = getAlertType(ageDays);
    if (alertType) {
      agingLots.push({ ...lot, ageDays, alertType });
    }
  }

  if (agingLots.length === 0) return;

  // ── Query 2: Batch pre-check for existing alerts today ──────────────
  // Performance optimisation only — the unique constraint is the real guard.
  const existingAlerts = await prisma.appNotification.findMany({
    where: {
      coldStorageId,
      lotId: { in: agingLots.map((l) => l.id) },
      type: { in: ["WARNING", "AGING"] },
      alertDate,
    },
    select: { lotId: true, type: true },
  });

  const existingSet = new Set(
    existingAlerts.map((a) => `${a.lotId}::${a.type}`)
  );

  // ── Create alerts with P2002 idempotency guard ──────────────────────
  for (const lot of agingLots) {
    const key = `${lot.id}::${lot.alertType}`;

    // Pre-check: already done today, skip cleanly
    if (existingSet.has(key)) continue;

    const severity = lot.alertType === "AGING" ? "Aging" : "Warning";
    const notificationData = {
      coldStorageId,
      title: `Crop ${severity}: ${lot.commodity}`,
      message: `Lot #${lot.amadNumber} of ${lot.commodity} (${lot.farmer?.name || "Unknown"}) is ${lot.ageDays} days old.`,
      icon: lot.alertType === "AGING" ? "alert" : "info",
      actionUrl: "/inventory",
      lotId: lot.id,
      type: lot.alertType,
      alertDate,
    };

    try {
      await broadcastAppNotification(notificationData);
    } catch (err) {
      if (err.code === "P2002") continue; // race condition absorbed — silent success
      throw err; // real error — bubbles to Promise.allSettled
    }
  }
}
