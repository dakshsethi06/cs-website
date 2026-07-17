/**
 * SMS & OTP transport layer — 2factor.in (India)
 *
 * This module is the ONLY OTP transport used by Annsetu.
 * All OTP send/verify calls go through 2factor.in's AUTOGEN API.
 *
 * Required env vars:
 *   TWOFACTOR_API_KEY         — your 2factor.in API key (required)
 *   TWOFACTOR_TEMPLATE_NAME   — DLT approved template name (default: "OTP1")
 *   SMS_DEFAULT_COUNTRY_CODE  — default: "+91" (India)
 */

import crypto from "crypto";

// ---------------------------------------------------------------------------
// Phone number helpers
// ---------------------------------------------------------------------------

/**
 * Strip all non-digit characters from a phone number.
 * Used for DB storage and masking (keeps full digit string).
 */
export function normalizePhoneNumber(phone) {
  return String(phone || "").replace(/\D/g, "");
}

/**
 * Convert any Indian phone format to a clean 10-digit number
 * as expected by the 2factor.in AUTOGEN API.
 *
 * Handles:
 *   +919876543210  → 9876543210  (E.164 with country code)
 *   919876543210   → 9876543210  (country code without +)
 *   09876543210    → 9876543210  (STD prefix)
 *   9876543210     → 9876543210  (already 10 digits)
 *
 * Returns empty string if the number is invalid.
 */
export function to2FactorPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");

  // 12 digits starting with 91 → India with country code
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }

  // 11 digits starting with 0 → STD format
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }

  // Already 10 digits
  if (digits.length === 10) {
    return digits;
  }

  return ""; // Invalid / unsupported format
}

/**
 * Mask a phone number showing only the last 4 digits.
 * e.g. "9876543210" → "******3210"
 */
export function maskPhoneNumber(phone) {
  const digits = normalizePhoneNumber(phone);
  if (digits.length < 4) {
    return digits;
  }
  return `${"*".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// 2factor.in OTP — Send (AUTOGEN)
// ---------------------------------------------------------------------------

/**
 * Send an OTP via 2factor.in AUTOGEN API.
 *
 * API: GET https://2factor.in/API/V1/{api_key}/SMS/{phone_10digit}/AUTOGEN/{template_name}
 *
 * Success response: { "Status": "Success", "Details": "<SessionId>" }
 * Error response:   { "Status": "Error",   "Details": "<error message>" }
 *
 * @param {string} phone - Any valid Indian mobile number (any format)
 * @returns {{ success: boolean, sessionId?: string, error?: string }}
 */
export async function send2FactorOtp({ phone }) {
  const apiKey = String(process.env.TWOFACTOR_API_KEY || "").trim();
  const templateName = String(process.env.TWOFACTOR_TEMPLATE_NAME || "OTP1").trim();

  if (!apiKey) {
    console.error("[2FACTOR] TWOFACTOR_API_KEY is not configured.");
    return { success: false, error: "OTP service is not configured." };
  }

  const phone10 = to2FactorPhone(phone);
  if (!phone10) {
    console.error(`[2FACTOR] Invalid phone number for OTP: ${maskPhoneNumber(phone)}`);
    return { success: false, error: "Invalid phone number. Must be a 10-digit Indian mobile number." };
  }

  const url = `https://2factor.in/API/V1/${apiKey}/SMS/${phone10}/AUTOGEN/${templateName}`;

  try {
    const response = await fetch(url, { method: "GET" });
    const data = await response.json().catch(() => null);

    if (!data) {
      console.error("[2FACTOR] Failed to parse response JSON.");
      return { success: false, error: "OTP service returned an unreadable response." };
    }

    if (data.Status === "Success") {
      console.log(`[2FACTOR] OTP sent to ******${phone10.slice(-4)}, Session: ${data.Details}`);
      return { success: true, sessionId: data.Details };
    }

    console.error("[2FACTOR] Send OTP failed:", data);
    return { success: false, error: data.Details || "Failed to send OTP." };
  } catch (error) {
    console.error("[2FACTOR] Send OTP exception:", error.message);
    return { success: false, error: "OTP service is unreachable. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// 2factor.in OTP — Verify
// ---------------------------------------------------------------------------

/**
 * Verify an OTP via 2factor.in VERIFY API.
 *
 * API: GET https://2factor.in/API/V1/{api_key}/SMS/VERIFY/{sessionId}/{otp_code}
 *
 * IMPORTANT: The API always returns Status: "Success" in the HTTP response.
 * The actual match result is in the Details field:
 *   - "OTP Matched"   → correct OTP
 *   - "OTP Mismatch"  → wrong OTP
 *   - "OTP Expired"   → session timed out at 2factor.in side
 *
 * @param {{ sessionId: string, code: string }}
 * @returns {{ success: boolean, error?: string }}
 */
export async function verify2FactorOtp({ sessionId, code }) {
  const apiKey = String(process.env.TWOFACTOR_API_KEY || "").trim();

  if (!apiKey) {
    return { success: false, error: "OTP service is not configured." };
  }

  if (!sessionId || !String(code || "").trim()) {
    return { success: false, error: "Session ID and OTP code are required." };
  }

  const url = `https://2factor.in/API/V1/${apiKey}/SMS/VERIFY/${sessionId}/${String(code).trim()}`;

  try {
    const response = await fetch(url, { method: "GET" });
    const data = await response.json().catch(() => null);

    if (!data) {
      return { success: false, error: "OTP verification service returned an unreadable response." };
    }

    // NOTE: Status is always "Success" even on mismatch — check Details instead
    if (data.Details === "OTP Matched") {
      return { success: true };
    }

    if (data.Details === "OTP Expired") {
      return { success: false, error: "OTP has expired. Please request a new code." };
    }

    // "OTP Mismatch" or any other Details value
    return { success: false, error: "Invalid OTP." };
  } catch (error) {
    console.error("[2FACTOR] Verify OTP exception:", error.message);
    return { success: false, error: "OTP verification service is unreachable. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Transactional SMS (non-OTP notifications)
// ---------------------------------------------------------------------------

/**
 * Send a transactional (non-OTP) SMS.
 * In development, logs to console. In production, extend this to use
 * a 2factor.in transactional route or a different provider.
 */
export async function sendSms({ to, message }) {
  const digits = normalizePhoneNumber(to);
  const phone10 = to2FactorPhone(to);

  if (!digits || !message) {
    return { success: false, error: "Phone and message are required to send SMS." };
  }

  const providerMessageId = `mock-${crypto.randomUUID()}`;

  if (process.env.NODE_ENV === "production") {
    console.warn(
      "[SMS] ⚠️ Transactional SMS provider not configured — messages are NOT being delivered in production."
    );
  }

  console.log(`[SMS] ${phone10 || digits} :: ${message}`);

  return {
    success: true,
    provider: "console",
    providerMessageId,
  };
}
