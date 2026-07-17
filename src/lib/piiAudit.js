import fs from "fs";
import path from "path";

const DEFAULT_LOG_PATH = process.env.PII_AUDIT_LOG_PATH || path.join(process.cwd(), "logs", "pii-access.log");

function ensureLogDirExists(logPath) {
  const dir = path.dirname(logPath);
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (e) {
    // swallow; fallback to console
  }
}

export async function logPiiAccess({ session, subjectId, field, revealed = false, reason = null }) {
  try {
    const logPath = DEFAULT_LOG_PATH;
    ensureLogDirExists(logPath);
    const entry = {
      timestamp: new Date().toISOString(),
      userId: session?.user?.id || null,
      userRole: session?.user?.role || null,
      subjectId: subjectId || null,
      field: field || null,
      revealed: Boolean(revealed),
      reason: reason || null,
    };
    const line = JSON.stringify(entry) + "\n";
    fs.appendFile(logPath, line, (err) => {
      if (err) {
        // not fatal — log to console as fallback
        /* eslint-disable no-console */
        console.warn("Failed to write PII audit log:", err?.message || err);
        /* eslint-enable no-console */
      }
    });
  } catch (err) {
    /* eslint-disable no-console */
    console.warn("PII audit logging failure", err?.message || err);
    /* eslint-enable no-console */
  }
}

export default logPiiAccess;
