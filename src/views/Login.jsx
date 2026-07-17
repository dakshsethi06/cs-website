"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useAuth } from "@/context/AuthContext";
import { AlertCircle, Loader2, Mail, Smartphone, Lock, KeyRound } from "lucide-react";
import OtpVerificationDialog from "@/components/verification/OtpVerificationDialog";
import LanguageSelector from "@/components/layout/LanguageSelector";

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function isPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

function isValidIdentifier(value) {
  return isEmail(value) || isPhone(value);
}

function getIdentifierLabel(value) {
  return isEmail(value) ? "Email address" : "Mobile number";
}

function normalizeCallbackUrl(rawValue) {
  const value = String(rawValue || "").trim();
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function navigateAfterAuth(target, router) {
  const safeTarget = normalizeCallbackUrl(target);

  if (typeof window !== "undefined") {
    // Use full-page navigation in production-like environments to make sure
    // middleware sees the freshly issued auth cookie immediately.
    if (window.location.hostname !== "localhost") {
      window.location.assign(safeTarget);
      return;
    }
  }

  router.replace(safeTarget);
}

export default function Login() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const { login, loginWithOtp, user } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loginMode, setLoginMode] = useState("password"); // "password" or "otp"
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [showOtpDialog, setShowOtpDialog] = useState(false);
  const [isMobileLayout, setIsMobileLayout] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (user) {
      router.replace(user.role === "COMPANY_ADMIN" ? "/company-admin" : "/");
    }
  }, [user, router]);

  const getCallbackUrl = () => {
    if (typeof window === "undefined") {
      return "/";
    }
    const params = new URLSearchParams(window.location.search);
    return normalizeCallbackUrl(params.get("callbackUrl"));
  };

  // If waitingForSession and NOW have a session, redirect
  useEffect(() => {
    if (isRedirecting && status === "authenticated" && session?.user) {
      console.log("[LOGIN] Session authenticated, redirecting to:", session.user.role === "COMPANY_ADMIN" ? "/company-admin" : "/");
      setIsRedirecting(false);
      router.replace(session.user.role === "COMPANY_ADMIN" ? "/company-admin" : "/");
    }
  }, [isRedirecting, status, session, router]);

  useEffect(() => {
    setError("");
    setInfo("");
  }, [identifier, password]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get("reason") === "session-expired") {
      setInfo("Session expired due to 30 minutes of inactivity. Please sign in again.");
      return;
    }

    if (params.get("registered") === "1") {
      setInfo("Registration request submitted. Ann Setu company admin will review and approve your cold storage.");
    }
  }, []);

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

  // Password login handler
  const handlePasswordLogin = async () => {
    setError("");
    setInfo("");

    if (!isValidIdentifier(identifier)) {
      setError("Enter a valid email address or mobile number.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    try {
      setLoading(true);
      const callbackUrl = getCallbackUrl();
      const result = await login(identifier.trim(), password, callbackUrl);
      if (result.success) {
        const redirectTarget = normalizeCallbackUrl(result.redirectTo || callbackUrl || "/");
        setInfo("Authenticated, redirecting...");
        setIsRedirecting(false);
        navigateAfterAuth(redirectTarget, router);
      } else {
        setError(result.message || "Invalid credentials. Please try again.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // OTP login handler — opens OTP dialog
  const handleOtpLogin = () => {
    setError("");
    setInfo("");

    if (!isValidIdentifier(identifier)) {
      setError("Enter a valid email address or mobile number.");
      return;
    }

    setShowOtpDialog(true);
  };

  const handleOtpVerified = async ({ verificationToken }) => {
    try {
      setLoading(true);
      setError("");
      setInfo("");
      const callbackUrl = getCallbackUrl();
      const result = await loginWithOtp(identifier.trim(), verificationToken, callbackUrl);
      if (result.success) {
        setShowOtpDialog(false);
        const redirectTarget = normalizeCallbackUrl(result.redirectTo || callbackUrl || "/");
        setInfo("Authenticated via OTP, redirecting...");
        setIsRedirecting(false);
        navigateAfterAuth(redirectTarget, router);
      } else {
        setError(result.message || "OTP login failed");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    if (loginMode === "password") {
      handlePasswordLogin();
    } else {
      handleOtpLogin();
    }
  };

  const toggleLoginMode = () => {
    setError("");
    setInfo("");
    setPassword("");
    setLoginMode((prev) => (prev === "password" ? "otp" : "password"));
  };

  const inputLabel = getIdentifierLabel(identifier);
  const inputIcon = isEmail(identifier) ? <Mail style={{ width: 16, height: 16, color: "#9CA3AF" }} /> : <Smartphone style={{ width: 16, height: 16, color: "#9CA3AF" }} />;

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
                Smart Cold Storage<br />Management
              </h2>
            </div>
          </div>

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
              <div style={{ marginBottom: 22 }}>
                <h1 style={{ fontSize: 18, fontWeight: 800, color: "#111111", marginBottom: 10, letterSpacing: 0.2 }}>Welcome back</h1>
                <p style={{ fontSize: 12, color: "#a1a7b4", fontWeight: 600, letterSpacing: 0.2 }}>
                  {loginMode === "password"
                    ? "Sign in with your password to continue"
                    : "Sign in using OTP with your registered email address or mobile number"}
                </p>
              </div>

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

              <form
                onSubmit={handleFormSubmit}
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
                {/* Identifier field — always visible */}
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: "#b0b5c0", display: "block", marginBottom: 8, letterSpacing: 0.2 }}>
                    Email Address or Mobile Number
                  </label>
                  <div style={{ position: "relative" }}>
                    <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)" }}>
                      {inputIcon}
                    </span>
                    <input
                      id="login-identifier"
                      type="text"
                      value={identifier}
                      onChange={(event) => setIdentifier(event.target.value)}
                      placeholder="name@annsetu.in or 9000000000"
                      className="w-full focus:outline-none"
                      style={{
                        width: "100%",
                        paddingLeft: 42,
                        paddingRight: 14,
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
                  </div>
                </div>

                {/* Password field — only in password mode */}
                {loginMode === "password" ? (
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "#b0b5c0", display: "block", marginBottom: 8, letterSpacing: 0.2 }}>
                      Password
                    </label>
                    <div style={{ position: "relative" }}>
                      <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)" }}>
                        <Lock style={{ width: 16, height: 16, color: "#9CA3AF" }} />
                      </span>
                      <input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Enter your password"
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
                        onClick={() => setShowPassword((prev) => !prev)}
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
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                            <line x1="1" y1="1" x2="23" y2="23" />
                          </svg>
                        ) : (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>

                    {/* Forgot Password link */}
                    <div style={{ textAlign: "right", marginTop: 6 }}>
                      <Link
                        href="/forgot-password"
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: "#e68612",
                          textDecoration: "none",
                        }}
                      >
                        Forgot Password?
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p style={{ fontSize: 11, color: "#9CA3AF", marginTop: 0 }}>
                    OTP will be sent to your registered {inputLabel.toLowerCase()}.
                  </p>
                )}

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center justify-center transition-colors"
                  style={{
                    width: "100%",
                    gap: 8,
                    marginTop: 2,
                    padding: "11px 0",
                    fontSize: 14,
                    fontWeight: 800,
                    color: "#FFFFFF",
                    backgroundColor: "#e68612",
                    borderRadius: 8,
                    border: "none",
                    cursor: loading ? "not-allowed" : "pointer",
                    opacity: loading ? 0.7 : 1,
                  }}
                >
                  {loading ? (
                    <Loader2 className="animate-spin" style={{ width: 18, height: 18 }} />
                  ) : loginMode === "password" ? (
                    "Sign In"
                  ) : (
                    "Continue with OTP"
                  )}
                </button>
              </form>

              {/* Toggle login mode */}
              <div style={{ marginTop: 14, textAlign: "center" }}>
                <button
                  type="button"
                  onClick={toggleLoginMode}
                  className="flex items-center justify-center"
                  style={{
                    width: "100%",
                    gap: 8,
                    padding: "10px 0",
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#14532D",
                    backgroundColor: "transparent",
                    border: "1px solid #d7d9de",
                    borderRadius: 8,
                    cursor: "pointer",
                    transition: "background-color 0.15s ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#f0f0f0")}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                >
                  {loginMode === "password" ? (
                    <>
                      <KeyRound style={{ width: 15, height: 15 }} />
                      Use OTP instead
                    </>
                  ) : (
                    <>
                      <Lock style={{ width: 15, height: 15 }} />
                      Use Password instead
                    </>
                  )}
                </button>
              </div>

              <div style={{ marginTop: 14, textAlign: "center" }}>
                <p style={{ fontSize: 13, color: "#6B7280" }}>
                  Don&apos;t have an account?{" "}
                  <Link href="/register" style={{ color: "#14532D", fontWeight: 700, textDecoration: "none" }}>
                    Register
                  </Link>
                </p>
                <p style={{ fontSize: 11, color: "#9CA3AF", marginTop: 6 }}>
                  New cold storages can submit a registration request for company approval.
                </p>
              </div>

              <div style={{ marginTop: 6, paddingTop: 8, textAlign: "center" }}>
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
        identifier={identifier.trim()}
        purpose="LOGIN"
        title="Sign in with OTP"
        description="We will send a one-time password to your registered email address or mobile number."
        onClose={() => setShowOtpDialog(false)}
        onVerified={handleOtpVerified}
      />
    </>
  );
}
