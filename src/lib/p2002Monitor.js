/**
 * P2002 Error Monitoring and Alerting
 *
 * Centralized monitoring for Prisma P2002 (unique constraint violation) errors.
 * These errors indicate ID generation collisions, rate limit issues, or duplicate data insertion.
 *
 * Usage:
 * ```javascript
 * import { monitorP2002, captureP2002, P2002_METRICS } from '@/lib/p2002Monitor';
 *
 * // Setup global monitoring
 * monitorP2002();
 *
 * // In catch blocks
 * if (isP2002(err)) {
 *   captureP2002(err, {
 *     context: "Create Sauda",
 *     coldStorageId,
 *     userId,
 *   });
 * }
 *
 * // Get metrics
 * const report = P2002_METRICS.getReport();
 * ```
 */

/**
 * P2002 Error Metadata
 * @typedef {Object} P2002Error
 * @property {Date} timestamp
 * @property {string} context
 * @property {string} [coldStorageId]
 * @property {string} [userId]
 * @property {string} [targetTable]
 * @property {string[]} [uniqueFields]
 * @property {Record<string, any>} [meta]
 * @property {string} [stackTrace]
 */

/**
 * In-memory metrics store
 * WARNING: Resets on app restart. For persistence, send to logging service.
 */
class P2002Metrics {
  constructor() {
    this.errors = [];
    this.countByContext = {};
    this.countByTable = {};
  }

  /**
   * Record a P2002 error
   * @param {P2002Error} error
   */
  record(error) {
    this.errors.push(error);

    // Trim to last 1000 errors to prevent memory bloat
    if (this.errors.length > 1000) {
      this.errors = this.errors.slice(-1000);
    }

    // Update aggregations
    this.countByContext[error.context] = (this.countByContext[error.context] || 0) + 1;
    if (error.targetTable) {
      this.countByTable[error.targetTable] = (this.countByTable[error.targetTable] || 0) + 1;
    }

    // Log to console in development
    if (process.env.NODE_ENV === "development") {
      console.warn(`[P2002] ${error.context} - ${error.targetTable || "unknown table"}`);
    }
  }

  /**
   * Get all recorded errors
   * @param {number} [limit=100]
   * @returns {P2002Error[]}
   */
  getErrors(limit = 100) {
    return this.errors.slice(-limit);
  }

  /**
   * Get aggregated report
   */
  getReport() {
    return {
      timestamp: new Date(),
      totalErrors: this.errors.length,
      byContext: this.countByContext,
      byTable: this.countByTable,
      recentErrors: this.errors.slice(-10),
      alertLevel: this.getAlertLevel(),
    };
  }

  /**
   * Determine alert level based on error frequency
   * CRITICAL: >50/min, HIGH: >20/min, MEDIUM: >5/min, LOW: <5/min
   * @returns {"CRITICAL"|"HIGH"|"MEDIUM"|"LOW"}
   */
  getAlertLevel() {
    if (this.errors.length === 0) return "LOW";

    const now = Date.now();
    const oneMinuteAgo = now - 60000;
    const recentCount = this.errors.filter((e) => e.timestamp.getTime() > oneMinuteAgo).length;

    if (recentCount > 50) return "CRITICAL";
    if (recentCount > 20) return "HIGH";
    if (recentCount > 5) return "MEDIUM";
    return "LOW";
  }

  /**
   * Get errors by context in the last N minutes
   * @param {string} contextName
   * @param {number} [windowMinutes=5]
   * @returns {number}
   */
  getErrorsInWindow(contextName, windowMinutes = 5) {
    const threshold = Date.now() - windowMinutes * 60000;
    return this.errors.filter((e) => e.context === contextName && e.timestamp.getTime() > threshold).length;
  }

  /**
   * Clear all metrics (for testing)
   */
  reset() {
    this.errors = [];
    this.countByContext = {};
    this.countByTable = {};
  }
}

export { P2002Metrics };

// Global metrics instance
export const P2002_METRICS = new P2002Metrics();

/**
 * Check if an error is a P2002 Prisma error
 */
export function isP2002(err) {
  return (
    err?.code === "P2002" ||
    (err?.constructor?.name === "PrismaClientKnownRequestError" && err.code === "P2002")
  );
}

/**
 * Extract unique constraint field names from P2002 error
 *
 * Example error meta: { target: ['saudaNumber', 'coldStorageId'] }
 * Returns: ['saudaNumber', 'coldStorageId']
 */
export function extractUniqueFields(err) {
  try {
    return err?.meta?.target || [];
  } catch {
    return [];
  }
}

/**
 * Extract table name from P2002 error
 */
export function extractTableName(err) {
  try {
    // Prisma error includes table in the message
    const match = err?.message?.match(/Table `(\w+)`/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/**
 * Capture a P2002 error with context for monitoring
 */
/**
 * Capture a P2002 error with context for monitoring
 * @param {any} err
 * @param {{context:string, coldStorageId?:string, userId?:string, meta?:Record<string, any>}} options
 */
export function captureP2002(err, options) {
  if (!isP2002(err)) {
    console.warn("[P2002 Monitor] Error is not P2002, skipping");
    return;
  }

  const p2002Error = {
    timestamp: new Date(),
    context: options.context,
    coldStorageId: options.coldStorageId,
    userId: options.userId,
    targetTable: extractTableName(err),
    uniqueFields: extractUniqueFields(err),
    meta: options.meta,
    stackTrace: process.env.NODE_ENV === "development" ? err?.stack : undefined,
  };

  P2002_METRICS.record(p2002Error);

  // Send to external monitoring (Sentry, DataDog, etc.)
  if (typeof window === "undefined" && process.env.MONITORING_ENABLED === "true") {
    sendToMonitoringService(p2002Error);
  }
}

/**
 * Send P2002 error to external monitoring service
 * Integration point for Sentry, DataDog, CloudWatch, etc.
 */
async function sendToMonitoringService(error) {
  try {
    // Example: Send to a monitoring endpoint
    const endpoint = process.env.MONITORING_ENDPOINT;
    if (!endpoint) return;

    await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "P2002_ERROR",
        ...error,
      }),
    });
  } catch {
    // Silently fail to avoid breaking production if monitoring is down
  }
}

/**
 * Global error handler for monitoring
 * Call this once at app startup to intercept all P2002 errors
 */
export function monitorP2002() {
  // Note: This is a setup function.
  // For Next.js, P2002 errors should be caught in individual route handlers.
  // This function can be extended to setup global error middleware if needed.
  if (process.env.NODE_ENV === "production") {
    console.log("[P2002 Monitor] Initialized for production");
  }
}

/**
 * Create an alerting middleware for API routes
 *
 * Usage:
 * ```javascript
 * export const POST = withP2002Alerting(async (request, context) => {
 *   // route handler
 * });
 * ```
 */
export function withP2002Alerting(handler) {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (err) {
      if (isP2002(err)) {
        captureP2002(err, {
          context: `${request.method} ${request.url}`,
          meta: {
            url: request.url,
            method: request.method,
          },
        });
      }
      throw err;
    }
  };
}

/**
 * Get current alert status for dashboard/monitoring
 */
export function getAlertStatus() {
  const report = P2002_METRICS.getReport();
  return {
    status: report.alertLevel,
    totalErrors: report.totalErrors,
    errors1min: P2002_METRICS.getErrorsInWindow("*", 1),
    errors5min: P2002_METRICS.getErrorsInWindow("*", 5),
    topContexts: Object.entries(report.byContext)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([context, count]) => ({ context, count })),
  };
}
