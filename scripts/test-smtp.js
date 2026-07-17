const { loadEnvConfig } = require("@next/env");
const nodemailer = require("nodemailer");

loadEnvConfig(process.cwd());

function required(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

async function main() {
  const host = required("SMTP_HOST");
  const port = Number(required("SMTP_PORT"));
  const secure = ["1", "true", "yes"].includes(String(process.env.SMTP_SECURE || "").trim().toLowerCase());
  const requireTls = ["1", "true", "yes"].includes(String(process.env.SMTP_REQUIRE_TLS || "").trim().toLowerCase());
  const rejectUnauthorized = !["0", "false", "no"].includes(String(process.env.SMTP_REJECT_UNAUTHORIZED || "true").trim().toLowerCase());
  const user = required("SMTP_USER");
  const pass = required("SMTP_PASS");
  const fromEmail = required("MAIL_FROM_EMAIL");
  const fromName = String(process.env.MAIL_FROM_NAME || "").trim();
  const replyTo = String(process.env.MAIL_REPLY_TO || "").trim();
  const to = String(process.env.MAIL_TEST_TO || replyTo || fromEmail).trim();

  if (!to) {
    throw new Error("MAIL_TEST_TO, MAIL_REPLY_TO, or MAIL_FROM_EMAIL must be set.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    ...(requireTls ? { requireTLS: true } : {}),
    tls: {
      rejectUnauthorized,
    },
  });

  await transporter.verify();

  const timestamp = new Date().toISOString();
  const info = await transporter.sendMail({
    from: {
      address: fromEmail,
      ...(fromName ? { name: fromName } : {}),
    },
    to,
    subject: `Annsetu SMTP test ${timestamp}`,
    text: [
      "This is a safe SMTP test email from Annsetu.",
      `Sent at: ${timestamp}`,
      `SMTP host: ${host}:${port}`,
      `From: ${fromEmail}`,
      `Reply-To: ${replyTo || "-"}`,
    ].join("\n"),
    html: [
      "<p>This is a safe SMTP test email from <strong>Annsetu</strong>.</p>",
      `<p>Sent at: ${timestamp}</p>`,
      `<p>SMTP host: ${host}:${port}</p>`,
      `<p>From: ${fromEmail}</p>`,
      `<p>Reply-To: ${replyTo || "-"}</p>`,
    ].join(""),
    ...(replyTo ? { replyTo } : {}),
  });

  console.log(`SMTP verification succeeded.`);
  console.log(`Delivered to: ${to}`);
  console.log(`Message ID: ${info.messageId || "-"}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
