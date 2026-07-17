/**
 * Environment variable validation — run at startup.
 * Fails fast with clear error messages rather than cryptic runtime failures.
 */

const errors = [];

function resolveDatabaseUrl() {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_DATABASE_URL ||
    ""
  ).trim();
}

function require(key, { minLength = 1, hint = "" } = {}) {
  const value = process.env[key];
  if (!value || value.trim().length < minLength) {
    errors.push(
      `Missing or invalid env var: ${key}${hint ? ` — ${hint}` : ""}`
    );
  }
  return value;
}

// Core — app cannot function without these
if (!resolveDatabaseUrl()) {
  errors.push(
    "Missing or invalid env var: DATABASE_URL — PostgreSQL connection string (or POSTGRES_PRISMA_URL / POSTGRES_URL fallback)"
  );
}
require("AUTH_SECRET", {
  minLength: 32,
  hint: "Must be at least 32 chars. Generate: openssl rand -base64 32",
});

// OTP provider: 2factor.in is the only supported OTP transport
// Required in all environments — OTP send/verify will fail at runtime without this
require("TWOFACTOR_API_KEY", {
  minLength: 8,
  hint: "Required for OTP delivery via 2factor.in. Get your key from https://2factor.in",
});
// TWOFACTOR_TEMPLATE_NAME is optional — defaults to "OTP1"

// Email — only required when not using console fallback
const emailProvider = process.env.MAIL_PROVIDER;
if (emailProvider === "smtp") {
  require("SMTP_HOST", { hint: "Required when MAIL_PROVIDER=smtp" });
  require("SMTP_USER", { hint: "Required when MAIL_PROVIDER=smtp" });
  require("SMTP_PASS", { hint: "Required when MAIL_PROVIDER=smtp" });
} else if (emailProvider === "resend") {
  require("RESEND_API_KEY", { hint: "Required when MAIL_PROVIDER=resend" });
} else if (emailProvider === "sendgrid") {
  require("SENDGRID_API_KEY", { hint: "Required when MAIL_PROVIDER=sendgrid" });
}

// PII encryption — required in production for Aadhaar/PAN/bank data protection
if (
  process.env.NODE_ENV === "production" &&
  process.env.NEXT_PHASE !== "phase-production-build"
) {
  require("ENCRYPTION_KEY", {
    minLength: 64,
    hint: "64-char hex string (32 bytes). Generate: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
  });
}

if (errors.length > 0) {
  const isProduction =
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build";

  if (isProduction) {
    console.error("\n❌ Annsetu startup failed — environment variables not configured:\n");
    errors.forEach((err) => console.error(`  • ${err}`));
    console.error("\nCheck your .env file and restart the server.\n");
    throw new Error(
      `Server misconfigured. Fix these env vars:\n${errors.map((e) => `  • ${e}`).join("\n")}`
    );
  } else {
    console.warn("\n⚠️  Annsetu env warnings (non-fatal in dev):");
    errors.forEach((err) => console.warn(`  • ${err}`));
    console.warn("");
  }
}
