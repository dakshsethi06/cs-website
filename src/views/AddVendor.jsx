"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import {
    ArrowLeft,
    Store,
    MapPin,
    Building2,
    IndianRupee,
    StickyNote,
    Plus,
    Trash2,
    Save,
    X,
} from "lucide-react";
import entityService from "../services/entityService";
import { contractorServiceOptions } from "../data/contractorServices";
import { indiaLocations, indiaStates } from "../data/indiaLocations";

const defaultBank = { bankName: "", branch: "", accountNumber: "", ifsc: "", upi: "" };

export default function AddVendor() {
    const router = useRouter();
    const t = useTranslations("AddVendor");
    const tD = useTranslations("DPDP");
    const locale = useLocale();
    const [form, setForm] = useState({
        name: "",
        contactPerson: "",
        gender: "",
        phone: "",
        email: "",
        altPhone: "",
        gstNumber: "",
        panNumber: "",
        city: "",
        district: "",
        state: "",
        pinCode: "",
        address: "",
        vendorType: "",
        vendorSubtype: "",
        contractorService: "",
        serviceChargePerPacket: "",
        primaryCommodity: "",
        creditLimit: "",
        paymentTerms: "",
        notes: "",
    });
    const [banks, setBanks] = useState([{ ...defaultBank }]);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState("");
    const [consentChecked, setConsentChecked] = useState(false);
    const districtOptions = useMemo(
        () => (form.state ? indiaLocations[form.state] || [] : []),
        [form.state]
    );

    const setField = (field, value) => {
        setForm((current) => ({
            ...current,
            [field]: value,
            ...(field === "state" ? { district: "" } : {}),
            ...(field === "vendorSubtype" && value !== "Contractor"
                ? { contractorService: "", serviceChargePerPacket: "" }
                : {}),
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

    const handleSave = async () => {
        if (!form.name.trim() || !form.phone.trim()) {
            setError(t("namePhoneRequired"));
            return;
        }
        if (!consentChecked) {
            setError(tD("requiredError"));
            return;
        }

        if (form.vendorSubtype === "Contractor" && !form.contractorService) {
            setError(t("contractorServiceRequired"));
            return;
        }

        try {
            setIsSaving(true);
            setError("");
            await entityService.createVendor({
                ...form,
                name: form.name.trim(),
                gender: form.gender || "",
                phone: form.phone.trim(),
                contactPerson: form.contactPerson.trim(),
                email: form.email.trim(),
                altPhone: form.altPhone.trim(),
                gstNumber: form.gstNumber.trim(),
                panNumber: form.panNumber.trim(),
                city: form.city.trim(),
                district: form.district.trim(),
                state: form.state.trim(),
                pinCode: form.pinCode.trim(),
                address: form.address.trim(),
                vendorType: form.vendorType || "",
                vendorSubtype: form.vendorSubtype || "",
                contractorService: form.vendorSubtype === "Contractor" ? form.contractorService || "" : "",
                serviceChargePerPacket: form.vendorSubtype === "Contractor" ? (form.serviceChargePerPacket ? Number(form.serviceChargePerPacket) : 0) : 0,
                primaryCommodity: form.primaryCommodity || "",
                paymentTerms: form.paymentTerms || "",
                notes: form.notes.trim(),
                consentGiven: true,
                consentPurpose: "Vendor Onboarding",
                consentVersion: "v1",
                creditLimit: form.creditLimit ? Number(form.creditLimit) : 0,
                banks,
            });
            router.push("/party");
        } catch (saveError) {
            setError(saveError.message || t("saveErrorDefault"));
        } finally {
            setIsSaving(false);
        }
    };

    return (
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
                            Dashboard &gt; {t("breadcrumbParent")} &gt; <span style={{ color: "#2563EB" }} className="font-medium">{t("breadcrumbCurrent")}</span>
                        </p>
                    </div>
                </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <Card icon={<Store className="w-4 h-4" />} title={t("vendorInfo")}>
                    <TwoCol>
                        <Input label={t("name")} placeholder={t("namePlaceholder")} required value={form.name} onChange={(e) => setField("name", e.target.value)} />
                        <Input label={t("contactPerson")} placeholder={t("contactPersonPlaceholder")} value={form.contactPerson} onChange={(e) => setField("contactPerson", e.target.value)} />
                        <Select label={t("gender")} options={[{ value: "Male", label: t("genderMale") }, { value: "Female", label: t("genderFemale") }, { value: "Other", label: t("genderOther") }]} value={form.gender} onChange={(e) => setField("gender", e.target.value)} />
                        <Input label={t("mobileNumber")} placeholder={t("mobileNumberPlaceholder")} required type="tel" value={form.phone} onChange={(e) => setField("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} />
                        <Input label={t("mailId")} placeholder={t("mailIdPlaceholder")} type="email" value={form.email} onChange={(e) => setField("email", e.target.value.replace(/\s/g, ""))} />
                        <Input label={t("altMobile")} placeholder={t("altMobilePlaceholder")} type="tel" value={form.altPhone} onChange={(e) => setField("altPhone", e.target.value.replace(/\D/g, "").slice(0, 10))} />
                        <Input label={t("gstNumber")} placeholder={t("gstNumberPlaceholder")} value={form.gstNumber} onChange={(e) => setField("gstNumber", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15))} />
                        <Input label={t("panNumber")} placeholder={t("panNumberPlaceholder")} value={form.panNumber} onChange={(e) => setField("panNumber", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} />
                    </TwoCol>
                </Card>

                <Card icon={<MapPin className="w-4 h-4" />} title={t("addressDetails")}>
                    <TwoCol>
                        <Input label={t("city")} placeholder={t("cityPlaceholder")} value={form.city} onChange={(e) => setField("city", e.target.value)} />
                        <Select label={t("state")} options={indiaStates} value={form.state} onChange={(e) => setField("state", e.target.value)} placeholder={t("statePlaceholder")} />
                        <Select label={t("district")} options={districtOptions} value={form.district} onChange={(e) => setField("district", e.target.value)} placeholder={form.state ? t("districtPlaceholder") : t("districtPlaceholderFirst")} disabled={!form.state} />
                        <Input label={t("pinCode")} placeholder={t("pinCodePlaceholder")} value={form.pinCode} onChange={(e) => setField("pinCode", e.target.value.replace(/\D/g, "").slice(0, 6))} />
                    </TwoCol>
                    <div style={{ marginTop: 16 }}>
                        <Textarea label={t("fullAddress")} placeholder={t("fullAddressPlaceholder")} value={form.address} onChange={(e) => setField("address", e.target.value)} />
                    </div>
                </Card>

                <Card icon={<Building2 className="w-4 h-4" />} title={t("businessInfo")}>
                    <TwoCol>
                        <Select label={t("vendorType")} options={[{ value: "Trader", label: t("typeTrader") }, { value: "Wholesaler", label: t("typeWholesaler") }, { value: "Retailer", label: t("typeRetailer") }, { value: "Exporter", label: t("typeExporter") }, { value: "Service Provider", label: t("typeServiceProvider") }, { value: "Other", label: t("typeOther") }]} value={form.vendorType} onChange={(e) => setField("vendorType", e.target.value)} />
                        <Select label={t("vendorSubtype")} options={[{ value: "Buyer", label: t("subtypeBuyer") }, { value: "Contractor", label: t("subtypeContractor") }, { value: "Transporter", label: t("subtypeTransporter") }, { value: "Commission Agent", label: t("subtypeCommissionAgent") }, { value: "Other", label: t("subtypeOther") }]} value={form.vendorSubtype} onChange={(e) => setField("vendorSubtype", e.target.value)} />
                        {form.vendorSubtype === "Contractor" ? <Select label={t("service")} options={contractorServiceOptions} value={form.contractorService} onChange={(e) => setField("contractorService", e.target.value)} /> : null}
                        {form.vendorSubtype === "Contractor" ? <Input label={t("chargePerPacket")} placeholder={t("chargePerPacketPlaceholder")} type="number" value={form.serviceChargePerPacket} onChange={(e) => setField("serviceChargePerPacket", e.target.value)} /> : null}
                        <Select label={t("primaryCommodity")} options={[{ value: "Potato", label: t("commodityPotato") }, { value: "Onion", label: t("commodityOnion") }, { value: "Tomato", label: t("commodityTomato") }, { value: "Mixed Vegetables", label: t("commodityMixed") }, { value: "Other", label: t("commodityOther") }]} value={form.primaryCommodity} onChange={(e) => setField("primaryCommodity", e.target.value)} />
                        <Input label={t("creditLimit")} placeholder={t("creditLimitPlaceholder")} type="number" value={form.creditLimit} onChange={(e) => setField("creditLimit", e.target.value)} />
                        <Select label={t("paymentTerms")} options={[{ value: "Immediate", label: t("termsImmediate") }, { value: "7 Days", label: t("terms7Days") }, { value: "15 Days", label: t("terms15Days") }, { value: "30 Days", label: t("terms30Days") }]} value={form.paymentTerms} onChange={(e) => setField("paymentTerms", e.target.value)} />
                    </TwoCol>
                    {form.vendorSubtype === "Contractor" ? (
                        <div className="rounded-lg border border-dashed border-blue-200 bg-blue-50" style={{ marginTop: 14, padding: "10px 12px", fontSize: 12, color: "#1E3A8A" }}>
                            {t("contractorHelper")}
                        </div>
                    ) : null}
                </Card>

                <Card
                    icon={<IndianRupee className="w-4 h-4" />}
                    title={t("bankDetails")}
                    action={
                        <button
                            onClick={addBank}
                            className="flex items-center gap-1.5 text-[#2563EB] hover:bg-blue-50 rounded-lg transition-colors"
                            style={{ fontSize: 13, padding: "6px 12px" }}
                        >
                            <Plus className="w-3.5 h-3.5" /> {t("addBank")}
                        </button>
                    }
                >
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {banks.map((bank, index) => (
                            <div key={index} className="relative border border-gray-200 rounded-lg" style={{ padding: 16 }}>
                                {banks.length > 1 && (
                                    <button
                                        onClick={() => removeBank(index)}
                                        className="absolute top-3 right-3 text-gray-400 hover:text-red-500 transition-colors"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                )}
                                <TwoCol>
                                    <Input label={t("bankName")} placeholder={t("bankNamePlaceholder")} value={bank.bankName} onChange={(e) => updateBank(index, "bankName", e.target.value)} />
                                    <Input label={t("branch")} placeholder={t("branchPlaceholder")} value={bank.branch} onChange={(e) => updateBank(index, "branch", e.target.value)} />
                                    <Input label={t("accountNumber")} placeholder={t("accountNumberPlaceholder")} value={bank.accountNumber} onChange={(e) => updateBank(index, "accountNumber", e.target.value)} />
                                    <Input label={t("ifscCode")} placeholder={t("ifscCodePlaceholder")} value={bank.ifsc} onChange={(e) => updateBank(index, "ifsc", e.target.value.toUpperCase())} />
                                    <Input label={t("upiId")} placeholder={t("upiIdPlaceholder")} value={bank.upi} onChange={(e) => updateBank(index, "upi", e.target.value)} />
                                </TwoCol>
                            </div>
                        ))}
                    </div>
                </Card>

                <Card icon={<StickyNote className="w-4 h-4" />} title={t("additionalNotes")}>
                    <Textarea label={t("notes")} placeholder={t("notesPlaceholder")} value={form.notes} onChange={(e) => setField("notes", e.target.value)} />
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

                <div className="flex items-center justify-end" style={{ gap: 12, marginTop: 8 }}>
                    <button
                        onClick={() => router.push("/party")}
                        className="flex items-center gap-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
                        style={{ padding: "10px 20px", fontSize: 14 }}
                    >
                        <X className="w-4 h-4" /> {t("cancel")}
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="flex items-center gap-2 rounded-lg bg-[#2563EB] text-white hover:bg-[#1d4ed8] transition-colors"
                        style={{ padding: "10px 24px", fontSize: 14, opacity: isSaving ? 0.8 : 1 }}
                    >
                        <Save className="w-4 h-4" />
                        {isSaving ? t("savingVendor") : t("saveVendor")}
                    </button>
                </div>
            </div>
        </div>
    );
}

function Card({ icon, title, children, action }) {
    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 18 }}>
                <div className="flex items-center" style={{ gap: 10 }}>
                    <div className="flex items-center justify-center rounded-lg bg-blue-50 text-[#2563EB]" style={{ width: 32, height: 32 }}>
                        {icon}
                    </div>
                    <h3 style={{ fontSize: 15 }} className="font-semibold text-gray-900">{title}</h3>
                </div>
                {action}
            </div>
            {children}
        </div>
    );
}

function TwoCol({ children }) {
    return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            {children}
        </div>
    );
}

function Input({ label, placeholder, required, type = "text", value, onChange }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-600">
                {label} {required && <span className="text-red-500">*</span>}
            </label>
            <input
                type={type}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                className="w-full border border-gray-200 rounded-lg text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                style={{ padding: "10px 14px" }}
            />
        </div>
    );
}

function Select({ label, options, value, onChange, placeholder = "Select...", disabled = false }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-600">{label}</label>
            <select
                value={value}
                onChange={onChange}
                disabled={disabled}
                className="w-full border border-gray-200 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                style={{ padding: "10px 14px", opacity: disabled ? 0.65 : 1 }}
            >
                <option value="">{placeholder}</option>
                {options.map((opt, i) => {
                    const val = typeof opt === "object" ? opt.value : opt;
                    const lbl = typeof opt === "object" ? opt.label : opt;
                    return <option key={i} value={val}>{lbl}</option>;
                })}
            </select>
        </div>
    );
}

function Textarea({ label, placeholder, value, onChange }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-600">{label}</label>
            <textarea
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                rows={3}
                className="w-full border border-gray-200 rounded-lg text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] resize-none"
                style={{ padding: "10px 14px" }}
            />
        </div>
    );
}
