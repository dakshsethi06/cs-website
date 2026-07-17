import crypto from "crypto";

const supportedProviders = new Set(["smtp", "resend", "sendgrid", "console", "disabled"]);

export function normalizeEmailAddress(email) {
  return String(email || "").trim().toLowerCase();
}

export function maskEmailAddress(email) {
  const normalized = normalizeEmailAddress(email);
  const [localPart = "", domain = ""] = normalized.split("@");

  if (!localPart || !domain) {
    return normalized;
  }

  const visibleLocal = localPart.slice(0, Math.min(2, localPart.length));
  return `${visibleLocal}${"*".repeat(Math.max(0, localPart.length - visibleLocal.length))}@${domain}`;
}

export function getMailProvider() {
  const provider = String(process.env.MAIL_PROVIDER || "console").trim().toLowerCase();
  return supportedProviders.has(provider) ? provider : "console";
}

function getDefaultFromEmail() {
  return String(
    process.env.MAIL_FROM_EMAIL
      || process.env.RESEND_FROM_EMAIL
      || process.env.SMTP_USER
      || process.env.SENDGRID_FROM_EMAIL
      || ""
  ).trim();
}

function getDefaultFromName() {
  return String(process.env.MAIL_FROM_NAME || "").trim();
}

function formatFromAddress(email, name = "") {
  if (!email) {
    return "";
  }

  return name ? `${name} <${email}>` : email;
}

async function sendMailViaSmtp({ to, subject, text, html }) {
  const host = String(process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || "").trim()
    ? ["1", "true", "yes"].includes(String(process.env.SMTP_SECURE).trim().toLowerCase())
    : port === 465;
  const requireTls = ["1", "true", "yes"].includes(String(process.env.SMTP_REQUIRE_TLS || "").trim().toLowerCase());
  const rejectUnauthorized = !["0", "false", "no"].includes(String(process.env.SMTP_REJECT_UNAUTHORIZED || "true").trim().toLowerCase());
  const user = String(process.env.SMTP_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || "").trim();
  const fromEmail = getDefaultFromEmail();
  const fromName = getDefaultFromName();
  const replyTo = String(process.env.MAIL_REPLY_TO || "").trim();

  if (!host || !port || !fromEmail) {
    return {
      success: false,
      provider: "smtp",
      error: "SMTP_HOST, SMTP_PORT, and MAIL_FROM_EMAIL are required.",
    };
  }

  try {
    const { default: nodemailer } = await import("nodemailer");
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user || pass ? { auth: { user, pass } } : {}),
      ...(requireTls ? { requireTLS: true } : {}),
      tls: {
        rejectUnauthorized,
      },
    });

    const info = await transporter.sendMail({
      from: {
        address: fromEmail,
        ...(fromName ? { name: fromName } : {}),
      },
      to,
      subject,
      text,
      ...(html ? { html } : {}),
      ...(replyTo ? { replyTo } : {}),
    });

    return {
      success: true,
      provider: "smtp",
      providerMessageId: info.messageId || null,
    };
  } catch (error) {
    return {
      success: false,
      provider: "smtp",
      error: error instanceof Error ? error.message : "SMTP delivery failed.",
    };
  }
}

async function sendMailViaResend({ to, subject, text, html }) {
  const apiKey = String(process.env.RESEND_API_KEY || "").trim();
  const fromEmail = getDefaultFromEmail();
  const fromName = getDefaultFromName();
  const from = formatFromAddress(fromEmail, fromName);

  if (!apiKey || !from) {
    return {
      success: false,
      provider: "resend",
      error: "RESEND_API_KEY and MAIL_FROM_EMAIL are required.",
    };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        ...(html ? { html } : {}),
      }),
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        success: false,
        provider: "resend",
        error: payload?.message || payload?.error || "Resend delivery failed.",
      };
    }

    return {
      success: true,
      provider: "resend",
      providerMessageId: payload?.id || null,
    };
  } catch (error) {
    return {
      success: false,
      provider: "resend",
      error: error instanceof Error ? error.message : "Resend delivery failed.",
    };
  }
}

async function sendMailViaSendGrid({ to, subject, text, html }) {
  const apiKey = String(process.env.SENDGRID_API_KEY || "").trim();
  const fromEmail = getDefaultFromEmail();
  const fromName = getDefaultFromName();

  if (!apiKey || !fromEmail) {
    return {
      success: false,
      provider: "sendgrid",
      error: "SENDGRID_API_KEY and MAIL_FROM_EMAIL are required.",
    };
  }

  try {
    const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: {
          email: fromEmail,
          ...(fromName ? { name: fromName } : {}),
        },
        subject,
        content: [
          ...(text ? [{ type: "text/plain", value: text }] : []),
          ...(html ? [{ type: "text/html", value: html }] : []),
        ],
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      return {
        success: false,
        provider: "sendgrid",
        error: payload?.errors?.[0]?.message || "SendGrid delivery failed.",
      };
    }

    return {
      success: true,
      provider: "sendgrid",
      providerMessageId: response.headers.get("x-message-id") || null,
    };
  } catch (error) {
    return {
      success: false,
      provider: "sendgrid",
      error: error instanceof Error ? error.message : "SendGrid delivery failed.",
    };
  }
}

export async function sendMail({ to, subject, text, html = "" }) {
  const normalizedEmail = normalizeEmailAddress(to);
  const provider = getMailProvider();

  if (!normalizedEmail || !subject || (!text && !html)) {
    return {
      success: false,
      provider,
      error: "Email, subject, and text or html content are required.",
    };
  }

  if (provider === "disabled") {
    return {
      success: false,
      provider,
      error: "Mail provider is disabled.",
    };
  }

  if (provider === "smtp") {
    return sendMailViaSmtp({ to: normalizedEmail, subject, text, html });
  }

  if (provider === "resend") {
    return sendMailViaResend({ to: normalizedEmail, subject, text, html });
  }

  if (provider === "sendgrid") {
    return sendMailViaSendGrid({ to: normalizedEmail, subject, text, html });
  }

  const providerMessageId = `mock-${crypto.randomUUID()}`;
  if (process.env.NODE_ENV === "production") {
    console.warn("[MAIL] ⚠️ Console mail provider active in production — emails are NOT being delivered. Set MAIL_PROVIDER to smtp/resend/sendgrid.");
  }
  console.log(`[MAIL:${provider}] ${normalizedEmail} :: ${subject}`);

  return {
    success: true,
    provider,
    providerMessageId,
  };
}
