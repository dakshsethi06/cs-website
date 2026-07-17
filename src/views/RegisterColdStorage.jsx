"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Building2, CheckCircle2, ChevronDown, Loader2, MapPin, ShieldCheck } from "lucide-react";
import entityService from "../services/entityService";
import { indiaLocations, indiaStates } from "../data/indiaLocations";
import OtpVerificationDialog from "@/components/verification/OtpVerificationDialog";
import LanguageSelector from "@/components/layout/LanguageSelector";
import { useTranslations, useLocale } from "next-intl";

const initialForm = {
  legalName: "",
  displayName: "",
  contactPerson: "",
  phone: "",
  email: "",
  city: "",
  district: "",
  state: "",
  address: "",
  capacityQtl: "",
  roomCount: "",
  licenseNumber: "",
  gstNumber: "",
  reviewNotes: "",
};

function FieldLabel({ children, required }) {
  return (
    <label style={{ display: "block" }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: "#B0B5C0", display: "block", marginBottom: 8, letterSpacing: 0.2 }}>
        {children}
        {required ? <span style={{ color: "#DC2626", marginLeft: 4 }}>*</span> : null}
      </span>
    </label>
  );
}

function SectionBlock({ title, description, children }) {
  return (
    <div
      style={{
        border: "1px solid #E5E7EB",
        borderRadius: 14,
        backgroundColor: "#FFFFFF",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 14,
      }}
    >
      <div>
        <div style={{ fontSize: 14, fontWeight: 800, color: "#111111", marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: 12, color: "#9CA3AF", fontWeight: 600, lineHeight: 1.5 }}>{description}</div>
      </div>
      {children}
    </div>
  );
}

function InputField({ error, style, ...props }) {
  return (
    <input
      {...props}
      className="w-full focus:outline-none"
      style={{
        boxSizing: "border-box",
        width: "100%",
        paddingLeft: 14,
        paddingRight: 14,
        paddingTop: 12,
        paddingBottom: 12,
        fontSize: 14,
        fontWeight: 600,
        border: `1px solid ${error ? "#FCA5A5" : "#D7D9DE"}`,
        borderRadius: 8,
        backgroundColor: "#F2F2F2",
        color: "#4B5563",
        boxShadow: "inset 0 1px 1px rgba(0,0,0,0.03)",
        ...style,
      }}
    />
  );
}

function SelectField({ error, children, style, ...props }) {
  return (
    <select
      {...props}
      className="w-full focus:outline-none"
      style={{
        boxSizing: "border-box",
        width: "100%",
        paddingLeft: 14,
        paddingRight: 14,
        paddingTop: 12,
        paddingBottom: 12,
        fontSize: 14,
        fontWeight: 600,
        border: `1px solid ${error ? "#FCA5A5" : "#D7D9DE"}`,
        borderRadius: 8,
        backgroundColor: "#F2F2F2",
        color: "#4B5563",
        boxShadow: "inset 0 1px 1px rgba(0,0,0,0.03)",
        ...style,
      }}
    >
      {children}
    </select>
  );
}

function TextAreaField({ error, style, ...props }) {
  return (
    <textarea
      {...props}
      className="w-full focus:outline-none"
      style={{
        boxSizing: "border-box",
        width: "100%",
        paddingLeft: 14,
        paddingRight: 14,
        paddingTop: 12,
        paddingBottom: 12,
        fontSize: 14,
        fontWeight: 600,
        border: `1px solid ${error ? "#FCA5A5" : "#D7D9DE"}`,
        borderRadius: 8,
        backgroundColor: "#F2F2F2",
        color: "#4B5563",
        boxShadow: "inset 0 1px 1px rgba(0,0,0,0.03)",
        resize: "vertical",
        ...style,
      }}
    />
  );
}

function FieldError({ children }) {
  if (!children) {
    return null;
  }

  return <div style={{ fontSize: 12, color: "#DC2626", marginTop: 6 }}>{children}</div>;
}

function revealStyle(isVisible, distance = 18) {
  return {
    opacity: isVisible ? 1 : 0,
    transform: isVisible ? "translateY(0)" : `translateY(${distance}px)`,
    transition: "opacity 280ms ease, transform 320ms ease",
  };
}

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function stageProgress(progress, start, end) {
  if (end <= start) {
    return progress >= end ? 1 : 0;
  }

  return clamp((progress - start) / (end - start));
}

export default function RegisterColdStorage() {
  const router = useRouter();
  const t = useTranslations("DPDP");
  const locale = useLocale();
  const [form, setForm] = useState(initialForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formState, setFormState] = useState({ saving: false, error: "", success: "" });
  const [consentChecked, setConsentChecked] = useState(false);
  const [isMobileLayout, setIsMobileLayout] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showVerificationDialog, setShowVerificationDialog] = useState(false);
  const [verificationSession, setVerificationSession] = useState(null);
  const desktopPanelWidth = "min(44vw, 520px)";
  const verifiedToken = verificationSession?.phone === form.phone.trim() ? verificationSession.verificationToken : "";

  const districtOptions = useMemo(() => (form.state ? indiaLocations[form.state] || [] : []), [form.state]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const handleResize = () => {
      setIsMobileLayout(window.innerWidth < 960);
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const handleScroll = () => {
      const root = document.documentElement;
      const scrollable = Math.max(root.scrollHeight - window.innerHeight, 1);
      const nextProgress = Math.min(1, Math.max(0, window.scrollY / scrollable));
      setScrollProgress(nextProgress);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const introShift = scrollProgress * 18;
  const introOpacity = 1 - Math.min(scrollProgress * 0.18, 0.14);
  const progressionShift = scrollProgress * 52;
  const submitStepProgress = stageProgress(scrollProgress, 0, 0.08);
  const firstArrowProgress = stageProgress(scrollProgress, 0.12, 0.24);
  const reviewStepProgress = stageProgress(scrollProgress, 0.24, 0.42);
  const secondArrowProgress = stageProgress(scrollProgress, 0.42, 0.58);
  const approveStepProgress = stageProgress(scrollProgress, 0.58, 0.82);

  const setField = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "state" ? { district: "" } : {}),
    }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
    setFormState((current) => ({ ...current, error: "" }));
  };

  const validateForm = () => {
    const nextErrors = {};

    if (!form.legalName.trim()) nextErrors.legalName = "Legal company name is required.";
    if (!form.displayName.trim()) nextErrors.displayName = "Display name is required.";
    if (!form.contactPerson.trim()) nextErrors.contactPerson = "Primary contact person is required.";
    if (!/^\d{10}$/.test(form.phone.trim())) nextErrors.phone = "Enter a valid 10-digit phone number.";
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) nextErrors.email = "Enter a valid email address.";
    if (!form.city.trim()) nextErrors.city = "City is required.";
    if (!form.state.trim()) nextErrors.state = "State is required.";
    if (!form.district.trim()) nextErrors.district = "District is required.";
    if (!form.address.trim()) nextErrors.address = "Address is required.";
    if (!form.roomCount || Number(form.roomCount) <= 0) nextErrors.roomCount = "Number of rooms must be greater than 0.";
    if (!form.capacityQtl || Number(form.capacityQtl) <= 0) nextErrors.capacityQtl = "Packet capacity must be greater than 0.";
    if (!consentChecked) nextErrors.consent = t("requiredError");

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submitRegistration = async (verificationToken) => {
    try {
      setFormState({ saving: true, error: "", success: "" });
      await entityService.createCompanyColdStorage({
        legalName: form.legalName.trim(),
        displayName: form.displayName.trim(),
        contactPerson: form.contactPerson.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        city: form.city.trim(),
        district: form.district.trim(),
        state: form.state.trim(),
        address: form.address.trim(),
        capacityQtl: Number(form.capacityQtl || 0),
        roomCount: Number(form.roomCount || 0),
        licenseNumber: form.licenseNumber.trim(),
        gstNumber: form.gstNumber.trim(),
        reviewNotes: form.reviewNotes.trim(),
        verificationToken,
        consentGiven: true,
        consentPurpose: "Cold Storage Onboarding",
        consentVersion: "v1",
      });
      setForm(initialForm);
      setFieldErrors({});
      setVerificationSession(null);
      setFormState({ saving: false, error: "", success: "Registration request submitted successfully." });
      router.push("/login?registered=1");
    } catch (saveError) {
      setVerificationSession(null);
      setFormState({ saving: false, error: saveError.message || "Unable to submit registration request.", success: "" });
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validateForm()) {
      return;
    }

    if (!verifiedToken) {
      setShowVerificationDialog(true);
      return;
    }

    await submitRegistration(verifiedToken);
  };

  return (
    <>
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: isMobileLayout ? "center" : "flex-start",
          justifyContent: "center",
          padding: 0,
          backgroundColor: "#F8F8F8",
          overflowX: "hidden",
        }}
      >
        <div
          style={{
            boxSizing: "border-box",
            width: "100%",
            maxWidth: "100%",
            minHeight: "100vh",
            position: "relative",
          }}
        >
          <div style={{ position: "absolute", top: 16, right: 16, zIndex: 50 }}>
            <LanguageSelector />
          </div>
          <div
            style={{
              boxSizing: "border-box",
              position: isMobileLayout ? "relative" : "fixed",
              top: 0,
              left: 0,
              width: isMobileLayout ? "100%" : desktopPanelWidth,
              background: "#054D1D",
              minHeight: isMobileLayout ? 300 : "100vh",
              padding: isMobileLayout ? "34px 28px" : "42px 38px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              overflow: "hidden",
              borderRadius: 0,
              boxShadow: "none",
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
                backgroundColor: "#3C8F57",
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
                backgroundColor: "#3C8F57",
              }}
            />

            <div style={{ position: "relative", zIndex: 1, maxWidth: 320, transform: `translateY(-${introShift}px)`, opacity: introOpacity, transition: "transform 120ms linear, opacity 120ms linear", paddingBottom: 28 }}>
              <div className="flex items-center" style={{ gap: 12, marginBottom: 32 }}>
                <div
                  className="flex items-center justify-center"
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    backgroundColor: "#17C64A",
                    overflow: "hidden",
                  }}
                >
                  <img src="/ann-setu-logo.svg" alt="Annsetu logo" style={{ width: 35, height: 35, objectFit: "contain" }} />
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#FFFFFF", letterSpacing: -0.2 }}>Annsetu</div>
              </div>

              <div className="inline-flex items-center" style={{ gap: 8, padding: "8px 12px", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.12)", color: "#E8F5EC", fontSize: 12, fontWeight: 700, letterSpacing: 0.3, marginBottom: 14 }}>
                <ShieldCheck className="w-4 h-4" />
                New Facility Onboarding
              </div>

              <h1 style={{ fontSize: isMobileLayout ? 34 : 30, fontWeight: 800, color: "#FFFFFF", lineHeight: 1.08, marginBottom: 16 }}>
                Register your cold storage with Annsetu
              </h1>
              <p style={{ fontSize: 14, color: "rgba(255,255,255,0.78)", lineHeight: 1.7, maxWidth: 320 }}>
                Submit your facility details once. The company admin team reviews the request and approves your cold storage before account activation.
              </p>
            </div>

            <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: 14, marginTop: 10, transform: `translateY(-${progressionShift}px)`, transition: "transform 120ms linear" }}>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.68)", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>
                Scroll Progression
              </div>

              <div style={{ display: "flex", gap: 16, alignItems: "stretch", padding: "18px 18px 20px", borderRadius: 18, backgroundColor: "rgba(255,255,255,0.10)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(6px)" }}>
                <div style={{ width: 34, display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 999, backgroundColor: `rgba(255,255,255,${0.16 + submitStepProgress * 0.12})`, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, boxShadow: submitStepProgress > 0.45 ? "0 0 0 8px rgba(255,255,255,0.05)" : "none", transition: "background-color 120ms linear, box-shadow 120ms linear" }}>1</div>
                  <div style={{ width: 2, height: 42, marginTop: 8, borderRadius: 999, background: `linear-gradient(180deg, rgba(255,255,255,0.8) 0%, rgba(255,255,255,${0.16 + firstArrowProgress * 0.6}) ${Math.max(firstArrowProgress * 100, 6)}%, rgba(255,255,255,0.08) 100%)`, transition: "background 120ms linear" }} />
                  <ChevronDown className="w-4 h-4" style={{ marginTop: -2, color: `rgba(255,255,255,${0.18 + firstArrowProgress * 0.64})`, transform: `translateY(${(1 - firstArrowProgress) * -8}px)`, transition: "color 120ms linear, transform 120ms linear" }} />
                  <div style={{ width: 2, height: 42, marginTop: 6, borderRadius: 999, background: `linear-gradient(180deg, rgba(255,255,255,0.8) 0%, rgba(255,255,255,${0.12 + secondArrowProgress * 0.62}) ${Math.max(secondArrowProgress * 100, 6)}%, rgba(255,255,255,0.08) 100%)`, transition: "background 120ms linear" }} />
                  <ChevronDown className="w-4 h-4" style={{ marginTop: -2, color: `rgba(255,255,255,${0.18 + secondArrowProgress * 0.64})`, transform: `translateY(${(1 - secondArrowProgress) * -8}px)`, transition: "color 120ms linear, transform 120ms linear" }} />
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 22, flex: 1 }}>
                  <div style={{ transform: `translateX(${(1 - submitStepProgress) * -12}px)`, opacity: 0.72 + submitStepProgress * 0.28, transition: "transform 120ms linear, opacity 120ms linear" }}>
                    <div style={{ fontSize: 21, fontWeight: 800, color: "#FFFFFF", marginBottom: 6 }}>Submit</div>
                    <div style={{ fontSize: 13, lineHeight: 1.6, color: "rgba(255,255,255,0.74)" }}>Cold storage details are submitted into the onboarding queue.</div>
                  </div>

                  <div style={{ transform: `translateX(${(1 - reviewStepProgress) * -16}px)`, opacity: 0.18 + reviewStepProgress * 0.82, transition: "transform 120ms linear, opacity 120ms linear" }}>
                    <div style={{ fontSize: 21, fontWeight: 800, color: "#FFFFFF", marginBottom: 6 }}>Review</div>
                    <div style={{ fontSize: 13, lineHeight: 1.6, color: "rgba(255,255,255,0.74)" }}>Company admin verifies identity, location, and packet capacity.</div>
                  </div>

                  <div style={{ transform: `translateX(${(1 - approveStepProgress) * -16}px)`, opacity: 0.18 + approveStepProgress * 0.82, transition: "transform 120ms linear, opacity 120ms linear" }}>
                    <div style={{ fontSize: 21, fontWeight: 800, color: "#FFFFFF", marginBottom: 6 }}>Approve</div>
                    <div style={{ fontSize: 13, lineHeight: 1.6, color: "rgba(255,255,255,0.74)" }}>The facility is approved and becomes ready for account setup and login.</div>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: 12, marginTop: 28 }}>
              <div style={{ padding: "16px 18px", borderRadius: 16, backgroundColor: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", marginBottom: 6 }}>Transition Hint</div>
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.74)", lineHeight: 1.6 }}>
                  As you scroll the form, the left-side onboarding flow progresses from submit to review and then approval.
                </div>
              </div>

              <Link href="/login" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#FFFFFF", textDecoration: "none", fontSize: 13, fontWeight: 700 }}>
                <ArrowLeft className="w-4 h-4" />
                Back to login
              </Link>
            </div>
          </div>

          <div
            style={{
              boxSizing: "border-box",
              backgroundColor: "#F8F8F8",
              width: isMobileLayout ? "100%" : `calc(100% - ${desktopPanelWidth})`,
              marginLeft: isMobileLayout ? 0 : desktopPanelWidth,
              minHeight: "100vh",
              padding: isMobileLayout ? "32px 24px 28px" : "42px 40px 30px",
              display: "flex",
              flexDirection: "column",
              justifyContent: isMobileLayout ? "center" : "flex-start",
              borderRadius: 0,
              boxShadow: "none",
              border: "none",
            }}
          >
            <div style={{ width: "100%", maxWidth: 620, margin: "0 auto" }}>
              <div style={{ marginBottom: 24 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800, color: "#111111", marginBottom: 10, letterSpacing: 0.2 }}>Cold storage registration</h2>
                <p style={{ fontSize: 12, color: "#A1A7B4", fontWeight: 600, letterSpacing: 0.2, lineHeight: 1.6 }}>
                  Fill in the facility details below. Your request will be sent to the Annsetu company team for approval.
                </p>
              </div>

              {formState.error ? (
                <div className="flex items-center" style={{ gap: 8, padding: "10px 12px", marginBottom: 14, borderRadius: 10, backgroundColor: "#FEF2F2", border: "1px solid #FECACA" }}>
                  <AlertCircle style={{ width: 16, height: 16, color: "#DC2626", flexShrink: 0 }} />
                  <span style={{ fontSize: 13, color: "#DC2626" }}>{formState.error}</span>
                </div>
              ) : null}

              <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <SectionBlock title="Business identity" description="Registered company and operating contact details.">
                  <div style={{ display: "grid", gridTemplateColumns: isMobileLayout ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                    <div>
                      <FieldLabel required>Legal Company Name</FieldLabel>
                      <InputField value={form.legalName} onChange={(event) => setField("legalName", event.target.value)} placeholder="e.g. Shivansh Cold Chain Pvt Ltd" error={fieldErrors.legalName} />
                      <FieldError>{fieldErrors.legalName}</FieldError>
                    </div>
                    <div>
                      <FieldLabel required>Display Name</FieldLabel>
                      <InputField value={form.displayName} onChange={(event) => setField("displayName", event.target.value)} placeholder="e.g. Shivansh Cold Storage" error={fieldErrors.displayName} />
                      <FieldError>{fieldErrors.displayName}</FieldError>
                    </div>
                    <div>
                      <FieldLabel required>Primary Contact Person</FieldLabel>
                      <InputField value={form.contactPerson} onChange={(event) => setField("contactPerson", event.target.value)} placeholder="Owner or operations head" error={fieldErrors.contactPerson} />
                      <FieldError>{fieldErrors.contactPerson}</FieldError>
                    </div>
                    <div>
                      <FieldLabel required>Phone</FieldLabel>
                      <div style={{ position: "relative" }}>
                        <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: "#A4ABB7", fontWeight: 700 }}>+91</span>
                        <InputField value={form.phone} onChange={(event) => setField("phone", event.target.value.replace(/[^0-9]/g, ""))} placeholder="10-digit mobile" maxLength={10} inputMode="numeric" error={fieldErrors.phone} style={{ paddingLeft: 50 }} />
                      </div>
                      <FieldError>{fieldErrors.phone}</FieldError>
                    </div>
                    <div style={{ gridColumn: isMobileLayout ? "auto" : "1 / -1" }}>
                      <FieldLabel>Email</FieldLabel>
                      <InputField type="email" value={form.email} onChange={(event) => setField("email", event.target.value)} placeholder="team@storage.com" error={fieldErrors.email} />
                      <FieldError>{fieldErrors.email}</FieldError>
                    </div>
                  </div>
                </SectionBlock>

                <SectionBlock title="Location" description="Used for verification and facility mapping inside the network.">
                  <div style={{ display: "grid", gridTemplateColumns: isMobileLayout ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                    <div>
                      <FieldLabel required>City</FieldLabel>
                      <InputField value={form.city} onChange={(event) => setField("city", event.target.value)} placeholder="City" error={fieldErrors.city} />
                      <FieldError>{fieldErrors.city}</FieldError>
                    </div>
                    <div>
                      <FieldLabel required>State</FieldLabel>
                      <SelectField value={form.state} onChange={(event) => setField("state", event.target.value)} error={fieldErrors.state}>
                        <option value="">Select state</option>
                        {indiaStates.map((state) => (
                          <option key={state} value={state}>{state}</option>
                        ))}
                      </SelectField>
                      <FieldError>{fieldErrors.state}</FieldError>
                    </div>
                    <div>
                      <FieldLabel required>District</FieldLabel>
                      <SelectField value={form.district} onChange={(event) => setField("district", event.target.value)} disabled={!form.state} error={fieldErrors.district} style={{ opacity: form.state ? 1 : 0.7 }}>
                        <option value="">{form.state ? "Select district" : "Select state first"}</option>
                        {districtOptions.map((district) => (
                          <option key={district} value={district}>{district}</option>
                        ))}
                      </SelectField>
                      <FieldError>{fieldErrors.district}</FieldError>
                    </div>
                    <div style={{ gridColumn: isMobileLayout ? "auto" : "1 / -1" }}>
                      <FieldLabel required>Full Address</FieldLabel>
                      <TextAreaField rows={3} value={form.address} onChange={(event) => setField("address", event.target.value)} placeholder="Full facility address" error={fieldErrors.address} />
                      <FieldError>{fieldErrors.address}</FieldError>
                    </div>
                  </div>
                </SectionBlock>

                <SectionBlock title="Capacity and compliance" description="Operational packet capacity plus optional license and GST details.">
                  <div style={{ display: "grid", gridTemplateColumns: isMobileLayout ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                    <div>
                      <FieldLabel required>Capacity (Packets)</FieldLabel>
                      <InputField type="number" min="1" step="1" value={form.capacityQtl} onChange={(event) => setField("capacityQtl", event.target.value)} placeholder="Total packet capacity" error={fieldErrors.capacityQtl} />
                      <FieldError>{fieldErrors.capacityQtl}</FieldError>
                    </div>
                    <div>
                      <FieldLabel required>Room Count</FieldLabel>
                      <InputField type="number" min="1" step="1" value={form.roomCount} onChange={(event) => setField("roomCount", event.target.value)} placeholder="No. of rooms" error={fieldErrors.roomCount} />
                      <FieldError>{fieldErrors.roomCount}</FieldError>
                    </div>
                    <div>
                      <FieldLabel>License Number</FieldLabel>
                      <InputField value={form.licenseNumber} onChange={(event) => setField("licenseNumber", event.target.value)} placeholder="License number" />
                    </div>
                    <div>
                      <FieldLabel>GST Number</FieldLabel>
                      <InputField value={form.gstNumber} onChange={(event) => setField("gstNumber", event.target.value.toUpperCase())} placeholder="GSTIN" />
                    </div>
                    <div style={{ gridColumn: isMobileLayout ? "auto" : "1 / -1" }}>
                      <FieldLabel>Additional Notes</FieldLabel>
                      <TextAreaField rows={3} value={form.reviewNotes} onChange={(event) => setField("reviewNotes", event.target.value)} placeholder="Any onboarding note for the Annsetu review team" />
                    </div>
                    
                    <div style={{ gridColumn: isMobileLayout ? "auto" : "1 / -1", marginTop: 8 }}>
                      <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 10, padding: 14 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 6 }}>
                          {locale === "hi" ? "गोपनीयता और शर्तें सहमति" : "Privacy & Terms Consent"}
                        </div>
                        <div style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.5, marginBottom: 12 }}>
                          {locale === "hi" ? (
                            <>
                              भारत के डिजिटल व्यक्तिगत डेटा संरक्षण (DPDP) अधिनियम, 2023 और सूचना प्रौद्योगिकी अधिनियम, 2000 का अनुपालन करने के लिए, हमें डिजिटल व्यक्तिगत डेटा एकत्र और संसाधित करने के लिए सहमति की आवश्यकता है। कृपया हमारी <Link href="/privacy-policy" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>गोपनीयता नीति</Link> और <Link href="/terms-and-conditions" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>नियम और शर्तें</Link> पढ़ें ताकि यह समझ सकें कि हम व्यक्तिगत डेटा (जैसे बैंक विवरण, पहचान प्रमाण और लेनदेन इतिहास) की सुरक्षा कैसे करते हैं।
                            </>
                          ) : (
                            <>
                              To comply with India's Digital Personal Data Protection (DPDP) Act, 2023 and Information Technology Act, 2000, we require consent to collect and process digital personal data. Please read our <Link href="/privacy-policy" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>Privacy Policy</Link> and <Link href="/terms-and-conditions" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>Terms and Conditions</Link> to understand how we safeguard personal data (such as bank details, identity proofs, and transaction history).
                            </>
                          )}
                        </div>
                        <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={consentChecked}
                            onChange={(e) => {
                              setConsentChecked(e.target.checked);
                              setFieldErrors((current) => ({ ...current, consent: "" }));
                            }}
                            style={{ marginTop: 3, cursor: "pointer" }}
                          />
                          <span style={{ fontSize: 13, fontWeight: 600, color: "#4B5563", lineHeight: 1.4 }}>
                            {locale === "hi" ? (
                              <>
                                मैं <Link href="/terms-and-conditions" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>नियम और शर्तें</Link> से सहमत हूं और <Link href="/privacy-policy" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>गोपनीयता नीति</Link> के अनुसार व्यक्तिगत डेटा के प्रसंस्करण के लिए अपनी सहमति देता हूं।
                              </>
                            ) : (
                              <>
                                I agree to the <Link href="/terms-and-conditions" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>Terms and Conditions</Link> and consent to the processing of personal data in accordance with the <Link href="/privacy-policy" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>Privacy Policy</Link>.
                              </>
                            )}
                            {" "}<span style={{ color: "#DC2626" }}>*</span>
                          </span>
                        </label>
                        {fieldErrors.consent && (
                          <div style={{ fontSize: 12, color: "#DC2626", marginTop: 6 }}>{fieldErrors.consent}</div>
                        )}
                      </div>
                    </div>
                  </div>
                </SectionBlock>

                <div style={{ display: "flex", flexDirection: isMobileLayout ? "column" : "row", justifyContent: "space-between", alignItems: isMobileLayout ? "stretch" : "center", gap: 12, marginTop: 4 }}>
                  <div style={{ fontSize: 12, color: "#9CA3AF", fontWeight: 600, lineHeight: 1.7, maxWidth: 420 }}>
                    After submission, the request appears in the company admin approval queue. You can return to login after the cold storage is approved.
                  </div>
                  <button
                    type="submit"
                    disabled={formState.saving}
                    className="flex items-center justify-center transition-colors"
                    style={{
                      minWidth: isMobileLayout ? "100%" : 240,
                      gap: 8,
                      padding: "12px 18px",
                      fontSize: 14,
                      fontWeight: 800,
                      color: "#FFFFFF",
                      backgroundColor: "#E68612",
                      borderRadius: 8,
                      border: "none",
                      cursor: formState.saving ? "not-allowed" : "pointer",
                      opacity: formState.saving ? 0.7 : 1,
                    }}
                    onMouseEnter={(event) => {
                      if (!formState.saving) {
                        event.currentTarget.style.backgroundColor = "#CF770D";
                      }
                    }}
                    onMouseLeave={(event) => {
                      if (!formState.saving) {
                        event.currentTarget.style.backgroundColor = "#E68612";
                      }
                    }}
                  >
                    {formState.saving ? <Loader2 className="animate-spin" style={{ width: 18, height: 18 }} /> : null}
                    {formState.saving ? "Submitting..." : "Submit Registration Request"}
                  </button>
                </div>
              </form>

              <div style={{ marginTop: 14, paddingTop: 8, textAlign: "center" }}>
                <p style={{ fontSize: 12, color: "#6B7280", fontWeight: 600 }}>
                  Already have access?{" "}
                  <Link href="/login" style={{ color: "#295E22", textDecoration: "none", fontWeight: 800 }}>
                    Go to login
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      <OtpVerificationDialog
        open={showVerificationDialog}
        phone={form.phone.trim()}
        purpose="REGISTRATION"
        title="Verify registration mobile"
        description="We will send an OTP to the primary contact number before submitting the cold storage registration."
        onClose={() => setShowVerificationDialog(false)}
        onVerified={async ({ verificationToken }) => {
          setVerificationSession({
            phone: form.phone.trim(),
            verificationToken,
          });
          setShowVerificationDialog(false);
          await submitRegistration(verificationToken);
        }}
      />
    </>
  );
}
