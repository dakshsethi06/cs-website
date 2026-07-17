"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Package,
  Plus,
  Trash2,
  Save,
  Printer,
  Search,
  FileText,
  CheckCircle,
  CreditCard,
  Wallet,
  Building2,
  Banknote,
  Receipt,
  Users,
  IndianRupee,
  Eye,
  X,
  RefreshCw,
} from "lucide-react";
import useFetch from "../hooks/useFetch";
import { useShell } from "@/components/layout/ShellContext";
import entityService from "../services/entityService";
import { bardanaTypesData } from "../data/bardanaTypes";
import OtpVerificationDialog from "@/components/verification/OtpVerificationDialog";

const COMPANY_NAME = "Manjula Sheetgrah Pvt. Ltd.";
const APP_NAME = "Annsetu";

const Card = ({ icon, title, color = "#2D5A27", children, action }) => (
  <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
    <div className="flex items-center justify-between border-b border-gray-100" style={{ padding: "14px 18px" }}>
      <div className="flex items-center gap-3">
        <div className="rounded-lg flex items-center justify-center" style={{ width: 32, height: 32, backgroundColor: `${color}15` }}>
          <span style={{ color }}>{icon}</span>
        </div>
        <h3 style={{ fontSize: 14 }} className="font-semibold text-gray-800">{title}</h3>
      </div>
      {action}
    </div>
    <div style={{ padding: "16px 18px" }}>{children}</div>
  </div>
);

function formatCurrency(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function formatDateLabel(value) {
  if (!value || value === "-") {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatTimeLabel(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date()).toLowerCase();
  }

  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date).toLowerCase();
}

function roundAmount(value) {
  return Number(Number(value || 0).toFixed(2));
}

function createItemRow(id) {
  return { id, bardanaType: "", rate: 0, quantity: 0, amount: 0, remark: "" };
}

function buildReceiptHtml(printContent, title) {
  return `
    <html>
      <head>
        <title>${title}</title>
        <style>
          body { font-family: Arial, sans-serif; background: #ffffff; padding: 20px; max-width: 520px; margin: 0 auto; }
          .receipt-shell { background: #ffffff; }
          .receipt-header { text-align: center; border-bottom: 2px solid #2D5A27; padding-bottom: 14px; }
          .receipt-header h1 { margin: 0; font-size: 18px; color: #1F5D2B; font-weight: 700; }
          .receipt-header .subtitle { margin: 6px 0 0; font-size: 14px; font-weight: 700; color: #2F3A45; }
          .receipt-header .app { margin: 4px 0 0; font-size: 11px; color: #8A8A8A; }
          .receipt-number { margin-top: 18px; background: #F2F2F2; border-radius: 8px; padding: 16px 14px; text-align: center; }
          .receipt-number .label { display: block; font-size: 11px; color: #666; }
          .receipt-number .value { display: block; margin-top: 4px; font-size: 22px; font-weight: 700; color: #1F5D2B; }
          .date-row { display: flex; justify-content: space-between; gap: 10px; margin-top: 16px; font-size: 12px; color: #4B5563; }
          .section { margin-top: 16px; }
          .section-title { font-size: 11px; color: #6B7280; text-transform: uppercase; border-bottom: 1px solid #E5E7EB; padding-bottom: 6px; margin-bottom: 8px; }
          .detail-row { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 6px; font-size: 13px; }
          .detail-row .label { color: #4B5563; }
          .detail-row .value { font-weight: 700; color: #111827; text-align: right; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th { text-align: left; padding: 8px 6px; font-size: 10px; text-transform: uppercase; color: #6B7280; border-bottom: 1px solid #E5E7EB; }
          td { padding: 8px 6px; font-size: 12px; color: #111827; border-bottom: 1px solid #F3F4F6; vertical-align: top; }
          .totals { background: #285F1F; color: white; border-radius: 10px; padding: 16px 18px; margin-top: 16px; }
          .totals .detail-row { margin-bottom: 10px; }
          .totals .label { color: rgba(255,255,255,0.82); }
          .totals .value { color: white; font-size: 17px; }
          .footer { text-align: center; margin-top: 18px; padding-top: 12px; border-top: 1px dashed #D1D5DB; font-size: 11px; color: #6B7280; }
          @media print { body { padding: 8px; } }
        </style>
      </head>
      <body>${printContent}</body>
    </html>
  `;
}

function ReceiptSlip({ title, numberLabel, numberValue, date, createdAt, sections, table, totals, footer }) {
  return (
    <div className="receipt-shell">
      <div className="receipt-header">
        <h1>{COMPANY_NAME}</h1>
        <div className="subtitle">{title}</div>
        <div className="app">{APP_NAME}</div>
      </div>

      <div className="receipt-number">
        <span className="label">{numberLabel}</span>
        <span className="value">{numberValue}</span>
      </div>

      <div className="date-row">
        <span>Date / तारीख: <strong style={{ color: "#111827" }}>{formatDateLabel(date)}</strong></span>
        <span>Time / समय: <strong style={{ color: "#111827" }}>{formatTimeLabel(createdAt)}</strong></span>
      </div>

      {sections.map((section) => (
        <div className="section" key={section.title}>
          <div className="section-title">{section.title}</div>
          {section.rows.map((row) => (
            <div className="detail-row" key={row.label}>
              <span className="label">{row.label}</span>
              <span className="value">{row.value}</span>
            </div>
          ))}
        </div>
      ))}

      {table ? (
        <div className="section">
          <div className="section-title">{table.title}</div>
          <table>
            <thead>
              <tr>
                {table.columns.map((column) => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="totals">
        {totals.map((row) => (
          <div className="detail-row" key={row.label}>
            <span className="label">{row.label}</span>
            <span className="value">{row.value}</span>
          </div>
        ))}
      </div>

      <div className="footer">{footer}</div>
    </div>
  );
}

export default function Bardana() {
  const { isMobile } = useShell();
  const { data: farmers = [], loading: farmersLoading, error: farmersError } = useFetch(
    () => entityService.getFarmers(),
    []
  );
  const { data: vendors = [], loading: vendorsLoading, error: vendorsError } = useFetch(
    () => entityService.getVendors(),
    []
  );
  const {
    data: bardanaEntries = [],
    loading: bardanaLoading,
    error: bardanaError,
    refetch: refetchBardana,
  } = useFetch(() => entityService.getBardanaEntries(), []);

  const [view, setView] = useState("form");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [partyQuery, setPartyQuery] = useState("");
  const [selectedParty, setSelectedParty] = useState(null);
  const [contactNumber, setContactNumber] = useState("");
  const [marfat, setMarfat] = useState("");
  const [items, setItems] = useState([createItemRow(1)]);
  const [paymentType, setPaymentType] = useState("Paid Now");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [paidAmount, setPaidAmount] = useState(0);
  const [search, setSearch] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [showVerificationDialog, setShowVerificationDialog] = useState(false);
  const [verificationSession, setVerificationSession] = useState(null);

  const allParties = useMemo(() => {
    const farmerParties = farmers.map((farmer) => ({
      id: farmer.id,
      name: farmer.name,
      phone: farmer.phone || "",
      location: farmer.village || "-",
      type: "Farmer",
      badgeColor: "#2D5A27",
    }));

    const vendorParties = vendors.map((vendor) => ({
      id: vendor.id,
      name: vendor.name,
      phone: vendor.phone || "",
      location: vendor.address || vendor.city || "-",
      type: "Vendor",
      badgeColor: "#2563EB",
    }));

    return [...farmerParties, ...vendorParties];
  }, [farmers, vendors]);

  const filteredParties = useMemo(() => {
    const query = partyQuery.trim().toLowerCase();
    if (!query) {
      return [];
    }

    return allParties
      .filter((party) => [party.name, party.phone, party.location, party.type].filter(Boolean).some((value) => String(value).toLowerCase().includes(query)))
      .slice(0, 8);
  }, [allParties, partyQuery]);

  const totalAmount = useMemo(
    () => roundAmount(items.reduce((sum, item) => sum + Number(item.amount || 0), 0)),
    [items]
  );

  useEffect(() => {
    if (paymentType === "Paid Now") {
      setPaidAmount(totalAmount);
    }

    if (paymentType === "Add to Account") {
      setPaidAmount(0);
    }
  }, [paymentType, totalAmount]);

  const remainingBalance = useMemo(() => {
    if (paymentType === "Add to Account") {
      return totalAmount;
    }

    if (paymentType === "Paid Now") {
      return 0;
    }

    return Math.max(0, roundAmount(totalAmount - paidAmount));
  }, [paidAmount, paymentType, totalAmount]);

  const formSummary = useMemo(() => ({
    itemCount: items.filter((item) => item.bardanaType && item.quantity > 0).length,
    totalQty: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    totalAmount,
    paidAmount: paymentType === "Add to Account" ? 0 : paymentType === "Paid Now" ? totalAmount : roundAmount(paidAmount),
    remainingBalance,
    status: remainingBalance <= 0 && totalAmount > 0 ? "completed" : paidAmount > 0 ? "partial" : "pending",
  }), [items, paidAmount, paymentType, remainingBalance, totalAmount]);

  const receiptSummary = useMemo(() => {
    const uniqueParties = new Set(bardanaEntries.map((entry) => `${entry.partyType}-${entry.partyId || entry.partyName}`));
    const totalBilled = bardanaEntries.reduce((sum, entry) => sum + Number(entry.totalAmount || 0), 0);
    const totalDue = bardanaEntries.reduce((sum, entry) => sum + Number(entry.remainingBalance || 0), 0);

    return {
      receiptCount: bardanaEntries.length,
      partyCount: uniqueParties.size,
      totalBilled,
      totalDue,
    };
  }, [bardanaEntries]);

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return bardanaEntries;
    }

    return bardanaEntries.filter((entry) => {
      return [entry.parchiNumber, entry.partyName, entry.partyType, entry.contactNumber, entry.paymentType]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [bardanaEntries, search]);

  const loading = farmersLoading || vendorsLoading || bardanaLoading;
  const pageError = farmersError || vendorsError || bardanaError;
  const approvalPhone = contactNumber || selectedParty?.phone || "";
  const verifiedToken = verificationSession?.phone === approvalPhone ? verificationSession.verificationToken : "";

  const resetForm = () => {
    setDate(new Date().toISOString().slice(0, 10));
    setPartyQuery("");
    setSelectedParty(null);
    setContactNumber("");
    setMarfat("");
    setItems([createItemRow(1)]);
    setPaymentType("Paid Now");
    setPaymentMethod("Cash");
    setPaidAmount(0);
    setSaveError("");
  };

  const handlePartySelect = (party) => {
    setSelectedParty(party);
    setPartyQuery("");
    setContactNumber(party.phone || "");
  };

  const updateItem = (index, patch) => {
    setItems((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) {
          return item;
        }

        const next = { ...item, ...patch };
        next.quantity = Number(next.quantity || 0);
        next.rate = Number(next.rate || 0);
        next.amount = roundAmount(next.quantity * next.rate);
        return next;
      })
    );
  };

  const handleBardanaTypeChange = (index, typeName) => {
    const bardanaType = bardanaTypesData.find((item) => item.name === typeName);
    updateItem(index, { bardanaType: typeName, rate: bardanaType?.rate || 0 });
  };

  const addRow = () => {
    setItems((current) => [...current, createItemRow(current.length + 1)]);
  };

  const removeRow = (index) => {
    if (items.length === 1) {
      return;
    }

    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const openReceipt = (receipt) => {
    setSelectedReceipt(receipt);
    setShowReceiptModal(true);
  };

  const submitBardana = async (verificationToken) => {
    const validItems = items.filter((item) => item.bardanaType && item.quantity > 0);

    try {
      setIsSaving(true);
      setSaveError("");
      const created = await entityService.createBardana({
        date,
        partyType: selectedParty.type,
        partyId: selectedParty.id,
        contactNumber,
        marfat,
        paymentType,
        paymentMethod: paymentType === "Add to Account" ? "" : paymentMethod,
        paidAmount: paymentType === "Paid Now" ? totalAmount : Number(paidAmount || 0),
        verificationToken,
        items: validItems.map((item) => ({
          itemType: item.bardanaType,
          quantity: Number(item.quantity || 0),
          rate: Number(item.rate || 0),
          note: item.remark,
        })),
      });

      await refetchBardana();
      openReceipt(created);
      resetForm();
      setVerificationSession(null);
      setView("list");
    } catch (error) {
      setVerificationSession(null);
      setSaveError(error.message || "Unable to save bardana right now.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    if (!selectedParty) {
      alert("Please select a party first.");
      return;
    }

    const validItems = items.filter((item) => item.bardanaType && item.quantity > 0);
    if (validItems.length === 0) {
      alert("Please add at least one bardana item.");
      return;
    }

    if (paymentType === "Partial Payment" && paidAmount <= 0) {
      alert("Please enter paid amount for partial payment.");
      return;
    }

    if (paidAmount > totalAmount) {
      alert("Paid amount cannot exceed total amount.");
      return;
    }

    if (!approvalPhone) {
      setSaveError("The selected party must have a mobile number for OTP approval.");
      return;
    }

    if (!verifiedToken) {
      setShowVerificationDialog(true);
      return;
    }

    await submitBardana(verifiedToken);
  };

  const handlePrintReceipt = () => {
    const printContent = document.getElementById("bardana-receipt");
    if (!printContent || !selectedReceipt) {
      return;
    }

    const printWindow = window.open("", "_blank");
    printWindow.document.write(
      buildReceiptHtml(printContent.innerHTML, `Bardana Receipt - ${selectedReceipt.parchiNumber}`)
    );
    printWindow.document.close();
    printWindow.print();
  };

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: "22px 24px", height: 520 }} />
      </div>
    );
  }

  if (pageError) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "18px 20px" }}>
        {pageError}
      </div>
    );
  }

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {saveError ? (
          <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>
            {saveError}
          </div>
        ) : null}

        <div className="flex items-center justify-between" style={{ flexWrap: "wrap", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 22 }} className="font-bold text-gray-900">Bardana Register</h1>
            <p style={{ fontSize: 13, marginTop: 4 }} className="text-gray-500">
              Issue bardana bags, save real parchis, and print receipt slips from backend data.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setView("form")}
              className={`flex items-center gap-2 rounded-lg font-medium transition-colors ${view === "form" ? "bg-[#2D5A27] text-white" : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"}`}
              style={{ padding: "10px 16px", fontSize: 14 }}
            >
              <Plus className="w-4 h-4" /> New Bardana
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              className={`flex items-center gap-2 rounded-lg font-medium transition-colors ${view === "list" ? "bg-[#2D5A27] text-white" : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"}`}
              style={{ padding: "10px 16px", fontSize: 14 }}
            >
              <Receipt className="w-4 h-4" /> Register
            </button>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 16 }}>
          {[
            { label: "Total Parchis", value: receiptSummary.receiptCount, icon: Receipt, tint: "#2D5A27" },
            { label: "Active Parties", value: receiptSummary.partyCount, icon: Users, tint: "#2563EB" },
            { label: "Billed Amount", value: formatCurrency(receiptSummary.totalBilled), icon: IndianRupee, tint: "#D97706" },
            { label: "Pending Due", value: formatCurrency(receiptSummary.totalDue), icon: CreditCard, tint: "#7C3AED" },
          ].map((item) => (
            <div key={item.label} className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
                <p style={{ fontSize: 11 }} className="font-semibold text-gray-400 uppercase tracking-wider">{item.label}</p>
                <div className="rounded-lg flex items-center justify-center" style={{ width: 34, height: 34, backgroundColor: `${item.tint}15` }}>
                  <item.icon className="w-4.5 h-4.5" style={{ color: item.tint, width: 18, height: 18 }} />
                </div>
              </div>
              <span style={{ fontSize: 28 }} className="font-bold text-gray-900">{item.value}</span>
            </div>
          ))}
        </div>

        {view === "form" ? (
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0, 1.2fr) minmax(340px, 0.9fr)", gap: 20 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <Card icon={<FileText className="w-4 h-4" />} title="Parchi Details / पर्ची विवरण" color="#2D5A27">
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 14 }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span className="text-sm font-medium text-gray-700">Parchi Number / पर्ची नंबर</span>
                    <input
                      type="text"
                      readOnly
                      value="Auto-generated on save"
                      className="w-full bg-gray-100 border border-gray-200 rounded-lg text-gray-700"
                      style={{ padding: "10px 12px", fontSize: 14 }}
                    />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span className="text-sm font-medium text-gray-700">Date / दिनांक</span>
                    <input
                      type="date"
                      value={date}
                      onChange={(event) => setDate(event.target.value)}
                      className="w-full bg-white border border-gray-200 rounded-lg text-gray-700"
                      style={{ padding: "10px 12px", fontSize: 14 }}
                    />
                  </label>
                </div>
              </Card>

              <Card icon={<Users className="w-4 h-4" />} title="Party Information / पार्टी जानकारी" color="#2563EB">
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-600">
                      Search Party / पार्टी खोजें *
                    </label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        value={selectedParty ? selectedParty.name : partyQuery}
                        onChange={(event) => {
                          if (selectedParty) {
                            setSelectedParty(null);
                          }
                          setPartyQuery(event.target.value);
                        }}
                        placeholder="Name, phone, farmer, vendor..."
                        className="w-full bg-white border border-gray-200 rounded-lg text-gray-700"
                        style={{ padding: "10px 12px 10px 40px", fontSize: 14 }}
                      />
                    </div>
                    {filteredParties.length > 0 ? (
                      <div className="border border-gray-200 rounded-lg bg-white" style={{ marginTop: 8 }}>
                        {filteredParties.map((party) => (
                          <button
                            key={`${party.type}-${party.id}`}
                            type="button"
                            onClick={() => handlePartySelect(party)}
                            className="w-full text-left hover:bg-gray-50 transition-colors"
                            style={{ padding: "10px 12px", borderBottom: "1px solid #F3F4F6" }}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="font-medium text-gray-900" style={{ fontSize: 14 }}>{party.name}</div>
                                <div className="text-gray-500" style={{ fontSize: 12 }}>{party.location} | {party.phone || "-"}</div>
                              </div>
                              <span className="rounded-full px-2 py-1 text-xs font-medium" style={{ backgroundColor: `${party.badgeColor}15`, color: party.badgeColor }}>
                                {party.type}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {selectedParty ? (
                    <div className="rounded-lg border border-green-200 bg-green-50" style={{ padding: "12px 14px" }}>
                      <div className="flex items-center justify-between gap:3">
                        <div>
                          <div className="font-medium text-green-900" style={{ fontSize: 14 }}>{selectedParty.name}</div>
                          <div className="text-green-700" style={{ fontSize: 12 }}>
                            {selectedParty.type} | {selectedParty.location}
                          </div>
                        </div>
                        <button type="button" onClick={() => { setSelectedParty(null); setPartyQuery(""); }} className="text-green-700 hover:text-green-900 text-sm">
                          Change
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 14 }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <span className="text-sm font-medium text-gray-700">Contact Number / संपर्क नंबर</span>
                      <input
                        type="text"
                        value={contactNumber}
                        onChange={(event) => setContactNumber(event.target.value)}
                        className="w-full bg-white border border-gray-200 rounded-lg text-gray-700"
                        style={{ padding: "10px 12px", fontSize: 14 }}
                      />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <span className="text-sm font-medium text-gray-700">Referal / मारफत</span>
                      <input
                        type="text"
                        value={marfat}
                        onChange={(event) => setMarfat(event.target.value)}
                        placeholder="Optional"
                        className="w-full bg-white border border-gray-200 rounded-lg text-gray-700"
                        style={{ padding: "10px 12px", fontSize: 14 }}
                      />
                    </label>
                  </div>
                </div>
              </Card>

              <Card icon={<Package className="w-4 h-4" />} title="Bardana Items / बारदाना सामग्री" color="#E65100" action={
                <button type="button" onClick={addRow} className="flex items-center gap-2 text-[#2D5A27] hover:text-[#234a1f] transition-colors" style={{ fontSize: 13 }}>
                  <Plus className="w-4 h-4" /> Add Row
                </button>
              }>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr className="border-b border-gray-200">
                        {["Type", "Rate", "Qty", "Amount", "Remark", ""].map((header) => (
                          <th key={header} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 8px", fontSize: 11 }}>
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, index) => (
                        <tr key={item.id} className="border-b border-gray-100">
                          <td style={{ padding: "10px 8px" }}>
                            <select
                              value={item.bardanaType}
                              onChange={(event) => handleBardanaTypeChange(index, event.target.value)}
                              className="w-full bg-white border border-gray-200 rounded-lg text-gray-700"
                              style={{ padding: "8px 10px", fontSize: 13, minWidth: 130 }}
                            >
                              <option value="">Select</option>
                              {bardanaTypesData.map((type) => (
                                <option key={type.id} value={type.name}>{type.name}</option>
                              ))}
                            </select>
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            <input
                              type="number"
                              value={item.rate || ""}
                              onChange={(event) => updateItem(index, { rate: event.target.value })}
                              className="w-full bg-white border border-gray-200 rounded-lg text-gray-700 text-center"
                              style={{ padding: "8px 10px", fontSize: 13, width: 80 }}
                            />
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            <input
                              type="number"
                              value={item.quantity || ""}
                              onChange={(event) => updateItem(index, { quantity: event.target.value })}
                              className="w-full bg-white border border-gray-200 rounded-lg text-gray-700 text-center"
                              style={{ padding: "8px 10px", fontSize: 13, width: 80 }}
                            />
                          </td>
                          <td style={{ padding: "10px 8px", fontSize: 13 }} className="font-medium text-gray-900">{formatCurrency(item.amount)}</td>
                          <td style={{ padding: "10px 8px" }}>
                            <input
                              type="text"
                              value={item.remark}
                              onChange={(event) => updateItem(index, { remark: event.target.value })}
                              placeholder="Note"
                              className="w-full bg-white border border-gray-200 rounded-lg text-gray-700"
                              style={{ padding: "8px 10px", fontSize: 13 }}
                            />
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            <button type="button" onClick={() => removeRow(index)} className="text-red-600 hover:text-red-800 transition-colors" disabled={items.length === 1}>
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <Card icon={<CreditCard className="w-4 h-4" />} title="Payment / भुगतान" color="#2D5A27">
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span className="text-sm font-medium text-gray-700">Payment Type</span>
                    <select value={paymentType} onChange={(event) => setPaymentType(event.target.value)} className="w-full bg-white border border-gray-200 rounded-lg text-gray-700" style={{ padding: "10px 12px", fontSize: 14 }}>
                      <option value="Paid Now">Paid Now / अभी भुगतान</option>
                      <option value="Add to Account">Add to Account / खाते में जोड़ें</option>
                      <option value="Partial Payment">Partial Payment / आंशिक भुगतान</option>
                    </select>
                  </label>

                  {paymentType !== "Add to Account" ? (
                    <div>
                      <span className="text-sm font-medium text-gray-700">Payment Method</span>
                      <div className="flex items-center gap-3" style={{ marginTop: 8, flexWrap: "wrap" }}>
                        {[
                          { value: "Cash", label: "Cash", icon: <Banknote className="w-4 h-4" /> },
                          { value: "UPI", label: "UPI", icon: <Wallet className="w-4 h-4" /> },
                          { value: "Bank Transfer", label: "Bank", icon: <Building2 className="w-4 h-4" /> },
                        ].map((method) => (
                          <button
                            key={method.value}
                            type="button"
                            onClick={() => setPaymentMethod(method.value)}
                            className={`flex items-center gap-2 border rounded-lg transition-colors ${paymentMethod === method.value ? "border-[#2D5A27] bg-[#E8F5E9] text-[#2D5A27]" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}
                            style={{ padding: "10px 14px", fontSize: 13 }}
                          >
                            {method.icon}
                            {method.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {paymentType === "Partial Payment" ? (
                    <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <span className="text-sm font-medium text-gray-700">Paid Amount</span>
                      <input
                        type="number"
                        value={paidAmount || ""}
                        onChange={(event) => setPaidAmount(Math.min(totalAmount, Number(event.target.value || 0)))}
                        className="w-full bg-white border border-gray-200 rounded-lg text-gray-700"
                        style={{ padding: "10px 12px", fontSize: 14 }}
                      />
                    </label>
                  ) : null}
                </div>
              </Card>

              <Card icon={<IndianRupee className="w-4 h-4" />} title="Summary / सारांश" color="#2D5A27">
                <div style={{ display: "grid", gap: 12 }}>
                  {[
                    ["Party", selectedParty?.name || "-"],
                    ["Items", formSummary.itemCount],
                    ["Total Quantity", formSummary.totalQty],
                    ["Total Amount", formatCurrency(formSummary.totalAmount)],
                    ["Paid", formatCurrency(formSummary.paidAmount)],
                    ["Balance", formatCurrency(formSummary.remainingBalance)],
                    ["Status", formSummary.status],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between" style={{ fontSize: 14 }}>
                      <span className="text-gray-500">{label}</span>
                      <span className="font-medium text-gray-900">{value}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-3" style={{ marginTop: 18 }}>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="flex items-center justify-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors disabled:opacity-60"
                    style={{ padding: "10px 16px", fontSize: 14 }}
                  >
                    <Save className="w-4 h-4" /> {isSaving ? "Saving..." : "Save Bardana"}
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors"
                    style={{ padding: "10px 16px", fontSize: 14 }}
                  >
                    <RefreshCw className="w-4 h-4" /> Reset Form
                  </button>
                </div>
              </Card>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 17 }} className="font-semibold text-gray-900">Recent Bardana Activity</h3>
                <p style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">Saved parchis from real backend data.</p>
              </div>
              <div className="relative" style={{ flex: isMobile ? "1 1 100%" : "0 1 auto" }}>
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by parchi, party, contact..."
                  className="bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20"
                  style={{ paddingLeft: 40, paddingRight: 16, paddingTop: 9, paddingBottom: 9, width: isMobile ? "100%" : 300 }}
                />
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr className="border-b border-gray-200">
                    {["Parchi", "Date", "Party", "Type", "Items", "Total", "Balance", "Status", ""].map((heading) => (
                      <th key={heading} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 10px", fontSize: 11 }}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center text-gray-500" style={{ padding: "24px 12px", fontSize: 14 }}>
                        No Bardana receipts yet. Create the first parchi from the form view.
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((entry) => (
                      <tr key={entry.parchiNumber} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                        <td style={{ padding: "14px 10px" }}>
                          <span style={{ fontSize: 13 }} className="font-medium text-[#2D5A27]">{entry.parchiNumber}</span>
                        </td>
                        <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{formatDateLabel(entry.date)}</td>
                        <td style={{ padding: "14px 10px" }}>
                          <div style={{ fontSize: 13 }} className="font-medium text-gray-900">{entry.partyName}</div>
                          <div style={{ fontSize: 11 }} className="text-gray-500">{entry.contactNumber}</div>
                        </td>
                        <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.partyType}</td>
                        <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.itemCount} items</td>
                        <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-900 font-semibold">{formatCurrency(entry.totalAmount)}</td>
                        <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-amber-700 font-medium">{formatCurrency(entry.remainingBalance)}</td>
                        <td style={{ padding: "14px 10px" }}>
                          <span className="rounded-full font-medium" style={{ fontSize: 12, padding: "4px 12px", backgroundColor: entry.status === "completed" ? "#E8F5E9" : "#FEF3C7", color: entry.status === "completed" ? "#2D5A27" : "#B45309" }}>
                            {entry.status}
                          </span>
                        </td>
                        <td style={{ padding: "14px 10px" }}>
                          <button type="button" onClick={() => openReceipt(entry)} className="text-gray-500 hover:text-gray-900 transition-colors">
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {showReceiptModal && selectedReceipt ? (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center" style={{ padding: 16 }}>
            <div className="bg-white rounded-2xl shadow-xl" style={{ width: "100%", maxWidth: 620, maxHeight: "90vh", overflowY: "auto" }}>
              <div className="flex items-center justify-between border-b border-gray-200" style={{ padding: "18px 20px" }}>
                <div className="flex items-center gap-2 text-[#2D5A27]">
                  <CheckCircle className="w-5 h-5" />
                  <div>
                    <div className="font-semibold text-gray-900">Bardana Receipt Ready</div>
                    <div className="text-sm text-gray-500">{selectedReceipt.parchiNumber}</div>
                  </div>
                </div>
                <button type="button" onClick={() => setShowReceiptModal(false)} className="text-gray-500 hover:text-gray-900">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div id="bardana-receipt" style={{ padding: "20px 22px" }}>
                <ReceiptSlip
                  title="बारदाना रसीद / Bardana Receipt"
                  numberLabel="पर्ची नंबर / PARCHI NO."
                  numberValue={selectedReceipt.parchiNumber}
                  date={selectedReceipt.date}
                  createdAt={selectedReceipt.createdAt}
                  sections={[
                    {
                      title: "पार्टी विवरण / Party Details",
                      rows: [
                        { label: "Name / नाम", value: selectedReceipt.partyName },
                        { label: "Type / प्रकार", value: selectedReceipt.partyType },
                        { label: "Mobile / मोबाइल", value: selectedReceipt.contactNumber || "-" },
                        { label: "Referal / मारफत", value: selectedReceipt.marfat || "-" },
                      ],
                    },
                  ]}
                  table={{
                    title: "बारदाना विवरण / Bardana Items",
                    columns: ["Type", "Qty", "Rate", "Amount"],
                    rows: selectedReceipt.items.map((item) => [
                      item.bardanaType,
                      item.quantity,
                      formatCurrency(item.rate),
                      formatCurrency(item.amount),
                    ]),
                  }}
                  totals={[
                    { label: "कुल राशि / Total Amount", value: formatCurrency(selectedReceipt.totalAmount) },
                    { label: "भुगतान / Paid", value: formatCurrency(selectedReceipt.paidAmount) },
                    { label: "बकाया / Balance", value: formatCurrency(selectedReceipt.remainingBalance) },
                    { label: "Payment Method", value: selectedReceipt.paymentMethod || "Ledger" },
                  ]}
                  footer="यह रसीद संभाल कर रखें / Keep this receipt safe"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-gray-200" style={{ padding: "16px 20px" }}>
                <button type="button" onClick={handlePrintReceipt} className="flex items-center gap-2 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors" style={{ padding: "10px 16px", fontSize: 14 }}>
                  <Printer className="w-4 h-4" /> Print
                </button>
                <button type="button" onClick={() => setShowReceiptModal(false)} className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors" style={{ padding: "10px 16px", fontSize: 14 }}>
                  Continue
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <OtpVerificationDialog
        open={showVerificationDialog}
        phone={approvalPhone}
        purpose="BARDANA_APPROVAL"
        title="Approve Bardana receipt"
        description="Send an OTP to the selected party before saving this Bardana entry."
        onClose={() => setShowVerificationDialog(false)}
        onVerified={async ({ verificationToken }) => {
          setVerificationSession({
            phone: approvalPhone,
            verificationToken,
          });
          setShowVerificationDialog(false);
          await submitBardana(verificationToken);
        }}
      />
    </>
  );
}
