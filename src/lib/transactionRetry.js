/**
 * Transactional Retry Utilities
 *
 * Handles retry logic for database operations that fail with unique constraint violations (P2002).
 * Used when generating sequence numbers + creating records in transactions that might collide.
 *
 * Pattern:
 * ```javascript
 * const result = await withTransactionRetry(async () => {
 *   const nikasiNumber = await generateNikasiNumber(coldStorageId);
 *   return await prisma.$transaction(async (tx) => {
 *     // Use nikasiNumber in transaction
 *   });
 * });
 * ```
 */

/**
 * Retries an entire transaction-generating operation if it fails with P2002 (unique constraint).
 * Automatically retries the entire operation (including ID generation) up to maxRetries times.
 *
 * Use this pattern when:
 * - You generate IDs outside a transaction
 * - The IDs are used inside the transaction
 * - The transaction might fail with P2002 due to ID collision (rare with sequences, but possible with app-level duplicates)
 *
 * @param {Function} operation - Async function that generates IDs and runs the transaction
 * @param {Object} options - Configuration
 * @param {number} options.maxRetries - Maximum retry attempts (default: 3)
 * @param {string} options.operationName - Operation name for logging (default: "Operation")
 * @param {Function} options.onRetry - Optional callback on retry: onRetry(attemptNumber, error)
 * @returns {Promise<*>} - Result of the operation
 * @throws {Error} - If all retries fail
 *
 * @example
 * const result = await withTransactionRetry(
 *   async () => {
 *     const nikasiNumber = await generateNikasiNumber(coldStorageId);
 *     return await prisma.$transaction(async (tx) => {
 *       const nikasi = await tx.nikasiTransaction.create({
 *         data: { nikasiNumber, ... }
 *       });
 *       return nikasi;
 *     });
 *   },
 *   {
 *     maxRetries: 3,
 *     operationName: "Create Nikasi with Invoice",
 *     onRetry: (attempt, error) => console.log(`Retry ${attempt}: ${error.message}`)
 *   }
 * );
 */
export async function withTransactionRetry(operation, options = {}) {
  const { maxRetries = 3, operationName = "Operation", onRetry } = options;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      const isUniqueError = err?.code === "P2002";
      const isLastAttempt = attempt === maxRetries;

      if (isUniqueError && !isLastAttempt) {
        const logMsg = `[P2002 Retry ${attempt}/${maxRetries - 1}] ${operationName}: ${err.meta?.target?.join(", ") || "unknown field"}`;
        console.warn(logMsg);

        if (onRetry) {
          onRetry(attempt, err);
        }

        // Sleep briefly before retry (exponential backoff: 50ms, 100ms, 200ms)
        await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
        continue;
      }

      // Not a unique error, or last attempt — throw
      throw err;
    }
  }

  throw new Error(`${operationName} failed after ${maxRetries} retries`);
}

/**
 * Extracts field names from a P2002 unique constraint error.
 * @param {Error} err - Prisma error
 * @returns {string[]} - Field names that violated the constraint, or empty array
 */
export function getUniqueViolationFields(err) {
  if (err?.code === "P2002" && err?.meta?.target) {
    return Array.isArray(err.meta.target) ? err.meta.target : [err.meta.target];
  }
  return [];
}

/**
 * Log detailed information about a unique constraint violation for debugging.
 * @param {Error} err - Prisma error
 * @param {string} context - Additional context (e.g., "nikasi creation", "voucher posting")
 */
export function logUniqueViolation(err, context = "") {
  const fields = getUniqueViolationFields(err);
  console.error(`[P2002] Unique constraint violation${context ? ` in ${context}` : ""}`);
  console.error(`  Fields: ${fields.join(", ") || "unknown"}`);
  console.error(`  Message: ${err?.message || "unknown"}`);
}

/**
 * Determines if an error is a retryable unique constraint violation.
 * @param {Error} err - Error to check
 * @returns {boolean} - True if this is a P2002 that should trigger a retry
 */
export function isRetryableUniqueViolation(err) {
  return err?.code === "P2002";
}
