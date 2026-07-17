import prisma from "@/lib/prisma";
import { normalizeEmailAddress, sendMail } from "@/lib/mail";
import { normalizePhoneNumber, sendSms } from "@/lib/sms";

function stripHtml(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Redact 6-digit OTP codes from messages before persisting to DB */
function redactOtp(text) {
  if (!text) return text;
  return text.replace(/\b\d{6}\b/g, "******");
}

async function persistAndDeliverNotification({
  channel,
  coldStorageId = null,
  eventType,
  recipientPhone = null,
  recipientEmail = null,
  recipientName = null,
  subject = null,
  message,
  metadata = null,
  relatedModel = null,
  relatedId = null,
  createdByUserId = null,
  deliver,
}) {
  const log = await prisma.notificationLog.create({
    data: {
      coldStorageId,
      channel,
      eventType,
      recipientPhone,
      recipientEmail,
      recipientName,
      subject,
      message: redactOtp(message),
      relatedModel,
      relatedId,
      createdByUserId,
      metadata,
    },
  });

  const delivery = await deliver();

  if (delivery.success) {
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: {
        status: "SENT",
        provider: delivery.provider,
        providerMessageId: delivery.providerMessageId || null,
        sentAt: new Date(),
      },
    });

    return { success: true, id: log.id };
  }

  await prisma.notificationLog.update({
    where: { id: log.id },
    data: {
      status: "FAILED",
      provider: delivery.provider,
      errorMessage: delivery.error || `${channel} delivery failed.`,
    },
  });

  return {
    success: false,
    id: log.id,
    error: delivery.error || `${channel} delivery failed.`,
  };
}

export async function sendTransactionalSms({
  coldStorageId = null,
  eventType,
  recipientPhone,
  recipientName = null,
  message,
  metadata = null,
  relatedModel = null,
  relatedId = null,
  createdByUserId = null,
}) {
  const normalizedPhone = normalizePhoneNumber(recipientPhone);

  if (!normalizedPhone || !message) {
    return { success: false, error: "Recipient phone and message are required." };
  }

  return persistAndDeliverNotification({
    channel: "SMS",
    coldStorageId,
    eventType,
    recipientPhone: normalizedPhone,
    recipientName,
    message,
    metadata,
    relatedModel,
    relatedId,
    createdByUserId,
    deliver: () => sendSms({ to: normalizedPhone, message }),
  });
}

export async function sendTransactionalEmail({
  coldStorageId = null,
  eventType,
  recipientEmail,
  recipientName = null,
  subject,
  text,
  html = "",
  metadata = null,
  relatedModel = null,
  relatedId = null,
  createdByUserId = null,
}) {
  const normalizedEmail = normalizeEmailAddress(recipientEmail);
  const plainText = String(text || stripHtml(html || "")).trim();

  if (!normalizedEmail || !subject || !plainText) {
    return {
      success: false,
      error: "Recipient email, subject, and content are required.",
    };
  }

  return persistAndDeliverNotification({
    channel: "EMAIL",
    coldStorageId,
    eventType,
    recipientEmail: normalizedEmail,
    recipientName,
    subject,
    message: plainText,
    metadata,
    relatedModel,
    relatedId,
    createdByUserId,
    deliver: () => sendMail({
      to: normalizedEmail,
      subject,
      text: plainText,
      html,
    }),
  });
}
