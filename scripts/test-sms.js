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
    throw new Error('Set SMS_PROVIDER="twilio" before running the Twilio SMS test.');
  }

  const accountSid = required("TWILIO_ACCOUNT_SID");
  const authToken = required("TWILIO_AUTH_TOKEN");
  const messagingServiceSid = String(process.env.TWILIO_MESSAGING_SERVICE_SID || "").trim();
  const fromNumber = String(process.env.TWILIO_FROM_NUMBER || "").trim();
  const rawTo = required("SMS_TEST_TO");
  const to = toE164PhoneNumber(rawTo);

  if (!to) {
    throw new Error("SMS_TEST_TO must be a valid phone number.");
  }

  if (messagingServiceSid.startsWith("VA")) {
    throw new Error("TWILIO_MESSAGING_SERVICE_SID must be an MG... Messaging Service SID. Use TWILIO_VERIFY_SERVICE_SID for VA... Verify services.");
  }

  if (!messagingServiceSid && !fromNumber) {
    throw new Error("Configure TWILIO_MESSAGING_SERVICE_SID or TWILIO_FROM_NUMBER.");
  }

  const timestamp = new Date().toISOString();
  const body = new URLSearchParams({
    To: to,
    Body: `Annsetu Twilio SMS test at ${timestamp}`,
  });

  if (messagingServiceSid) {
    body.set("MessagingServiceSid", messagingServiceSid);
  } else {
    body.set("From", fromNumber);
  }

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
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
    throw new Error(payload?.message || "Twilio SMS test failed.");
  }

  console.log("Twilio SMS test succeeded.");
  console.log(`Delivered to: ${to}`);
  console.log(`Message SID: ${payload?.sid || "-"}`);
  console.log(`Status: ${payload?.status || "-"}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
