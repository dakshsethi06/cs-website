"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import {
    ArrowLeft,
    User,
    MapPin,
    Sprout,
    IndianRupee,
    Building2,
    StickyNote,
    Plus,
    Trash2,
    Save,
    FileText,
    X,
} from "lucide-react";
import entityService from "../services/entityService";
import { indiaLocations, indiaStates } from "../data/indiaLocations";
import OtpVerificationDialog from "@/components/verification/OtpVerificationDialog";

const defaultBank = { bankName: "", branch: "", accountNumber: "", ifsc: "", upi: "" };

export default function AddFarmer() {
    const router = useRouter();
    const t = useTranslations("AddFarmer");
    const tD = useTranslations("DPDP");
    const locale = useLocale();
    const [form, setForm] = useState({
        name: "",
        gender: "",
        fatherName: "",
        phone: "",
        altPhone: "",
        aadhaarNumber: "",
        panNumber: "",
        village: "",
        tehsil: "",
        district: "",
        state: "",
        pinCode: "",
        address: "",
        totalLandAcres: "",
        farmerCategory: "",
        primaryCrop: "",
        estimatedQuantityMt: "",
        isLocalFarmer: true,
        openingBalance: "",
        balanceType: "",
        creditLimit: "",
        interestRate: "",
        paymentDueDays: "",
        autoSmsReminder: false,
        notes: "",
    });
    const [banks, setBanks] = useState([{ ...defaultBank }]);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState("");
    const [showVerificationDialog, setShowVerificationDialog] = useState(false);
    const [verificationSession, setVerificationSession] = useState(null);
    const [consentChecked, setConsentChecked] = useState(false);
    const districtOptions = useMemo(
        () => (form.state ? indiaLocations[form.state] || [] : []),
        [form.state]
    );
    const verifiedToken = verificationSession?.phone === form.phone.trim() ? verificationSession.verificationToken : "";

    const setField = (field, value) => {
        setForm((current) => ({
            ...current,
            [field]: value,
            ...(field === "state" ? { district: "" } : {}),
        }));
    };

    const addBank = () => {
        setBanks((current) => [...current, { ...defaultBank }]);
    };

    const removeBank = (index) => {
        setBanks((current) => current.filter((_, itemIndex) => itemIndex !== index));
    };

    const updateBank = (index, field, value) => {
        setBanks((current) =>
            current.map((bank, itemIndex) =>
                itemIndex === index ? { ...bank, [field]: value } : bank
            )
        );
    };

    const submitFarmer = async (verificationToken) => {
        try {
            setIsSaving(true);
            setError("");
            await entityService.createFarmer({
                ...form,
                name: form.name.trim(),
                gender: form.gender || "",
                phone: form.phone.trim(),
                fatherName: form.fatherName.trim(),
                altPhone: form.altPhone.trim(),
                aadhaarNumber: form.aadhaarNumber.trim(),
                panNumber: form.panNumber.trim(),
                village: form.village.trim(),
                tehsil: form.tehsil.trim(),
                district: form.district.trim(),
                state: form.state.trim(),
                pinCode: form.pinCode.trim(),
                address: form.address.trim(),
                farmerCategory: form.farmerCategory || "",
                primaryCrop: form.primaryCrop || "",
                totalLandAcres: form.totalLandAcres ? Number(form.totalLandAcres) : null,
                estimatedQuantityMt: form.estimatedQuantityMt ? Number(form.estimatedQuantityMt) : null,
                openingBalance: form.openingBalance ? Number(form.openingBalance) : 0,
                balanceType: form.balanceType || null,
                creditLimit: form.creditLimit ? Number(form.creditLimit) : 0,
                interestRate: form.interestRate ? Number(form.interestRate) : 0,
                paymentDueDays: form.paymentDueDays ? Number(form.paymentDueDays) : null,
                notes: form.notes.trim(),
                consentGiven: true,
                consentPurpose: "Farmer Onboarding",
                consentVersion: "v1",
                verificationToken,
                banks,
            });
            setVerificationSession(null);
            router.push("/party");
        } catch (saveError) {
            setVerificationSession(null);
            setError(saveError.message || t("saveErrorDefault"));
        } finally {
            setIsSaving(false);
        }
    };

    const handleSave = async () => {
        if (!form.name.trim() || !form.phone.trim()) {
            setError(t("namePhoneRequired"));
            return;
        }

        if (!consentChecked) {
            setError(tD("requiredError"));
            return;
        }

        if (!verifiedToken) {
            setShowVerificationDialog(true);
            return;
        }

        await submitFarmer(verifiedToken);
    };

    return (
        <>
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>
                    {error}
                </div>
            )}

            <div className="flex items-center justify-between">
                <div className="flex items-center" style={{ gap: 12 }}>
                    <button
                        onClick={() => router.push("/party")}
                        className="flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
                        style={{ width: 36, height: 36 }}
                    >
                        <ArrowLeft className="w-4 h-4 text-gray-600" />
                    </button>
                    <div>
                        <h2 style={{ fontSize: 17 }} className="font-semibold text-gray-900">{t("title")}</h2>
                        <p style={{ fontSize: 12, marginTop: 2 }} className="text-gray-400">
                            Dashboard &gt; {t("breadcrumbParent")} &gt; <span style={{ color: "#2D5A27" }} className="font-medium">{t("breadcrumbCurrent")}</span>
                        </p>
                    </div>
                </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <Card icon={<User className="w-4 h-4" />} title={t("basicInfo")}>
                    <TwoCol>
                        <Input label={t("fullName")} placeholder={t("fullNamePlaceholder")} required value={form.name} onChange={(e) => setField("name", e.target.value)} />
                        <Select label={t("gender")} options={[{ value: "Male", label: t("genderMale") }, { value: "Female", label: t("genderFemale") }, { value: "Other", label: t("genderOther") }]} value={form.gender} onChange={(e) => setField("gender", e.target.value)} />
                        <Input label={t("fatherName")} placeholder={t("fatherNamePlaceholder")} value={form.fatherName} onChange={(e) => setField("fatherName", e.target.value)} />
                        <Input label={t("mobileNumber")} placeholder={t("mobileNumberPlaceholder")} required type="tel" value={form.phone} onChange={(e) => setField("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} />
                        <Input label={t("altMobile")} placeholder={t("altMobilePlaceholder")} type="tel" value={form.altPhone} onChange={(e) => setField("altPhone", e.target.value.replace(/\D/g, "").slice(0, 10))} />
                        <Input label={t("aadhaarNumber")} placeholder={t("aadhaarPlaceholder")} value={form.aadhaarNumber} onChange={(e) => setField("aadhaarNumber", e.target.value.replace(/\D/g, "").slice(0, 12))} />
                        <Input label={t("panNumber")} placeholder={t("panPlaceholder")} value={form.panNumber} onChange={(e) => setField("panNumber", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} />
                    </TwoCol>
                </Card>

                <Card icon={<MapPin className="w-4 h-4" />} title={t("addressDetails")}>
                    <TwoCol>
                        <Input label={t("village")} placeholder={t("villagePlaceholder")} required value={form.village} onChange={(e) => setField("village", e.target.value)} />
                        <Input label={t("tehsil")} placeholder={t("tehsilPlaceholder")} value={form.tehsil} onChange={(e) => setField("tehsil", e.target.value)} />
                        <Select label={t("state")} options={indiaStates} value={form.state} onChange={(e) => setField("state", e.target.value)} placeholder={t("statePlaceholder")} />
                        <Select label={t("district")} options={districtOptions} value={form.district} onChange={(e) => setField("district", e.target.value)} placeholder={form.state ? t("districtPlaceholder") : t("districtPlaceholderFirst")} disabled={!form.state} />
                        <Input label={t("pinCode")} placeholder={t("pinCodePlaceholder")} value={form.pinCode} onChange={(e) => setField("pinCode", e.target.value.replace(/\D/g, "").slice(0, 6))} />
                    </TwoCol>
                    <div style={{ marginTop: 16 }}>
                        <Textarea label={t("fullAddress")} placeholder={t("fullAddressPlaceholder")} value={form.address} onChange={(e) => setField("address", e.target.value)} />
                    </div>
                </Card>

                <Card icon={<Sprout className="w-4 h-4" />} title={t("farmingInfo")}>
                    <TwoCol>
                        <Input label={t("totalLand")} placeholder={t("totalLandPlaceholder")} type="number" value={form.totalLandAcres} onChange={(e) => setField("totalLandAcres", e.target.value)} />
                        <Select label={t("farmerCategory")} options={[{ value: "Small", label: t("categorySmall") }, { value: "Medium", label: t("categoryMedium") }, { value: "Large", label: t("categoryLarge") }]} value={form.farmerCategory} onChange={(e) => setField("farmerCategory", e.target.value)} />
                        <Select label={t("primaryCrop")} options={[{ value: "Potato", label: t("cropPotato") }, { value: "Onion", label: t("cropOnion") }, { value: "Wheat", label: t("cropWheat") }, { value: "Rice", label: t("cropRice") }, { value: "Other", label: t("cropOther") }]} value={form.primaryCrop} onChange={(e) => setField("primaryCrop", e.target.value)} />
                        <Input label={t("estimatedQuantity")} placeholder={t("estimatedQuantityPlaceholder")} type="number" value={form.estimatedQuantityMt} onChange={(e) => setField("estimatedQuantityMt", e.target.value)} />
                    </TwoCol>
                    <Toggle label={t("isLocalFarmer")} checked={form.isLocalFarmer} onChange={(value) => setField("isLocalFarmer", value)} />
                </Card>

                <Card icon={<IndianRupee className="w-4 h-4" />} title={t("financialSetup")}>
                    <TwoCol>
                        <Input label={t("openingBalance")} placeholder={t("openingBalancePlaceholder")} type="number" value={form.openingBalance} onChange={(e) => setField("openingBalance", e.target.value)} />
                        <Select label={t("balanceType")} options={[{ value: "DEBIT", label: t("balanceTypeDebit") }, { value: "CREDIT", label: t("balanceTypeCredit") }]} value={form.balanceType} onChange={(e) => setField("balanceType", e.target.value)} />
                        <Input label={t("creditLimit")} placeholder={t("creditLimitPlaceholder")} type="number" value={form.creditLimit} onChange={(e) => setField("creditLimit", e.target.value)} />
                        <Input label={t("interestRate")} placeholder={t("interestRatePlaceholder")} type="number" value={form.interestRate} onChange={(e) => setField("interestRate", e.target.value)} />
                        <Input label={t("paymentDueDays")} placeholder={t("paymentDueDaysPlaceholder")} type="number" value={form.paymentDueDays} onChange={(e) => setField("paymentDueDays", e.target.value)} />
                    </TwoCol>
                    <Toggle label={t("enableSms")} checked={form.autoSmsReminder} onChange={(value) => setField("autoSmsReminder", value)} />
                </Card>

                <Card icon={<Building2 className="w-4 h-4" />} title={t("bankInfo")}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {banks.map((bank, index) => (
                            <div key={index}>
                                {banks.length > 1 && (
                                    <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
                                        <span style={{ fontSize: 12 }} className="font-medium text-gray-400 uppercase tracking-wider">{t("accountNumberLabel", { index: index + 1 })}</span>
                                        <button
                                            onClick={() => removeBank(index)}
                                            className="flex items-center text-red-500 hover:text-red-600 font-medium transition-colors"
                                            style={{ gap: 4, fontSize: 12 }}
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            {t("remove")}
                                        </button>
                                    </div>
                                )}
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
                                    <Input label={t("bankName")} placeholder={t("bankNamePlaceholder")} value={bank.bankName} onChange={(e) => updateBank(index, "bankName", e.target.value)} />
                                    <Input label={t("branch")} placeholder={t("branchPlaceholder")} value={bank.branch} onChange={(e) => updateBank(index, "branch", e.target.value)} />
                                    <Input label={t("accountNumber")} placeholder={t("accountNumberPlaceholder")} value={bank.accountNumber} onChange={(e) => updateBank(index, "accountNumber", e.target.value)} />
                                    <Input label={t("ifscCode")} placeholder={t("ifscCodePlaceholder")} value={bank.ifsc} onChange={(e) => updateBank(index, "ifsc", e.target.value.toUpperCase())} />
                                    <Input label={t("upiId")} placeholder={t("upiIdPlaceholder")} value={bank.upi} onChange={(e) => updateBank(index, "upi", e.target.value)} />
                                </div>
                                {index < banks.length - 1 && (
                                    <div className="border-b border-dashed border-gray-200" style={{ marginTop: 16 }} />
                                )}
                            </div>
                        ))}
                    </div>
                    <button
                        onClick={addBank}
                        className="flex items-center gap-2 font-medium hover:bg-gray-100 transition-colors"
                        style={{ marginTop: 16, fontSize: 13, color: "#2D5A27", backgroundColor: "#2D5A2710", padding: "9px 16px", borderRadius: 8 }}
                    >
                        <Plus className="w-4 h-4" />
                        {t("addBankAccount")}
                    </button>
                </Card>

                <Card icon={<StickyNote className="w-4 h-4" />} title={t("remarks")}>
                    <Textarea placeholder={t("remarksPlaceholder")} value={form.notes} onChange={(e) => setField("notes", e.target.value)} />
                </Card>

                <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 12, padding: "16px 22px", marginTop: 4 }}>
                    <h4 style={{ fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 6 }}>
                        {locale === "hi" ? "गोपनीयता और शर्तें सहमति" : "Privacy & Terms Consent"}
                    </h4>
                    <p style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.5, marginBottom: 12 }}>
                        {locale === "hi" ? (
                            <>
                                भारत के डिजिटल व्यक्तिगत डेटा संरक्षण (DPDP) अधिनियम, 2023 और सूचना प्रौद्योगिकी अधिनियम, 2000 का अनुपालन करने के लिए, हमें डिजिटल व्यक्तिगत डेटा एकत्र और संसाधित करने के लिए सहमति की आवश्यकता है। कृपया हमारी <Link href="/privacy-policy" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>गोपनीयता नीति</Link> और <Link href="/terms-and-conditions" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>नियम और शर्तें</Link> पढ़ें ताकि यह समझ सकें कि हम व्यक्तिगत डेटा (जैसे बैंक विवरण, पहचान प्रमाण और लेनदेन इतिहास) की सुरक्षा कैसे करते हैं।
                            </>
                        ) : (
                            <>
                                To comply with India's Digital Personal Data Protection (DPDP) Act, 2023 and Information Technology Act, 2000, we require consent to collect and process digital personal data. Please read our <Link href="/privacy-policy" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>Privacy Policy</Link> and <Link href="/terms-and-conditions" style={{ color: "#2563EB", textDecoration: "underline", fontWeight: 700 }}>Terms and Conditions</Link> to understand how we safeguard personal data (such as bank details, identity proofs, and transaction history).
                            </>
                        )}
                    </p>
                    <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
                        <input
                            type="checkbox"
                            checked={consentChecked}
                            onChange={(e) => setConsentChecked(e.target.checked)}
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
                            {" "}<span className="text-red-500">*</span>
                        </span>
                    </label>
                </div>

                <div className="flex items-center justify-end" style={{ gap: 10, paddingTop: 4, paddingBottom: 20 }}>
                    <button
                        onClick={() => router.push("/party")}
                        className="flex items-center justify-center gap-2 border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium transition-colors"
                        style={{ padding: "9px 18px", borderRadius: 8, fontSize: 13 }}
                    >
                        <X className="w-4 h-4" />
                        {t("cancel")}
                    </button>
                    <button
                        className="flex items-center justify-center gap-2 bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100 font-medium transition-colors"
                        style={{ padding: "9px 18px", borderRadius: 8, fontSize: 13 }}
                    >
                        <FileText className="w-4 h-4" />
                        {t("saveDraft")}
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="flex items-center justify-center gap-2 text-white font-medium shadow-sm transition-colors"
                        style={{ padding: "9px 18px", borderRadius: 8, fontSize: 13, backgroundColor: isSaving ? "#6B8F67" : "#2D5A27" }}
                    >
                        <Save className="w-4 h-4" />
                        {isSaving ? t("savingFarmer") : t("saveFarmer")}
                    </button>
                </div>
                </div>
            </div>
            <OtpVerificationDialog
                open={showVerificationDialog}
                phone={form.phone.trim()}
                purpose="FARMER_MOBILE_VERIFICATION"
                title={t("verifyTitle")}
                description={t("verifyDesc")}
                onClose={() => setShowVerificationDialog(false)}
                onVerified={async ({ verificationToken }) => {
                    setVerificationSession({
                        phone: form.phone.trim(),
                        verificationToken,
                    });
                    setShowVerificationDialog(false);
                    await submitFarmer(verificationToken);
                }}
            />
        </>
    );
}

function Card({ icon, title, children }) {
    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="flex items-center border-b border-gray-100" style={{ gap: 10, padding: "14px 22px", backgroundColor: "#FAFAFA" }}>
                <div style={{ color: "#2D5A27" }}>{icon}</div>
                <h3 style={{ fontSize: 14 }} className="font-semibold text-gray-800">{title}</h3>
            </div>
            <div style={{ padding: "20px 22px" }}>{children}</div>
        </div>
    );
}

function TwoCol({ children }) {
    return <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>{children}</div>;
}

function Input({ label, required, placeholder, type = "text", value, onChange }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                {label}
                {required && <span className="text-red-500" style={{ marginLeft: 2 }}>*</span>}
            </label>
            <input
                type={type}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                className="w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27] transition-all"
                style={{ padding: "9px 14px" }}
            />
        </div>
    );
}

function Textarea({ label, placeholder, value, onChange }) {
    return (
        <div>
            {label && (
                <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">{label}</label>
            )}
            <textarea
                rows="3"
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                className="w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 placeholder-gray-400 focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27] focus:outline-none transition-all resize-none"
                style={{ padding: "9px 14px" }}
            />
        </div>
    );
}

function Select({ label, options, value, onChange, placeholder = "Select", disabled = false }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">{label}</label>
            <select
                value={value}
                onChange={onChange}
                disabled={disabled}
                className="w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27] focus:outline-none transition-all"
                style={{ padding: "9px 14px", opacity: disabled ? 0.65 : 1 }}
            >
                <option value="" className="text-gray-400">{placeholder}</option>
                {options.map((opt, i) => {
                    const val = typeof opt === "object" ? opt.value : opt;
                    const lbl = typeof opt === "object" ? opt.label : opt;
                    return <option key={i} value={val}>{lbl}</option>;
                })}
            </select>
        </div>
    );
}

function Toggle({ label, checked, onChange }) {
    return (
        <div className="flex items-center" style={{ gap: 10, marginTop: 16 }}>
            <button
                type="button"
                onClick={() => onChange(!checked)}
                className="relative rounded-full transition-colors"
                style={{ width: 40, height: 24, backgroundColor: checked ? "#2D5A27" : "#D1D5DB" }}
            >
                <span
                    className="absolute bg-white rounded-full shadow transition-transform"
                    style={{ top: 2, left: 2, width: 20, height: 20, transform: checked ? "translateX(16px)" : "translateX(0)" }}
                />
            </button>
            <label style={{ fontSize: 13 }} className="text-gray-700 cursor-pointer" onClick={() => onChange(!checked)}>
                {label}
            </label>
        </div>
    );
}
