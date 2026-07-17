"use client";

import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

function CompanySettingsSection({ icon: Icon, title, subtitle, children }) {
  return (
    <section className="rounded-xl border shadow-sm" style={{ padding: 24, backgroundColor: "#FFFFFF", borderColor: "#D9E2EC", boxShadow: "0 18px 36px rgba(15, 23, 42, 0.07)" }}>
      <div className="flex items-start" style={{ gap: 12, marginBottom: 18 }}>
        <div className="rounded-2xl flex items-center justify-center" style={{ width: 42, height: 42, background: "linear-gradient(135deg, #E0F2FE 0%, #F8FAFC 100%)" }}>
          <Icon className="w-5 h-5" style={{ color: "#0F4C81" }} />
        </div>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>{title}</h2>
          {subtitle ? <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>{subtitle}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export default function CompanySettings() {
  const { user } = useAuth();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <section
        className="rounded-xl overflow-hidden"
        style={{
          padding: 28,
          background: "linear-gradient(135deg, #0F172A 0%, #12314C 50%, #1B5B76 100%)",
          color: "#F8FAFC",
          boxShadow: "0 24px 48px rgba(15, 23, 42, 0.18)",
        }}
      >
        <div className="inline-flex items-center rounded-full" style={{ gap: 8, padding: "7px 12px", backgroundColor: "rgba(255,255,255,0.12)", marginBottom: 18, fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
          <ShieldCheck className="w-4 h-4" />
          Company Console Settings
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15 }}>Session Security</h1>
        <p style={{ fontSize: 14, color: "rgba(248,250,252,0.72)", marginTop: 8, maxWidth: 720 }}>
          Manage active company-admin access and security policies for the Annsetu admin console.
        </p>
      </section>

      <CompanySettingsSection icon={ShieldCheck} title="Active Company Session" subtitle="Current signed-in account for the company administration console.">
        <div className="rounded-2xl border border-gray-200 bg-[#F8FAFC]" style={{ padding: 18 }}>
          <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 6 }}>Signed in as</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>{user?.name || "Current User"}</div>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>{user?.email || "No email available"}</div>
          <div style={{ fontSize: 12, color: "#6B7280", marginTop: 10 }}>
            Role: {String(user?.role || "").replace(/_/g, " ")}
          </div>
        </div>
      </CompanySettingsSection>

      <CompanySettingsSection icon={ShieldCheck} title="Access Scope" subtitle="Company-admin access remains isolated from cold storage operations.">
        <div className="rounded-2xl border border-gray-200 bg-[#F8FAFC]" style={{ padding: 18 }}>
          <p style={{ fontSize: 14, color: "#475467", lineHeight: 1.7 }}>
            This console is reserved for Annsetu company administration workflows such as cold storage onboarding, approval, and partner network management.
          </p>
        </div>
      </CompanySettingsSection>
    </div>
  );
}