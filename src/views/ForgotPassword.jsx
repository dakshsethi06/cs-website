"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Lock, Smartphone } from "lucide-react";
import OtpVerificationDialog from "@/components/verification/OtpVerificationDialog";
import LanguageSelector from "@/components/layout/LanguageSelector";

export default function ForgotPassword() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [showOtpDialog, setShowOtpDialog] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState("");
  const [isMobileLayout, setIsMobileLayout] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const handleResize = () => {
      setIsMobileLayout(window.innerWidth < 900);
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Clear errors when inputs change
  useEffect(() => {
    setError("");
    setInfo("");
  }, [phone, newPassword, confirmPassword]);

  const handlePhoneChange = (event) => {
    // Only allow digits, max 10
    const digits = event.target.value.replace(/\D/g, "").slice(0, 10);
    setPhone(digits);
  };

  const handleVerifyClick = () => {
    setError("");
    setInfo("");
    if (phone.length !== 10) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }
    setShowOtpDialog(true);
  };

  const handleOtpVerified = async ({ verificationToken: token }) => {
    setVerificationToken(token);
    setIsVerified(true);
    setShowOtpDialog(false);
    setInfo("Phone number verified successfully. Set your new password below.");
  };

  const passwordsMatch = newPassword && confirmPassword && newPassword === confirmPassword;
  const passwordMinLength = newPassword.length >= 8;
  const passwordHasLetter = /[a-zA-Z]/.test(newPassword);
  const passwordHasNumber = /[0-9]/.test(newPassword);
  const passwordValid = passwordMinLength && passwordHasLetter && passwordHasNumber;
  const canSubmit = isVerified && passwordValid && passwordsMatch && !loading;

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;

    setError("");
    setInfo("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phone.trim(),
          password: newPassword,
          verificationToken,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        setInfo(data.message || "Password reset successfully. Redirecting to login...");
        setTimeout(() => {
          router.replace("/login");
        }, 2000);
      } else {
        setError(data.error || "Failed to reset password. Please try again.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const EyeOpen = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );

  const EyeClosed = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );

  return (
    <>
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: isMobileLayout ? "24px 16px" : "40px 24px",
          backgroundColor: "#fffaf0",
          position: "relative",
        }}
      >
        <div style={{ position: "absolute", top: 16, right: 16, zIndex: 50 }}>
          <LanguageSelector />
        </div>
        <div
          style={{
            width: "100%",
            maxWidth: 980,
            display: "grid",
            gridTemplateColumns: isMobileLayout ? "1fr" : "1fr 1fr",
            gap: 0,
            alignItems: "stretch",
          }}
        >
          {/* Left branding panel — identical to Login */}
          <div
            style={{
              background: "#054d1d",
              minHeight: isMobileLayout ? 280 : 462,
              padding: isMobileLayout ? "36px 28px" : "42px 38px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-start",
              position: "relative",
              overflow: "hidden",
              borderRadius: isMobileLayout ? "22px 22px 0 0" : "18px 0 0 18px",
              boxShadow: isMobileLayout ? "none" : "0 4px 10px rgba(0, 0, 0, 0.08)",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: -36,
                right: -22,
                width: isMobileLayout ? 150 : 188,
                height: isMobileLayout ? 150 : 188,
                borderRadius: "50%",
                backgroundColor: "#3c8f57",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: -68,
                bottom: -86,
                width: isMobileLayout ? 200 : 250,
                height: isMobileLayout ? 200 : 250,
                borderRadius: "50%",
                backgroundColor: "#3c8f57",
              }}
            />

            <div style={{ position: "relative", zIndex: 1, maxWidth: 280 }}>
              <div className="flex items-center" style={{ gap: 12, marginBottom: 72 }}>
                <div
                  className="flex items-center justify-center"
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    backgroundColor: "#17c64a",
                    overflow: "hidden",
                  }}
                >
                  <img
                    src="/ann-setu-logo.svg"
                    alt="Ann Setu logo"
                    style={{ width: 35, height: 35, objectFit: "contain" }}
                  />
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#ffffff", letterSpacing: -0.2 }}>Ann Setu</div>
              </div>

              <h2 style={{ fontSize: isMobileLayout ? 34 : 27, fontWeight: 800, color: "#ffffff", lineHeight: 1.1, marginBottom: 0 }}>
                Reset Your<br />Password
              </h2>
            </div>
          </div>

          {/* Right form panel */}
          <div
            style={{
              backgroundColor: "#f8f8f8",
              padding: isMobileLayout ? "32px 24px 26px" : "42px 54px 28px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              borderRadius: isMobileLayout ? "0 0 22px 22px" : "0 18px 18px 0",
              boxShadow: "0 3px 8px rgba(0, 0, 0, 0.14)",
              border: "1px solid rgba(16, 24, 40, 0.06)",
            }}
          >
            <div style={{ maxWidth: 340, width: "100%", margin: "0 auto" }}>
              {/* Back button */}
              <Link
                href="/login"
                className="flex items-center"
                style={{
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 700,
                  color: "#14532D",
                  textDecoration: "none",
                  marginBottom: 18,
                }}
              >
                <ArrowLeft style={{ width: 15, height: 15 }} />
                Back to Login
              </Link>

              <div style={{ marginBottom: 22 }}>
                <h1 style={{ fontSize: 18, fontWeight: 800, color: "#111111", marginBottom: 10, letterSpacing: 0.2 }}>Forgot Password</h1>
                <p style={{ fontSize: 12, color: "#a1a7b4", fontWeight: 600, letterSpacing: 0.2 }}>
                  Verify your registered mobile number to reset your password.
                </p>
              </div>

              {/* Error banner */}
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

              {/* Info banner */}
              {info ? (
                <div
                  className="flex items-center"
                  style={{
                    gap: 8,
                    padding: "10px 12px",
                    marginBottom: 14,
                    borderRadius: 10,
                    backgroundColor: "#ECFDF5",
                    border: "1px solid #A7F3D0",
                  }}
                >
                  <span style={{ fontSize: 13, color: "#059669" }}>{info}</span>
                </div>
              ) : null}

              <form onSubmit={handleResetPassword} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {/* Phone Number field */}
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: "#b0b5c0", display: "block", marginBottom: 8, letterSpacing: 0.2 }}>
                    Registered Mobile Number
                  </label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <div style={{ position: "relative", flex: 1, display: "flex" }}>
                      {/* +91 prefix */}
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                          paddingLeft: 12,
                          paddingRight: 10,
                          fontSize: 14,
                          fontWeight: 700,
                          color: "#6B7280",
                          backgroundColor: isVerified ? "#e0e0e0" : "#e9e9e9",
                          border: "1px solid #d7d9de",
                          borderRight: "none",
                          borderRadius: "8px 0 0 8px",
                          whiteSpace: "nowrap",
                          userSelect: "none",
                        }}
                      >
                        <Smartphone style={{ width: 14, height: 14, color: "#9CA3AF" }} />
                        +91
                      </span>
                      <input
                        id="forgot-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={phone}
                        onChange={handlePhoneChange}
                        placeholder="9000000000"
                        disabled={isVerified}
                        className="w-full focus:outline-none"
                        style={{
                          width: "100%",
                          paddingLeft: 12,
                          paddingRight: 14,
                          paddingTop: 12,
                          paddingBottom: 12,
                          fontSize: 14,
                          fontWeight: 600,
                          border: "1px solid #d7d9de",
                          borderLeft: "none",
                          borderRadius: "0 8px 8px 0",
                          backgroundColor: isVerified ? "#e8e8e8" : "#f2f2f2",
                          color: "#4B5563",
                          boxShadow: "inset 0 1px 1px rgba(0,0,0,0.03)",
                          opacity: isVerified ? 0.7 : 1,
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleVerifyClick}
                      disabled={isVerified}
                      className="flex items-center justify-center"
                      style={{
                        gap: 6,
                        padding: "10px 16px",
                        fontSize: 13,
                        fontWeight: 700,
                        color: isVerified ? "#047857" : "#FFFFFF",
                        backgroundColor: isVerified ? "#D1FAE5" : "#e68612",
                        borderRadius: 8,
                        border: isVerified ? "1px solid #A7F3D0" : "none",
                        cursor: isVerified ? "default" : "pointer",
                        whiteSpace: "nowrap",
                        transition: "all 0.2s ease",
                      }}
                    >
                      {isVerified ? (
                        <>
                          <CheckCircle2 style={{ width: 15, height: 15 }} />
                          Verified
                        </>
                      ) : (
                        "Verify"
                      )}
                    </button>
                  </div>
                </div>

                {/* Progressive disclosure — password fields only after verification */}
                {isVerified ? (
                  <>
                    {/* New Password */}
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 700, color: "#b0b5c0", display: "block", marginBottom: 8, letterSpacing: 0.2 }}>
                        New Password
                      </label>
                      <div style={{ position: "relative" }}>
                        <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)" }}>
                          <Lock style={{ width: 16, height: 16, color: "#9CA3AF" }} />
                        </span>
                        <input
                          id="forgot-new-password"
                          type={showNewPassword ? "text" : "password"}
                          value={newPassword}
                          onChange={(event) => setNewPassword(event.target.value)}
                          placeholder="Enter new password"
                          className="w-full focus:outline-none"
                          style={{
                            width: "100%",
                            paddingLeft: 42,
                            paddingRight: 48,
                            paddingTop: 12,
                            paddingBottom: 12,
                            fontSize: 14,
                            fontWeight: 600,
                            border: "1px solid #d7d9de",
                            borderRadius: 8,
                            backgroundColor: "#f2f2f2",
                            color: "#4B5563",
                            boxShadow: "inset 0 1px 1px rgba(0,0,0,0.03)",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((prev) => !prev)}
                          style={{
                            position: "absolute",
                            right: 12,
                            top: "50%",
                            transform: "translateY(-50%)",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            padding: 2,
                            display: "flex",
                            alignItems: "center",
                          }}
                          tabIndex={-1}
                          aria-label={showNewPassword ? "Hide password" : "Show password"}
                        >
                          {showNewPassword ? <EyeClosed /> : <EyeOpen />}
                        </button>
                      </div>
                      {/* Password strength hints */}
                      {newPassword ? (
                        <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{ fontSize: 11, color: passwordMinLength ? "#047857" : "#9CA3AF" }}>
                            {passwordMinLength ? "✓" : "○"} At least 8 characters
                          </span>
                          <span style={{ fontSize: 11, color: passwordHasLetter ? "#047857" : "#9CA3AF" }}>
                            {passwordHasLetter ? "✓" : "○"} At least one letter
                          </span>
                          <span style={{ fontSize: 11, color: passwordHasNumber ? "#047857" : "#9CA3AF" }}>
                            {passwordHasNumber ? "✓" : "○"} At least one number
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {/* Confirm Password */}
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 700, color: "#b0b5c0", display: "block", marginBottom: 8, letterSpacing: 0.2 }}>
                        Confirm Password
                      </label>
                      <div style={{ position: "relative" }}>
                        <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)" }}>
                          <Lock style={{ width: 16, height: 16, color: "#9CA3AF" }} />
                        </span>
                        <input
                          id="forgot-confirm-password"
                          type={showConfirmPassword ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                          placeholder="Confirm new password"
                          className="w-full focus:outline-none"
                          style={{
                            width: "100%",
                            paddingLeft: 42,
                            paddingRight: 48,
                            paddingTop: 12,
                            paddingBottom: 12,
                            fontSize: 14,
                            fontWeight: 600,
                            border: "1px solid #d7d9de",
                            borderRadius: 8,
                            backgroundColor: "#f2f2f2",
                            color: "#4B5563",
                            boxShadow: "inset 0 1px 1px rgba(0,0,0,0.03)",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          style={{
                            position: "absolute",
                            right: 12,
                            top: "50%",
                            transform: "translateY(-50%)",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            padding: 2,
                            display: "flex",
                            alignItems: "center",
                          }}
                          tabIndex={-1}
                          aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                        >
                          {showConfirmPassword ? <EyeClosed /> : <EyeOpen />}
                        </button>
                      </div>
                      {/* Mismatch indicator */}
                      {confirmPassword && !passwordsMatch ? (
                        <span style={{ fontSize: 11, color: "#DC2626", marginTop: 4, display: "block" }}>
                          Passwords do not match.
                        </span>
                      ) : null}
                      {confirmPassword && passwordsMatch ? (
                        <span style={{ fontSize: 11, color: "#047857", marginTop: 4, display: "block" }}>
                          ✓ Passwords match
                        </span>
                      ) : null}
                    </div>

                    {/* Submit button */}
                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="flex items-center justify-center transition-colors"
                      style={{
                        width: "100%",
                        gap: 8,
                        marginTop: 2,
                        padding: "11px 0",
                        fontSize: 14,
                        fontWeight: 800,
                        color: "#FFFFFF",
                        backgroundColor: canSubmit ? "#e68612" : "#ccc",
                        borderRadius: 8,
                        border: "none",
                        cursor: canSubmit ? "pointer" : "not-allowed",
                        opacity: loading ? 0.7 : 1,
                      }}
                    >
                      {loading ? (
                        <Loader2 className="animate-spin" style={{ width: 18, height: 18 }} />
                      ) : (
                        "Reset Password"
                      )}
                    </button>
                  </>
                ) : null}
              </form>

              <div style={{ marginTop: 14, paddingTop: 8, textAlign: "center" }}>
                <p style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 700 }}>
                  © 2026 PN Annsetu Network Pvt. Ltd.
                </p>
                <div style={{ marginTop: 4, display: "flex", justifyContent: "center", gap: 24, flexWrap: "wrap" }}>
                  <Link href="/privacy-policy" style={{ fontSize: 11, color: "#295e22", textDecoration: "none", fontWeight: 700 }}>Privacy Policy</Link>
                  <Link href="/terms-and-conditions" style={{ fontSize: 11, color: "#295e22", textDecoration: "none", fontWeight: 700 }}>Terms</Link>
                  <a href="#" style={{ fontSize: 11, color: "#295e22", textDecoration: "none", fontWeight: 700 }}>Support</a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <OtpVerificationDialog
        open={showOtpDialog}
        phone={phone.trim()}
        purpose="PASSWORD_RESET"
        title="Verify your mobile number"
        description="We will send a one-time password to your registered mobile number for verification."
        onClose={() => setShowOtpDialog(false)}
        onVerified={handleOtpVerified}
      />
    </>
  );
}
