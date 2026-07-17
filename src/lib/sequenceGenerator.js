/**
 * PostgreSQL Sequence-based ID Generation
 *
 * Safely generates sequential IDs using PostgreSQL sequences, avoiding
 * race conditions in concurrent scenarios.
 *
 * Migration: Run this at deployment before using sequence-based generation:
 * ```sql
 * -- Create sequence for each cold storage and ID type
 * -- Example: CREATE SEQUENCE seq_voucher_<coldStorageId> START 1;
 * -- This is auto-created on first use via nextval() in this module
 * ```
 *
 * Performance: Sequence generation is O(1) and thread-safe at the DB level.
 * No application-level retry loops needed (unlike read-max-then-increment).
 */

import prisma from "@/lib/prisma";

const MAX_RETRIES = 3;

/**
 * Generate a unique sequential code using PostgreSQL sequences.
 *
 * @param {string} coldStorageId - Tenant ID
 * @param {string} sequenceName - Base sequence name (e.g., "voucher", "nikasi")
 * @param {string} prefix - Code prefix (e.g., "VCH-", "NK-")
 * @param {number} digits - Number of digits to pad (default 6)
 * @returns {string} - Code in format: {prefix}{paddedNumber}
 * @throws {Error} - If sequence generation fails after retries
 */
export async function generateSequentialId(
  coldStorageId,
  sequenceName,
  prefix,
  digits = 6
) {
  if (!coldStorageId) {
    throw new Error("coldStorageId is required for sequence-based ID generation");
  }

  // Sequence name per tenant: seq_{type}_{coldStorageId}
  const tenantSequenceName = `seq_${sequenceName}_${coldStorageId}`;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      // PostgreSQL nextval() atomically increments and returns the next value
      // If sequence doesn't exist, it will be created on first use
      const result = await prisma.$queryRaw`
        SELECT nextval(
          'public.seq_' || ${sequenceName} || '_' || ${coldStorageId}
        )::bigint AS next_value
      `;

      if (!result || result.length === 0) {
        throw new Error("Sequence generation returned no result");
      }

      const nextNumber = Number(result[0].next_value);
      const paddedNumber = String(nextNumber).padStart(digits, "0");
      return `${prefix}${paddedNumber}`;
    } catch (err) {
      const dbCode = err.meta?.code || err.code;
      if ((dbCode === "42P01" || dbCode === "42703" || err.message?.includes("does not exist")) && attempt < MAX_RETRIES - 1) {
        // Sequence doesn't exist yet — create it
        try {
          await prisma.$executeRawUnsafe(`
            CREATE SEQUENCE IF NOT EXISTS public."seq_${sequenceName}_${coldStorageId}"
            START 1
            INCREMENT 1
            MINVALUE 1
          `);
        } catch (createErr) {
          // Ignore if another process created it concurrently
          const createDbCode = createErr.meta?.code || createErr.code;
          if (createDbCode !== "42P07") {
            throw createErr;
          }
        }
        // Retry the nextval() call
        continue;
      }

      if (attempt === MAX_RETRIES - 1) {
        throw new Error(
          `Failed to generate sequential ID for ${sequenceName} after ${MAX_RETRIES} attempts: ${err.message}`
        );
      }
    }
  }

  throw new Error(`Unable to generate sequential ID for ${sequenceName}`);
}

/**
 * Generate multiple sequential codes in a batch (same call, different numbers).
 *
 * @param {string} coldStorageId - Tenant ID
 * @param {string} sequenceName - Base sequence name
 * @param {string} prefix - Code prefix
 * @param {number} count - Number of codes to generate
 * @param {number} digits - Number of digits to pad
 * @returns {Promise<string[]>} - Array of codes
 */
export async function generateSequentialIds(
  coldStorageId,
  sequenceName,
  prefix,
  count,
  digits = 6
) {
  const codes = [];

  for (let i = 0; i < count; i++) {
    const code = await generateSequentialId(
      coldStorageId,
      sequenceName,
      prefix,
      digits
    );
    codes.push(code);
  }

  return codes;
}

/**
 * Reset a sequence (dangerous operation — use for testing only).
 *
 * @param {string} coldStorageId - Tenant ID
 * @param {string} sequenceName - Base sequence name
 * @returns {Promise<void>}
 */
export async function resetSequence(coldStorageId, sequenceName) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Cannot reset sequences in production");
  }

  const tenantSequenceName = `seq_${sequenceName}_${coldStorageId}`;

  try {
    await prisma.$executeRawUnsafe(`
      ALTER SEQUENCE public."seq_${sequenceName}_${coldStorageId}"
      RESTART WITH 1
    `);
  } catch {
    // Sequence may not exist — ignore
  }
}

/**
 * Get the current value of a sequence (for diagnostics/audit).
 *
 * @param {string} coldStorageId - Tenant ID
 * @param {string} sequenceName - Base sequence name
 * @returns {Promise<number>} - Current sequence value
 */
export async function getSequenceValue(coldStorageId, sequenceName) {
  try {
    const result = await prisma.$queryRaw`
      SELECT last_value FROM pg_sequences
      WHERE schemaname = 'public'
      AND sequencename = ${"seq_" + sequenceName + "_" + coldStorageId}
    `;

    if (result && result.length > 0) {
      return Number(result[0].last_value);
    }

    return 0;
  } catch {
    return 0;
  }
}
