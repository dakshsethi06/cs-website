/**
 * AES-256-GCM encryption for PII fields (Aadhaar, PAN, bank details).
 * Requires ENCRYPTION_KEY env var (64-char hex = 32 bytes).
 *
 * Stored format: "iv:authTag:ciphertext" (all hex).
 * Backward-compatible: decrypt() returns plain text as-is if not in encrypted format.
 */

import crypto from "crypto";

const ALGO = "aes-256-gcm";
const IV_LENGTH = 12;

function getKey() {
  const hex = process.env.ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    return null;
  }
  return Buffer.from(hex, "hex");
}

/**
 * Encrypt a plaintext string. Returns null/undefined as-is.
 * When ENCRYPTION_KEY is not configured, returns plaintext unchanged
 * (development/testing convenience — production enforced by env-check).
 */
export function encrypt(plaintext) {
  if (plaintext == null || plaintext === "") return plaintext;
  const key = getKey();
  if (!key) return plaintext;
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  let encrypted = cipher.update(String(plaintext), "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

/**
 * Decrypt a ciphertext string. If value is not in encrypted format (iv:tag:cipher),
 * returns as-is for backward compatibility with pre-encryption data.
 */
export function decrypt(ciphertext) {
  if (ciphertext == null || ciphertext === "") return ciphertext;
  const parts = String(ciphertext).split(":");
  if (parts.length !== 3) return ciphertext; // plain text — not encrypted
  const [ivHex, authTagHex, encrypted] = parts;
  if (ivHex.length !== IV_LENGTH * 2) return ciphertext; // not our format
  try {
    const key = getKey();
    if (!key) return ciphertext; // no key — return as-is
    const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
    let decrypted = decipher.update(encrypted, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch {
    return ciphertext; // decryption failed — assume plain text
  }
}

/**
 * Encrypt multiple fields on an object (in-place). Skips null/undefined.
 */
export function encryptFields(obj, fields) {
  for (const field of fields) {
    if (obj[field] != null && obj[field] !== "") {
      obj[field] = encrypt(obj[field]);
    }
  }
  return obj;
}

/**
 * Decrypt multiple fields on an object (in-place). Skips null/undefined.
 */
export function decryptFields(obj, fields) {
  for (const field of fields) {
    if (obj[field] != null && obj[field] !== "") {
      obj[field] = decrypt(obj[field]);
    }
  }
  return obj;
}

/**
 * Mask Aadhaar: "1234 5678 9012" → "XXXX XXXX 9012"
 */
export function maskAadhaar(value) {
  if (!value) return value;
  const digits = String(value).replace(/\D/g, "");
  if (digits.length < 4) return "XXXX XXXX XXXX";
  return `XXXX XXXX ${digits.slice(-4)}`;
}

/**
 * Mask PAN: "ABCDE1234F" → "XXXXX1234X"
 */
export function maskPan(value) {
  if (!value) return value;
  const s = String(value);
  if (s.length < 4) return "XXXXXXXXXX";
  return `XXXXX${s.slice(-5, -1)}${s.slice(-1)}`;
}

/**
 * Mask bank account number: "12345678901234" → "XXXXXXXXXX1234"
 */
export function maskBankAccount(value) {
  if (!value) return value;
  const s = String(value);
  if (s.length <= 4) return s;
  return "X".repeat(s.length - 4) + s.slice(-4);
}
