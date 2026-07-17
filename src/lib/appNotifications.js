import prisma from "@/lib/prisma";

/**
 * Creates in-app notifications for all active users in a specific cold storage.
 * Errors are re-thrown to the caller for handling (e.g., P2002 idempotency in cropAgingAlerts).
 *
 * @param {Object} params
 * @param {string} params.coldStorageId - Target cold storage facility
 * @param {string} params.title - Notification title
 * @param {string} params.message - Notification body
 * @param {string|null} [params.icon] - Icon key (e.g., "alert", "info", "success")
 * @param {string|null} [params.actionUrl] - URL to navigate when clicked
 * @param {string|null} [params.lotId] - Optional AmadLot ID for relational deduplication
 * @param {string|null} [params.type] - Optional notification type (e.g., "WARNING", "AGING")
 * @param {Date|null} [params.alertDate] - IST calendar date for cron-generated idempotency
 */
export async function broadcastAppNotification({
  coldStorageId,
  title,
  message,
  icon = null,
  actionUrl = null,
  lotId = null,
  type = null,
  alertDate = null,
}) {
  if (!coldStorageId || !title || !message) {
    return { success: false, error: "coldStorageId, title, and message are required." };
  }

  try {
    const users = await prisma.user.findMany({
      where: { coldStorageId, active: true },
      select: { id: true },
    });

    if (users.length === 0) {
      return { success: true, count: 0 };
    }

    const result = await prisma.appNotification.createMany({
      data: users.map((user) => ({
        coldStorageId,
        userId: user.id,
        title,
        message,
        icon,
        actionUrl,
        lotId,
        type,
        alertDate,
      })),
      skipDuplicates: true,
    });

    return { success: true, count: result.count };
  } catch (error) {
    // Re-throw so callers (e.g., cropAgingAlerts) can handle P2002 idempotency
    throw error;
  }
}
