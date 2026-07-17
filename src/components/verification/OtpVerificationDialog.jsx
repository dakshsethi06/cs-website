"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2, RefreshCw, ShieldCheck, X } from "lucide-react";
import verificationService from "@/services/verificationService";

function formatExpiry(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export default function OtpVerificationDialog({
  open,
  identifier = "",
  phone = "",
  purpose,
  title,
  description,
  requestPayload = null,
  onClose,
  onVerified,
}) {
  const [verificationId, setVerificationId] = useState("");
  const [channel, setChannel] = useState("SMS");
  const [maskedDestination, setMaskedDestination] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [isRequesting, setIsRequesting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const requestOtp = async (resend = false) => {
    const loginIdentifier = String(identifier || "").trim();
    const phoneNumber = String(phone || "").trim();

    if ((!loginIdentifier && !phoneNumber) || !purpose) {
      return;
    }

    try {
      setIsRequesting(true);
      setError("");
      setInfo("");
      const result = await verificationService.requestOtp({
        ...(purpose === "LOGIN" ? { identifier: loginIdentifier } : { phone: phoneNumber }),
        purpose,
        ...(requestPayload ? { payload: requestPayload } : {}),
      });
      setVerificationId(result.verificationId);
      setChannel(result.channel || "SMS");
      setMaskedDestination(result.maskedDestination || "");
      setExpiresAt(result.expiresAt || "");
      setOtpCode("");
      setInfo(resend ? "A new OTP has been sent." : "OTP sent successfully.");
    } catch (requestError) {
      setError(requestError.message || "Unable to send OTP right now.");
    } finally {
      setIsRequesting(false);
    }
  };

  useEffect(() => {
    if (!open) {
      setVerificationId("");
      setChannel("SMS");
      setMaskedDestination("");
      setExpiresAt("");
      setOtpCode("");
      setError("");
      setInfo("");
      setIsRequesting(false);
      setIsConfirming(false);
      return;
    }

    if ((identifier || phone) && purpose) {
      requestOtp(false);
    }
  }, [open, identifier, phone, purpose]);

  const handleConfirm = async () => {
    if (!verificationId) {
      setError("Request OTP before confirming.");
      return;
    }

    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError("Enter the 6-digit OTP.");
      return;
    }

    try {
      setIsConfirming(true);
      setError("");
      setInfo("");
      const result = await verificationService.confirmOtp({
        verificationId,
        ...(purpose === "LOGIN" ? { identifier: String(identifier || "").trim() } : { phone: String(phone || "").trim() }),
        purpose,
        code: otpCode.trim(),
      });
      await onVerified?.({
        identifier: String(identifier || "").trim(),
        phone: String(phone || "").trim(),
        verificationId,
        verificationToken: result.verificationToken,
        expiresAt: result.expiresAt,
        channel: result.channel || channel,
      });
    } catch (confirmError) {
      setError(confirmError.message || "OTP verification failed.");
    } finally {
      setIsConfirming(false);
    }
  };

  if (!open) {
    return null;
  }

  const destinationTypeLabel = channel === "EMAIL" ? "email address" : "mobile number";
  const destinationHelp = expiresAt
    ? `Code valid until ${formatExpiry(expiresAt)}.`
    : `A 6-digit code will be sent to this ${destinationTypeLabel}.`;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        zIndex: 2200,
      }}
    >
      <div
        className="rounded-2xl border bg-white shadow-xl"
        style={{
          width: "100%",
          maxWidth: 460,
          borderColor: "#E5E7EB",
          boxShadow: "0 28px 80px rgba(15, 23, 42, 0.24)",
        }}
      >
        <div className="flex items-start justify-between border-b" style={{ padding: "18px 20px", borderColor: "#E5E7EB" }}>
          <div className="flex items-start" style={{ gap: 12 }}>
            <div
              className="rounded-2xl flex items-center justify-center"
              style={{ width: 44, height: 44, backgroundColor: "#ECFDF5", color: "#166534" }}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>{title}</h2>
              <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4, lineHeight: 1.6 }}>
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-900"
            style={{ padding: 2 }}
            aria-label="Close OTP dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div style={{ padding: "18px 20px" }}>
          {error ? (
            <div
              className="flex items-center"
              style={{
                gap: 8,
                padding: "10px 12px",
                marginBottom: 14,
                borderRadius: 10,
                backgroundColor: "#FEF2F2",
                border: "1px solid #FECACA",
              }}
            >
              <AlertCircle style={{ width: 16, height: 16, color: "#DC2626", flexShrink: 0 }} />
              <span style={{ fontSize: 13, color: "#DC2626" }}>{error}</span>
            </div>
          ) : null}

          {info ? (
            <div
              style={{
                padding: "10px 12px",
                marginBottom: 14,
                borderRadius: 10,
                backgroundColor: "#ECFDF5",
                border: "1px solid #A7F3D0",
                fontSize: 13,
                color: "#047857",
              }}
            >
              {info}
            </div>
          ) : null}

          <div className="rounded-2xl border" style={{ padding: 14, borderColor: "#D1FAE5", backgroundColor: "#F0FDF4", marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: "#166534", fontWeight: 700 }}>OTP destination</div>
            <div style={{ fontSize: 15, color: "#111827", fontWeight: 700, marginTop: 4 }}>{maskedDestination || identifier || phone}</div>
            <div style={{ fontSize: 12, color: "#4B5563", marginTop: 6 }}>{destinationHelp}</div>
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#6B7280", letterSpacing: 0.2 }}>Enter OTP</span>
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={otpCode}
              onChange={(event) => {
                setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              placeholder="000000"
              className="w-full focus:outline-none"
              style={{
                width: "100%",
                padding: "12px 14px",
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: 6,
                border: "1px solid #D1D5DB",
                borderRadius: 10,
                color: "#111827",
                backgroundColor: "#F9FAFB",
              }}
            />
          </label>
        </div>

        <div className="flex items-center justify-between border-t" style={{ padding: "16px 20px", borderColor: "#E5E7EB", gap: 12 }}>
          <button
            type="button"
            onClick={() => requestOtp(true)}
            disabled={isRequesting || isConfirming}
            className="flex items-center gap-2 rounded-xl border border-gray-200 text-gray-700 font-medium"
            style={{ padding: "10px 14px", backgroundColor: "#FFFFFF" }}
          >
            {isRequesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Resend OTP
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isRequesting || isConfirming}
            className="flex items-center gap-2 rounded-xl text-white font-medium"
            style={{ padding: "10px 16px", backgroundColor: "#2D5A27" }}
          >
            {isConfirming ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Verify OTP
          </button>
        </div>
      </div>
    </div>
  );
}
