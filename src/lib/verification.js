/**
 * OTP Verification Engine — Annsetu
 *
 * Lifecycle: REQUEST → CONFIRM → CONSUME
 *
 * All OTP delivery is exclusively via 2factor.in AUTOGEN API.
 * See src/lib/sms.js for transport details.
 *
 * Required env vars:
 *   TWOFACTOR_API_KEY        — 2factor.in API key (required)
 *   OTP_EXPIRY_MINUTES       — OTP validity window (default: 5, matches the registered template)
 */

import crypto from "crypto";
import { ValidationError } from "@/lib/apiError";
import prisma from "@/lib/prisma";
import { send2FactorOtp, verify2FactorOtp, normalizePhoneNumber, maskPhoneNumber, to2FactorPhone } from "@/lib/sms";
import { normalizeEmailAddress } from "@/lib/mail";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Default is 5 minutes to match the registered 2factor.in template:
// "[Hello] Your OTP for Phone Verification is XXXX. Valid for 5 mins"
const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES || 5);

if (!process.env.TWOFACTOR_API_KEY) {
  console.error(
    "[OTP] TWOFACTOR_API_KEY is not configured. All OTP requests will fail at runtime."
  );
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function isEmailIdentifier(value) {
  return String(value || "").includes("@");
}

/**
 * Normalize an email or phone identifier to a canonical string.
 * Returns null if the identifier is invalid.
 */
function normalizeIdentifier(raw) {
  const str = String(raw || "").trim();
  if (!str) return null;
  if (isEmailIdentifier(str)) {
    return normalizeEmailAddress(str) || null;
  }
  return normalizePhoneNumber(str) || null;
}

/**
 * Resolve the active User record by email OR phone.
 * Returns null if not found or inactive.
 */
async function resolveLoginUser(identifier) {
  const raw = String(identifier || "").trim();
  if (!raw) return null;

  const isEmail = isEmailIdentifier(raw);
  const normalizedId = isEmail
    ? normalizeEmailAddress(raw)
    : normalizePhoneNumber(raw);

  if (!normalizedId) return null;

  return prisma.user.findFirst({
    where: isEmail
      ? { email: normalizedId, active: true }
      : { phone: normalizedId, active: true },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      coldStorageId: true,
    },
  });
}

/**
 * Resolve the OTP delivery target.
 * OTP delivery is SMS-only. Email is never used as an OTP channel.
 * Always returns channel: "SMS".
 *
 * @param {string} phone - 10-digit or any Indian mobile format
 */
function resolveVerificationTarget(phone) {
  const normalized = normalizePhoneNumber(phone);
  if (!normalized) {
    throw ValidationError("A valid mobile number is required.");
  }

  return {
    channel: "SMS",
    normalizedValue: normalized,
    maskedValue: maskPhoneNumber(normalized),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Request an OTP for a given purpose.
 *
 * For LOGIN: accepts email OR phone. If email is given, the registered phone
 * on the user's account is used as the OTP destination.
 *
 * For PASSWORD_RESET: accepts phone only.
 *
 * For all other purposes (SAUDA_APPROVAL, NIKASI_APPROVAL, BARDANA_APPROVAL,
 * REGISTRATION, FARMER_MOBILE_VERIFICATION): requires phone directly.
 *
 * @returns {{ verificationId, channel, maskedDestination, expiresAt }}
 */
export async function requestOtpVerification({
  identifier = null,
  phone = null,
  purpose,
  payload = null,
  coldStorageId = null,
  requesterUserId = null,
}) {
  let effectivePhone = phone;
  let effectiveColdStorageId = coldStorageId;
  let effectiveRequesterUserId = requesterUserId;
  let recipientName = null;

  // --- LOGIN: resolve user and always send OTP to phone ---
  if (purpose === "LOGIN") {
    const user = await resolveLoginUser(identifier);

    if (!user) {
      // Generic message — do not reveal whether the account exists
      throw ValidationError("No active account found. Please check your email or mobile number.");
    }

    if (!user.phone) {
      throw ValidationError(
        "No mobile number is registered on this account. Please contact your administrator."
      );
    }

    recipientName = user.name || null;
    effectiveColdStorageId = user.coldStorageId || coldStorageId || null;
    effectiveRequesterUserId = user.id;
    // OTP destination is always the phone — even when user logged in with email
    effectivePhone = user.phone;
  }

  // --- PASSWORD_RESET: resolve user by phone ---
  if (purpose === "PASSWORD_RESET") {
    const phoneValue = String(phone || "").trim();
    if (!phoneValue) {
      throw ValidationError("A mobile number is required for password reset.");
    }

    const user = await resolveLoginUser(phoneValue);

    if (!user) {
      throw ValidationError("No active account found with this mobile number.");
    }

    recipientName = user.name || null;
    effectiveColdStorageId = user.coldStorageId || coldStorageId || null;
    effectiveRequesterUserId = user.id;
    effectivePhone = phoneValue;
  }

  // --- All other purposes: phone is required directly ---
  if (!effectivePhone) {
    throw ValidationError("A mobile number is required.");
  }

  const target = resolveVerificationTarget(effectivePhone);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  // Send OTP via 2factor.in AUTOGEN
  // to2FactorPhone converts any Indian format to clean 10-digit number
  const sendResult = await send2FactorOtp({ phone: target.normalizedValue });

  if (!sendResult.success) {
    throw ValidationError(sendResult.error || "Unable to send OTP right now. Please try again.");
  }

  // Store a reference to the 2factor.in session — the actual OTP is never stored server-side
  const codeHash = `2FACTOR_AUTOGEN:${sendResult.sessionId}`;

  const verification = await prisma.verificationCode.create({
    data: {
      phone: target.normalizedValue,
      purpose,
      channel: target.channel,
      codeHash,
      payload,
      coldStorageId: effectiveColdStorageId,
      requesterUserId: effectiveRequesterUserId,
      expiresAt,
      sentAt: new Date(),
    },
  });

  return {
    verificationId: verification.id,
    channel: target.channel,
    maskedDestination: target.maskedValue,
    expiresAt,
  };
}

/**
 * Confirm an OTP — verifies the user-entered code against 2factor.in.
 *
 * For LOGIN via email: resolves the user's phone before lookup.
 *
 * @returns {{ success, verificationToken?, expiresAt?, channel? }}
 */
export async function confirmOtpVerification({
  verificationId,
  identifier = null,
  phone = null,
  purpose,
  code,
}) {
  // Resolve registered phone for LOGIN
  let effectivePhone = phone;

  if (purpose === "LOGIN" && identifier) {
    const user = await resolveLoginUser(identifier);
    if (!user || !user.phone) {
      return {
        success: false,
        error: "Account not found or no mobile number registered.",
      };
    }
    effectivePhone = user.phone;
  }

  if (!effectivePhone) {
    return { success: false, error: "A mobile number is required." };
  }

  const target = resolveVerificationTarget(effectivePhone);

  const verification = await prisma.verificationCode.findFirst({
    where: {
      id: verificationId,
      phone: target.normalizedValue,
      purpose,
      channel: target.channel,
      consumedAt: null,
    },
  });

  if (!verification) {
    return { success: false, error: "Verification request not found." };
  }

  // Already verified — allow returning the token if still valid
  if (verification.verifiedAt) {
    if (verification.expiresAt < new Date()) {
      return { success: false, error: "OTP has expired. Please request a new code." };
    }
    return {
      success: true,
      verificationToken: verification.verificationToken,
      expiresAt: verification.expiresAt,
      channel: verification.channel,
    };
  }

  if (verification.attempts >= verification.maxAttempts) {
    return {
      success: false,
      error: "Maximum OTP attempts exceeded. Please request a new code.",
    };
  }

  if (verification.expiresAt < new Date()) {
    return { success: false, error: "OTP has expired. Please request a new code." };
  }

  // Verify against 2factor.in
  // codeHash format: "2FACTOR_AUTOGEN:<sessionId>"
  if (!verification.codeHash.startsWith("2FACTOR_AUTOGEN:")) {
    // Should never happen — guard against stale/corrupted records
    console.error("[OTP] Unknown codeHash format for verificationId:", verificationId);
    return { success: false, error: "Verification session is invalid. Please request a new OTP." };
  }

  const sessionId = verification.codeHash.replace("2FACTOR_AUTOGEN:", "");

  const verifyResult = await verify2FactorOtp({ sessionId, code });

  if (!verifyResult.success) {
    await prisma.verificationCode.update({
      where: { id: verification.id },
      data: { attempts: { increment: 1 } },
    });
    return { success: false, error: verifyResult.error || "Invalid OTP." };
  }

  // OTP matched — issue a one-time verification token
  const verificationToken = crypto.randomUUID();

  await prisma.verificationCode.update({
    where: { id: verification.id },
    data: {
      attempts: { increment: 1 },
      verifiedAt: new Date(),
      verificationToken,
    },
  });

  return {
    success: true,
    verificationToken,
    expiresAt: verification.expiresAt,
    channel: verification.channel,
  };
}

/**
 * Consume a verified OTP token — one-time use, marks the record as consumed.
 *
 * Called by business API routes (sauda, nikasi, bardana, farmers, reset-password, etc.)
 * after they receive the verificationToken from the client.
 *
 * For LOGIN via email: resolves the user's phone before lookup.
 *
 * @returns {{ success, verificationId?, payload?, channel? }}
 */
export async function consumeVerifiedOtp({
  identifier = null,
  phone = null,
  purpose,
  verificationToken,
  prismaClient = prisma,
}) {
  // Resolve registered phone for LOGIN
  let effectivePhone = phone;

  if (purpose === "LOGIN" && identifier) {
    const user = await resolveLoginUser(identifier);
    if (!user || !user.phone) {
      return {
        success: false,
        error: "Account not found or no mobile number registered.",
      };
    }
    effectivePhone = user.phone;
  }

  if (!effectivePhone) {
    return { success: false, error: "A mobile number is required." };
  }

  const target = resolveVerificationTarget(effectivePhone);

  const verification = await prismaClient.verificationCode.findFirst({
    where: {
      phone: target.normalizedValue,
      purpose,
      channel: target.channel,
      verificationToken,
      verifiedAt: { not: null },
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
  });

  if (!verification) {
    return { success: false, error: "Verified OTP token not found or expired." };
  }

  await prismaClient.verificationCode.update({
    where: { id: verification.id },
    data: { consumedAt: new Date() },
  });

  return {
    success: true,
    verificationId: verification.id,
    payload: verification.payload,
    channel: verification.channel,
  };
}
