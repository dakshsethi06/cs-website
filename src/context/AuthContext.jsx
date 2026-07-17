"use client";

import { createContext, useContext, useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Clock3, LogOut } from "lucide-react";
import { useSession, signIn, signOut } from "next-auth/react";

const AuthContext = createContext(null);
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
const WARNING_BEFORE_LOGOUT_MS = 2 * 60 * 1000;
const ACTIVITY_EVENTS = ["mousedown", "mousemove", "keydown", "scroll", "touchstart", "click"];

export function AuthProvider({ children }) {
    const { data: session, status } = useSession();
    const timeoutRef = useRef(null);
    const warningTimeoutRef = useRef(null);
    const countdownIntervalRef = useRef(null);
    const logoutInProgressRef = useRef(false);
    const warningDeadlineRef = useRef(null);
    const [showSessionWarning, setShowSessionWarning] = useState(false);
    const [warningSecondsRemaining, setWarningSecondsRemaining] = useState(WARNING_BEFORE_LOGOUT_MS / 1000);
    
    const loading = status === "loading";
    const user = session?.user
        ? {
            id: session.user.id,
            name: session.user.name,
            email: session.user.email,
            role: session.user.role,
        }
        : null;

    const login = useCallback(async (identifier, password, callbackUrl = "/") => {
        try {
            const result = await signIn("credentials", {
                identifier,
                password,
                redirect: false,
                callbackUrl,
            });

            if (result?.error) {
                return { success: false, message: "Invalid credentials. Please try again." };
            }

            return {
                success: true,
                message: "Login successful",
                redirectTo: result?.url || callbackUrl || "/",
            };
        } catch {
            return { success: false, message: "Login failed. Please try again." };
        }
    }, []);

    const loginWithOtp = useCallback(async (identifier, verificationToken, callbackUrl = "/") => {
        try {
            const result = await signIn("credentials", {
                identifier,
                verificationToken,
                redirect: false,
                callbackUrl,
            });

            if (result?.error) {
                return { success: false, message: "OTP login failed. Please request a new code." };
            }

            return {
                success: true,
                message: "Login successful",
                redirectTo: result?.url || callbackUrl || "/",
            };
        } catch {
            return { success: false, message: "OTP login failed. Please try again." };
        }
    }, []);

    const clearSessionTimers = useCallback(() => {
        if (timeoutRef.current) {
            window.clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }

        if (warningTimeoutRef.current) {
            window.clearTimeout(warningTimeoutRef.current);
            warningTimeoutRef.current = null;
        }

        if (countdownIntervalRef.current) {
            window.clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
        }
    }, []);

    const handleLogout = useCallback(async () => {
        if (logoutInProgressRef.current) {
            return;
        }

        logoutInProgressRef.current = true;
        clearSessionTimers();
        setShowSessionWarning(false);
        await signOut({ callbackUrl: "/login" });
    }, [clearSessionTimers]);

    const handleTimedLogout = useCallback(async () => {
        if (logoutInProgressRef.current) {
            return;
        }

        logoutInProgressRef.current = true;
        clearSessionTimers();
        setShowSessionWarning(false);
        await signOut({ callbackUrl: "/login?reason=session-expired" });
    }, [clearSessionTimers]);

    const startWarningCountdown = useCallback(() => {
        warningDeadlineRef.current = Date.now() + WARNING_BEFORE_LOGOUT_MS;
        setWarningSecondsRemaining(WARNING_BEFORE_LOGOUT_MS / 1000);
        setShowSessionWarning(true);

        if (countdownIntervalRef.current) {
            window.clearInterval(countdownIntervalRef.current);
        }

        countdownIntervalRef.current = window.setInterval(() => {
            const remainingMs = Math.max(0, (warningDeadlineRef.current || 0) - Date.now());
            setWarningSecondsRemaining(Math.ceil(remainingMs / 1000));

            if (remainingMs <= 0 && countdownIntervalRef.current) {
                window.clearInterval(countdownIntervalRef.current);
                countdownIntervalRef.current = null;
            }
        }, 1000);
    }, []);

    const scheduleSessionTimers = useCallback(() => {
        clearSessionTimers();
        setShowSessionWarning(false);
        setWarningSecondsRemaining(WARNING_BEFORE_LOGOUT_MS / 1000);

        warningTimeoutRef.current = window.setTimeout(() => {
            startWarningCountdown();
        }, INACTIVITY_TIMEOUT_MS - WARNING_BEFORE_LOGOUT_MS);

        timeoutRef.current = window.setTimeout(() => {
            handleTimedLogout();
        }, INACTIVITY_TIMEOUT_MS);
    }, [clearSessionTimers, handleTimedLogout, startWarningCountdown]);

    const keepSessionAlive = useCallback(() => {
        if (!logoutInProgressRef.current) {
            scheduleSessionTimers();
        }
    }, [scheduleSessionTimers]);

    useEffect(() => {
        if (!user) {
            logoutInProgressRef.current = false;
            clearSessionTimers();
            setShowSessionWarning(false);
            return undefined;
        }

        const resetTimer = () => {
            if (!logoutInProgressRef.current) {
                scheduleSessionTimers();
            }
        };

        ACTIVITY_EVENTS.forEach((eventName) => {
            window.addEventListener(eventName, resetTimer, { passive: true });
        });

        scheduleSessionTimers();

        return () => {
            clearSessionTimers();

            ACTIVITY_EVENTS.forEach((eventName) => {
                window.removeEventListener(eventName, resetTimer);
            });
        };
    }, [clearSessionTimers, scheduleSessionTimers, user]);

    return (
        <AuthContext.Provider value={{ user, loading, login, loginWithOtp, logout: handleLogout }}>
            {children}
            {showSessionWarning ? (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        backgroundColor: "rgba(15, 23, 42, 0.38)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 20,
                        zIndex: 2000,
                    }}
                >
                    <div
                        className="rounded-xl border bg-white shadow-xl"
                        style={{ width: "100%", maxWidth: 460, padding: 24, borderColor: "#FECACA", boxShadow: "0 32px 80px rgba(15, 23, 42, 0.24)" }}
                    >
                        <div className="flex items-start" style={{ gap: 14, marginBottom: 16 }}>
                            <div className="rounded-2xl flex items-center justify-center" style={{ width: 44, height: 44, backgroundColor: "#FEF2F2", color: "#DC2626" }}>
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>Session expiring soon</h2>
                                <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4, lineHeight: 1.6 }}>
                                    There has been no activity for 28 minutes. You will be logged out automatically in about {Math.max(0, warningSecondsRemaining)} seconds.
                                </p>
                            </div>
                        </div>

                        <div className="rounded-2xl border border-amber-200 bg-amber-50" style={{ padding: 14, marginBottom: 18 }}>
                            <div className="flex items-center" style={{ gap: 8, marginBottom: 6 }}>
                                <Clock3 className="w-4 h-4 text-amber-700" />
                                <span style={{ fontSize: 13, fontWeight: 700, color: "#92400E" }}>Inactivity protection</span>
                            </div>
                            <p style={{ fontSize: 13, color: "#92400E", lineHeight: 1.6 }}>
                                Any interaction will keep the session active. You can also stay signed in explicitly below.
                            </p>
                        </div>

                        <div className="flex justify-end" style={{ gap: 10 }}>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="flex items-center gap-2 rounded-xl border border-red-200 text-red-700 font-medium"
                                style={{ padding: "10px 14px", backgroundColor: "#FFFFFF" }}
                            >
                                <LogOut className="w-4 h-4" />
                                Log Out Now
                            </button>
                            <button
                                type="button"
                                onClick={keepSessionAlive}
                                className="rounded-xl text-white font-medium"
                                style={{ padding: "10px 16px", backgroundColor: "#2D5A27" }}
                            >
                                Stay Signed In
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
    return ctx;
}
