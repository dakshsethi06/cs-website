const { loadEnvConfig } = require("@next/env");

loadEnvConfig(process.cwd());

const DEFAULT_COUNTRY_CODE = String(process.env.SMS_DEFAULT_COUNTRY_CODE || "+91").trim();

function required(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

function normalizePhoneNumber(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function toE164PhoneNumber(phone) {
  const normalized = normalizePhoneNumber(phone);

  if (!normalized) {
    return "";
  }

  if (String(phone || "").trim().startsWith("+")) {
    return `+${normalized}`;
  }

  if (String(phone || "").trim().startsWith("00")) {
    return `+${normalized.slice(2)}`;
  }

  if (normalized.length === 10) {
    const countryDigits = DEFAULT_COUNTRY_CODE.replace(/\D/g, "");
    return `+${countryDigits}${normalized}`;
  }

  return `+${normalized}`;
}

async function main() {
  const provider = String(process.env.SMS_PROVIDER || "").trim().toLowerCase();
  if (provider !== "twilio") {
    throw new Error('Set SMS_PROVIDER="twilio" before running the Twilio OTP test.');
  }

  const accountSid = required("TWILIO_ACCOUNT_SID");
  const authToken = required("TWILIO_AUTH_TOKEN");
  const verifyServiceSid = String(process.env.TWILIO_VERIFY_SERVICE_SID || process.env.TWILIO_MESSAGING_SERVICE_SID || "").trim();
  const to = toE164PhoneNumber(required("SMS_TEST_TO"));

  if (!to) {
    throw new Error("SMS_TEST_TO must be a valid phone number.");
  }

  if (!verifyServiceSid) {
    throw new Error("TWILIO_VERIFY_SERVICE_SID is required for the Twilio OTP test.");
  }

  if (!verifyServiceSid.startsWith("VA")) {
    throw new Error("TWILIO_VERIFY_SERVICE_SID must be a VA... Verify Service SID.");
  }

  const body = new URLSearchParams({
    To: to,
    Channel: "sms",
  });

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
  const response = await fetch(
    `https://verify.twilio.com/v2/Services/${verifyServiceSid}/Verifications`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    }
  );

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.message || "Twilio Verify OTP request failed.");
  }

  console.log("Twilio Verify OTP request succeeded.");
  console.log(`Delivered to: ${to}`);
  console.log(`Verification SID: ${payload?.sid || "-"}`);
  console.log(`Status: ${payload?.status || "-"}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
