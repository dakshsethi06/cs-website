import prisma from "@/lib/prisma";
import { generateSequentialId } from "@/lib/sequenceGenerator";

function padNumber(value, size) {
  return String(value).padStart(size, "0");
}

/**
 * Check if an error is a Prisma unique constraint violation (P2002).
 * Callers can use this to retry with a fresh sequence number.
 */
export function isUniqueViolation(err) {
  return err?.code === "P2002";
}

/**
 * Sequence-based ID generation is now used for all financial documents.
 * IDs are generated atomically using PostgreSQL sequences per cold storage.
 * This eliminates race conditions and ensures uniqueness at the database level.
 *
 * Migration: Sequences are created on-demand on first use via nextval().
 * Existing data will start using sequence values after deployment.
 */

/**
 * Retryable wrapper for operations that might fail with P2002 (unique constraint violation).
 * Automatically retries on constraint violations up to maxRetries times.
 * 
 * @param {Function} operation - Async function that performs the database operation
 * @param {Object} options - Configuration
 * @param {number} options.maxRetries - Maximum retry attempts (default: 3)
 * @param {string} options.operationName - Operation name for logging (default: "Operation")
 * @returns {Promise<*>} - Result of the operation
 * @throws {Error} - If all retries fail
 */
export async function withRetryOnUniqueViolation(operation, options = {}) {
  const { maxRetries = 3, operationName = "Operation" } = options;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      const isUniqueError = err?.code === "P2002";
      const isLastAttempt = attempt === maxRetries;

      if (isUniqueError && !isLastAttempt) {
        // Log the retry but don't throw — loop will continue
        console.warn(
          `[P2002 Retry ${attempt}/${maxRetries - 1}] ${operationName} hit unique constraint. Retrying...`
        );
        continue;
      }

      // Either not a unique error, or it's the last attempt
      throw err;
    }
  }

  throw new Error(`${operationName} failed after ${maxRetries} retries`);
}

/**
 * Generate a sauda number with automatic retry on collision.
 * @param {string} coldStorageId - Tenant ID
 * @param {number} maxRetries - Max retry attempts (default: 3)
 * @returns {Promise<string>} - Unique sauda number
 */
export async function generateSaudaNumberWithRetry(coldStorageId, maxRetries = 3) {
  return withRetryOnUniqueViolation(
    async () => generateSaudaNumber(coldStorageId),
    { maxRetries, operationName: "generateSaudaNumber" }
  );
}

/**
 * Generate a nikasi number with automatic retry on collision.
 * @param {string} coldStorageId - Tenant ID
 * @param {number} maxRetries - Max retry attempts (default: 3)
 * @returns {Promise<string>} - Unique nikasi number
 */
export async function generateNikasiNumberWithRetry(coldStorageId, maxRetries = 3) {
  return withRetryOnUniqueViolation(
    async () => generateNikasiNumber(coldStorageId),
    { maxRetries, operationName: "generateNikasiNumber" }
  );
}

/**
 * Generate voucher numbers with automatic retry on collision.
 * @param {number} count - Number of vouchers to generate
 * @param {string} coldStorageId - Tenant ID
 * @param {number} maxRetries - Max retry attempts (default: 3)
 * @returns {Promise<string[]>} - Unique voucher numbers
 */
export async function generateVoucherNumbersWithRetry(count, coldStorageId, maxRetries = 3) {
  return withRetryOnUniqueViolation(
    async () => generateVoucherNumbers(count, coldStorageId),
    { maxRetries, operationName: "generateVoucherNumbers" }
  );
}

/**
 * Generate invoice numbers with automatic retry on collision.
 * @param {number} count - Number of invoices to generate
 * @param {string} coldStorageId - Tenant ID
 * @param {number} maxRetries - Max retry attempts (default: 3)
 * @returns {Promise<string[]>} - Unique invoice numbers
 */
export async function generateInvoiceNumbersWithRetry(count, coldStorageId, maxRetries = 3) {
  return withRetryOnUniqueViolation(
    async () => generateInvoiceNumbers(count, coldStorageId),
    { maxRetries, operationName: "generateInvoiceNumbers" }
  );
}

export function deriveMarka(amadNumber, packets) {
  return `${amadNumber}/${packets}`;
}

// ─── Storage Code ────────────────────────────────────────────────────────────
// Format: 00001, 00002, … (5-digit zero-padded sequential)

export async function generateStorageCode() {
  const rows = await prisma.coldStorageOnboarding.findMany({
    select: { storageCode: true },
  });

  const max = rows.reduce((currentMax, row) => {
    const n = Number(row.storageCode);
    return Number.isNaN(n) ? currentMax : Math.max(currentMax, n);
  }, 0);

  return padNumber(max + 1, 5);
}

// ─── Party Code (shared across Farmer + Vendor per cold storage) ──────────────
// Format: {storageCode}{00001} → 0000100001 (10 digits, globally unique)

async function nextPartySequence(coldStorageId, storageCode) {
  const prefix = storageCode; // 5-digit storage prefix

  const [farmers, vendors] = await Promise.all([
    prisma.farmer.findMany({
      where: { coldStorageId },
      select: { accountNumber: true },
    }),
    prisma.vendor.findMany({
      where: { coldStorageId },
      select: { vendorCode: true },
    }),
  ]);

  let max = 0;
  for (const { accountNumber } of farmers) {
    if (accountNumber?.startsWith(prefix)) {
      const n = Number(accountNumber.slice(prefix.length));
      if (!Number.isNaN(n)) max = Math.max(max, n);
    }
  }
  for (const { vendorCode } of vendors) {
    if (vendorCode?.startsWith(prefix)) {
      const n = Number(vendorCode.slice(prefix.length));
      if (!Number.isNaN(n)) max = Math.max(max, n);
    }
  }

  return max + 1;
}

export async function generateAccountNumber(coldStorageId) {
  const storage = await prisma.coldStorageOnboarding.findUnique({
    where: { id: coldStorageId },
    select: { storageCode: true },
  });
  if (!storage) throw new Error("Cold storage not found");

  const seq = await nextPartySequence(coldStorageId, storage.storageCode);
  return `${storage.storageCode}${padNumber(seq, 5)}`;
}

export async function generateVendorCode(coldStorageId) {
  const storage = await prisma.coldStorageOnboarding.findUnique({
    where: { id: coldStorageId },
    select: { storageCode: true },
  });
  if (!storage) throw new Error("Cold storage not found");

  const seq = await nextPartySequence(coldStorageId, storage.storageCode);
  return `${storage.storageCode}${padNumber(seq, 5)}`;
}

// ─── Utility: Random unique 5-digit numbers (for non-sequential use cases) ───────

export async function generateUniqueFiveDigitNumber(modelName, fieldName, coldStorageId) {
  const whereBase = coldStorageId ? { coldStorageId } : {};
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const value = String(require("crypto").randomInt(10000, 100000));
    const existing = await prisma[modelName].findFirst({
      where: { ...whereBase, [fieldName]: value },
      select: { id: true },
    });

    if (!existing) {
      return value;
    }
  }

  throw new Error(`Unable to generate a unique ${fieldName}`);
}

// ─── Sequence-based ID generation (safe for concurrent access) ───────────────────

export async function generateNikasiNumber(coldStorageId) {
  return generateSequentialId(coldStorageId, "nikasi", "NK-", 5);
}

export async function generateSaudaNumber(coldStorageId) {
  return generateSequentialId(coldStorageId, "sauda", "SD-", 5);
}

export async function generateBardanaNumber(coldStorageId) {
  return generateSequentialId(coldStorageId, "bardana", "BRD-", 5);
}

export async function generateInvoiceNumber(coldStorageId) {
  return generateSequentialId(coldStorageId, "invoice", "INV-", 6);
}

export async function generateInvoiceNumbers(count, coldStorageId) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    codes.push(await generateSequentialId(coldStorageId, "invoice", "INV-", 6));
  }
  return codes;
}

export async function generateVoucherNumber(coldStorageId) {
  return generateSequentialId(coldStorageId, "voucher", "VCH-", 6);
}

export async function generateVoucherNumbers(count, coldStorageId) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    codes.push(await generateSequentialId(coldStorageId, "voucher", "VCH-", 6));
  }
  return codes;
}

export async function generateEmployeeId(coldStorageId) {
  return generateSequentialId(coldStorageId, "employee", "EMP-", 4);
}

// ─── Batch generation (for multiple sequential numbers) ────────────────────────────

export async function generateSaudaNumbers(count, coldStorageId) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    codes.push(await generateSequentialId(coldStorageId, "sauda", "SD-", 5));
  }
  return codes;
}

export async function generateNikasiNumbers(count, coldStorageId) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    codes.push(await generateSequentialId(coldStorageId, "nikasi", "NK-", 5));
  }
  return codes;
}

export async function generateBardanaNumbers(count, coldStorageId) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    codes.push(await generateSequentialId(coldStorageId, "bardana", "BRD-", 5));
  }
  return codes;
}
