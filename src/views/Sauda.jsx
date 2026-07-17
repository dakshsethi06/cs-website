"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import {
  Search, Receipt, IndianRupee, MapPin, Users, Clock, Plus, X, Filter,
  MoreVertical, Printer, XCircle, CreditCard, CheckCircle,
} from "lucide-react";
import useFetch from "../hooks/useFetch";
import { entityService } from "../services/entityService";
import { useShell } from "@/components/layout/ShellContext";
import OtpVerificationDialog from "@/components/verification/OtpVerificationDialog";

function formatCurrency(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

function formatDateLabel(value) {
  if (!value || value === "-") return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
  }).format(date);
}

const PAYMENT_MODES = ["Cash", "Bank", "UPI"];

export default function Sauda() {
  const router = useRouter();
  const t = useTranslations("Sauda");
  const { isMobile } = useShell();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [dateFromFilter, setDateFromFilter] = useState("");
  const [dateToFilter, setDateToFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const { data: saudaEntries = [], loading, error } = useFetch(() => entityService.getSaudaEntries(), []);

  // Receipt modal
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  // Three-dot menu
  const [openMenuId, setOpenMenuId] = useState(null);
  const [activeEntry, setActiveEntry] = useState(null);
  const menuRef = useRef(null);

  // Cancel sauda (OTP)
  const [showCancelOtp, setShowCancelOtp] = useState(false);

  // Settle sauda
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settleAmount, setSettleAmount] = useState("");
  const [settlePaymentMode, setSettlePaymentMode] = useState("Cash");
  const [settleReference, setSettleReference] = useState("");
  const [settleNote, setSettleNote] = useState("");
  const [settleLoading, setSettleLoading] = useState(false);
  const [settleError, setSettleError] = useState("");

  useEffect(() => {
    if (!openMenuId) return;
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [openMenuId]);

  const handlePrintReceipt = () => {
    const printContent = document.getElementById("sauda-list-receipt");
    if (!printContent) return;
    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
        <html>
        <head>
            <title>Sauda Receipt - ${selectedReceipt?.id}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; max-width: 400px; margin: 0 auto; }
                @media print { body { padding: 10px; } }
            </style>
        </head>
        <body>${printContent.innerHTML}</body>
        </html>
    `);
    printWindow.document.close();
    printWindow.print();
  };

  const openMenu = (e, entry) => {
    e.stopPropagation();
    setOpenMenuId(openMenuId === entry.saudaId ? null : entry.saudaId);
    setActiveEntry(entry);
  };

  const handleCancelClick = () => {
    setOpenMenuId(null);
    setShowCancelOtp(true);
  };

  const handlePrintClick = () => {
    setOpenMenuId(null);
    setSelectedReceipt(activeEntry);
    setShowReceiptModal(true);
  };

  const handleSettleClick = () => {
    setOpenMenuId(null);
    setSettleAmount(String(activeEntry?.dueAmount || ""));
    setSettlePaymentMode("Cash");
    setSettleReference("");
    setSettleNote("");
    setSettleError("");
    setShowSettleModal(true);
  };

  const handleCancelVerified = async ({ verificationToken }) => {
    if (!activeEntry) return;
    try {
      await entityService.cancelSauda(activeEntry.saudaId);
      setShowCancelOtp(false);
      window.location.reload();
    } catch (err) {
      throw new Error(err?.message || "Failed to cancel sauda. It may have already been dispatched.");
    }
  };

  const handleSettleSubmit = async () => {
    if (!settleAmount || Number(settleAmount) <= 0) {
      setSettleError("Please enter a valid amount.");
      return;
    }
    setSettleLoading(true);
    setSettleError("");
    try {
      await entityService.recordSaudaVendorPayment(activeEntry.saudaId, {
        amount: Number(settleAmount),
        paymentMode: settlePaymentMode,
        reference: settleReference || undefined,
        note: settleNote || undefined,
      });
      setShowSettleModal(false);
      window.location.reload();
    } catch (err) {
      setSettleError(err?.message || "Failed to record payment. Please try again.");
      setSettleLoading(false);
    }
  };

  const vendorSummary = useMemo(() => {
    const uniqueVendors = new Set(saudaEntries.map((entry) => entry.vendorId).filter(Boolean));
    const totalGross = saudaEntries.reduce((sum, entry) => sum + Number(entry.grossAmount || 0), 0);
    const totalAdvance = saudaEntries.reduce((sum, entry) => sum + Number(entry.advanceAmount || 0), 0);
    const totalDue = saudaEntries.reduce((sum, entry) => sum + Number(entry.dueAmount || 0), 0);
    const openDeals = saudaEntries.filter((entry) => entry.status !== "settled").length;
    return { vendorCount: uniqueVendors.size, settlementCount: saudaEntries.length, totalGross, totalAdvance, totalDue, openDeals, rows: saudaEntries };
  }, [saudaEntries]);

  // Count active filters
  const activeFilters = [statusFilter, vendorFilter, dateFromFilter, dateToFilter].filter(Boolean).length;

  const filteredRows = useMemo(() => {
    let results = vendorSummary.rows;
    const query = search.trim().toLowerCase();
    if (query) {
      results = results.filter((entry) =>
        [entry.id, entry.vendor, entry.farmer, entry.destination, entry.amadNumber, entry.commodity]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query))
      );
    }
    if (statusFilter) {
      results = results.filter((entry) => entry.status === statusFilter);
    }
    if (vendorFilter) {
      results = results.filter((entry) => entry.vendorId === vendorFilter);
    }
    if (dateFromFilter) {
      results = results.filter((entry) => new Date(entry.date) >= new Date(dateFromFilter));
    }
    if (dateToFilter) {
      results = results.filter((entry) => new Date(entry.date) <= new Date(dateToFilter));
    }
    return results;
  }, [search, statusFilter, vendorFilter, dateFromFilter, dateToFilter, vendorSummary.rows]);

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: "22px 24px", height: 420 }} />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="flex items-center justify-between" style={{ flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 22 }} className="font-bold text-gray-900">{t("title")}</h2>
          <p style={{ fontSize: 13, marginTop: 4 }} className="text-gray-500">
            {t("description")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/sauda/add")}
          className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors"
          style={{ padding: "9px 18px", fontSize: 14 }}
        >
          <Plus className="w-4 h-4" /> {t("addSauda")}
        </button>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>
          {error}
        </div>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(210px, 1fr))", gap: 16 }}>
        {[
          { label: t("activeVendors"), value: vendorSummary.vendorCount, icon: Users, tint: "#2563EB" },
          { label: t("totalSauda"), value: vendorSummary.settlementCount, icon: Receipt, tint: "#2D5A27" },
          { label: t("advanceReceived"), value: formatCurrency(vendorSummary.totalAdvance), icon: IndianRupee, tint: "#D97706" },
          { label: t("pendingDue"), value: formatCurrency(vendorSummary.totalDue), icon: Clock, tint: "#7C3AED" },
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

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
          <div>
            <h3 style={{ fontSize: 17 }} className="font-semibold text-gray-900">{t("recentActivity")}</h3>
            <p style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">
              {t("activityDesc")}
            </p>
          </div>
          <div className="flex items-center" style={{ gap: 10, flexWrap: "wrap", flex: isMobile ? "1 1 100%" : "0 1 auto" }}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("searchPlaceholder")}
                className="bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20"
                style={{ paddingLeft: 40, paddingRight: 16, paddingTop: 9, paddingBottom: 9, width: isMobile ? "100%" : 240 }}
              />
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 text-gray-600 rounded-lg font-medium hover:bg-gray-100 transition-colors relative"
              style={{ padding: "9px 14px", fontSize: 13 }}
            >
              <Filter className="w-4 h-4" /> {t("filters")}
              {activeFilters > 0 && (
                <span className="absolute -top-2 -right-2 bg-[#2D5A27] text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                  {activeFilters}
                </span>
              )}
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="bg-gradient-to-br from-gray-50 to-white border border-gray-200 rounded-xl mb-4 p-5 shadow-sm">
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(160px, 1fr))", gap: 16 }}>
              <div className="flex flex-col">
                <label style={{ fontSize: 12 }} className="block font-semibold text-gray-700 mb-2.5 uppercase tracking-wide">{t("status")}</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg text-sm text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/30 focus:border-[#2D5A27] transition-all hover:border-gray-400"
                  style={{ padding: "10px 12px" }}
                >
                  <option value="">{t("allStatuses")}</option>
                  <option value="ACTIVE">{t("active")}</option>
                  <option value="PARTIAL">{t("partial")}</option>
                  <option value="SETTLED">{t("settled")}</option>
                  <option value="CANCELLED">{t("cancelled")}</option>
                </select>
              </div>
              <div className="flex flex-col">
                <label style={{ fontSize: 12 }} className="block font-semibold text-gray-700 mb-2.5 uppercase tracking-wide">{t("fromDate")}</label>
                <input
                  type="date"
                  value={dateFromFilter}
                  onChange={(e) => setDateFromFilter(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg text-sm text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/30 focus:border-[#2D5A27] transition-all hover:border-gray-400"
                  style={{ padding: "10px 12px" }}
                />
              </div>
              <div className="flex flex-col">
                <label style={{ fontSize: 12 }} className="block font-semibold text-gray-700 mb-2.5 uppercase tracking-wide">{t("toDate")}</label>
                <input
                  type="date"
                  value={dateToFilter}
                  onChange={(e) => setDateToFilter(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg text-sm text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/30 focus:border-[#2D5A27] transition-all hover:border-gray-400"
                  style={{ padding: "10px 12px" }}
                />
              </div>
              <div className="flex flex-col justify-end">
                <button
                  onClick={() => { setStatusFilter(""); setVendorFilter(""); setDateFromFilter(""); setDateToFilter(""); }}
                  className="w-full bg-white border-2 border-red-200 text-red-600 rounded-lg font-semibold hover:bg-red-50 hover:border-red-300 transition-all text-sm active:scale-95"
                  style={{ padding: "10px 12px" }}
                >
                  {t("clearFilters")}
                </button>
              </div>
            </div>
          </div>
        )}

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr className="border-b border-gray-200">
                {[
                  { key: "saudaNo", label: "Sauda No." },
                  { key: "date", label: "Date" },
                  { key: "vendor", label: "Vendor" },
                  { key: "farmer", label: "Farmer" },
                  { key: "commodity", label: "Commodity" },
                  { key: "packets", label: "Packets" },
                  { key: "rate", label: "Rate / Packet" },
                  { key: "due", label: "Due" },
                  { key: "status", label: "Status" }
                ].map((heading) => (
                  <th key={heading.key} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 10px", fontSize: 11 }}>
                    {t(heading.key)}
                  </th>
                ))}
                <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 10px", fontSize: 11 }}></th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center text-gray-500" style={{ padding: "24px 12px", fontSize: 14 }}>
                    {t("noEntries")}
                  </td>
                </tr>
              ) : (
                filteredRows.map((entry) => (
                  <tr
                    key={entry.saudaId}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer"
                    onClick={() => { setSelectedReceipt(entry); setShowReceiptModal(true); }}
                  >
                    <td style={{ padding: "14px 10px" }}>
                      <span style={{ fontSize: 13 }} className="font-medium text-[#2D5A27]">{entry.id}</span>
                    </td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{formatDateLabel(entry.date)}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-700 font-medium">{entry.vendor}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.farmer}</td>
                    <td style={{ padding: "14px 10px" }}>
                      <div className="flex items-center gap-2 text-gray-600" style={{ fontSize: 13 }}>
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{entry.commodity}</span>
                      </div>
                    </td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-900 font-semibold">{entry.packets}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-blue-700 font-medium">{formatCurrency(entry.ratePerQtl)}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-amber-700 font-medium">{formatCurrency(entry.dueAmount)}</td>
                    <td style={{ padding: "14px 10px" }}>
                      <span className="rounded-full font-medium" style={{ fontSize: 12, padding: "4px 12px", backgroundColor: "#E8F5E9", color: "#2D5A27" }}>
                        {entry.status}
                      </span>
                    </td>
                    <td style={{ padding: "14px 10px", position: "relative" }} ref={openMenuId === entry.saudaId ? menuRef : null}>
                      <button
                        onClick={(e) => openMenu(e, entry)}
                        className="text-gray-400 hover:text-gray-700 transition-colors rounded-md hover:bg-gray-100"
                        style={{ padding: 4 }}
                        title="Actions"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {openMenuId === entry.saudaId && (
                        <div
                          className="absolute right-0 bg-white border border-gray-200 rounded-xl shadow-lg z-50"
                          style={{ top: "calc(100% - 4px)", minWidth: 176 }}
                        >
                          {entry.status !== "cancelled" && entry.status !== "closed" && entry.dispatchedPackets === 0 && (
                            <>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleCancelClick(); }}
                                className="w-full flex items-center gap-2.5 text-left text-red-600 hover:bg-red-50 transition-colors rounded-t-xl"
                                style={{ padding: "10px 14px", fontSize: 13 }}
                              >
                                <XCircle className="w-4 h-4" />
                                {t("cancelSauda")}
                              </button>
                              <div className="border-t border-gray-100" />
                            </>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); handlePrintClick(); }}
                            className="w-full flex items-center gap-2.5 text-left text-gray-700 hover:bg-gray-50 transition-colors"
                            style={{ padding: "10px 14px", fontSize: 13 }}
                          >
                            <Printer className="w-4 h-4 text-gray-500" />
                            {t("printReceipt")}
                          </button>
                          {entry.status !== "cancelled" && entry.status !== "closed" && (
                            <>
                              <div className="border-t border-gray-100" />
                              <button
                                onClick={(e) => { e.stopPropagation(); handleSettleClick(); }}
                                className="w-full flex items-center gap-2.5 text-left text-[#2D5A27] hover:bg-green-50 transition-colors rounded-b-xl"
                                style={{ padding: "10px 14px", fontSize: 13 }}
                              >
                                <CheckCircle className="w-4 h-4" />
                                {t("settleSauda")}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Cancel Sauda OTP Dialog ── */}
      <OtpVerificationDialog
        open={showCancelOtp}
        phone={activeEntry?.vendorPhone || ""}
        purpose="SAUDA_APPROVAL"
        title={t("cancelSauda")}
        description={t("cancelOtpDesc", { id: activeEntry?.id || "" })}
        onClose={() => setShowCancelOtp(false)}
        onVerified={handleCancelVerified}
      />

      {/* ── Settle Sauda Modal ── */}
      {showSettleModal && activeEntry && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" style={{ padding: 20 }}>
          <div className="bg-white rounded-2xl shadow-2xl" style={{ width: isMobile ? "95vw" : 440, maxWidth: 440 }}>
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-200" style={{ padding: "16px 20px" }}>
              <div className="flex items-center" style={{ gap: 10 }}>
                <div className="rounded-full flex items-center justify-center" style={{ width: 38, height: 38, backgroundColor: "#DCFCE7" }}>
                  <CreditCard style={{ width: 18, height: 18, color: "#2D5A27" }} />
                </div>
                <div>
                  <h3 style={{ fontSize: 15 }} className="font-semibold text-gray-900">{t("settleSauda")}</h3>
                  <p style={{ fontSize: 12 }} className="text-gray-500">{activeEntry.id}</p>
                </div>
              </div>
              <button onClick={() => setShowSettleModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sauda summary card */}
            <div style={{ margin: "16px 20px 0", background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 12, padding: "12px 14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px" }}>
                {[
                  { label: t("vendor"), value: activeEntry.vendor },
                  { label: t("farmer"), value: activeEntry.farmer },
                  { label: t("grossAmount"), value: formatCurrency(activeEntry.grossAmount) },
                  { label: t("advanceReceived"), value: formatCurrency(activeEntry.advanceAmount) },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p style={{ fontSize: 11, color: "#6B7280" }}>{label}</p>
                    <p style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{value}</p>
                  </div>
                ))}
              </div>
              {activeEntry.totalVendorReceived > 0 && (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid #BBF7D0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13, color: "#6B7280" }}>{t("alreadyReceived")}</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "#166534" }}>{formatCurrency(activeEntry.totalVendorReceived)}</span>
                </div>
              )}
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid #BBF7D0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 13, color: "#6B7280" }}>{t("outstandingRemaining")}</span>
                <span style={{ fontSize: 18, fontWeight: 700, color: "#B45309" }}>{formatCurrency(activeEntry.dueAmount)}</span>
              </div>
            </div>

            {/* Form */}
            <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
              {settleError && (
                <div className="rounded-lg border border-red-200 bg-red-50 text-red-700" style={{ padding: "10px 12px", fontSize: 13 }}>
                  {settleError}
                </div>
              )}

              {/* Amount */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 6 }}>
                  {t("amountReceived")} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-medium" style={{ fontSize: 14 }}>₹</span>
                  <input
                    type="number"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    placeholder="0"
                    className="w-full border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
                    style={{ paddingLeft: 28, paddingRight: 14, paddingTop: 10, paddingBottom: 10, fontSize: 15, fontWeight: 600 }}
                  />
                </div>
              </div>

              {/* Payment Mode */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 6 }}>
                  {t("paymentMode")} <span className="text-red-500">*</span>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                  {PAYMENT_MODES.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSettlePaymentMode(mode)}
                      className="rounded-lg border text-center font-medium transition-colors"
                      style={{
                        padding: "8px 4px",
                        fontSize: 12,
                        borderColor: settlePaymentMode === mode ? "#2D5A27" : "#E5E7EB",
                        backgroundColor: settlePaymentMode === mode ? "#2D5A27" : "white",
                        color: settlePaymentMode === mode ? "white" : "#374151",
                      }}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reference */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 6 }}>
                  {t("referenceNo")} <span style={{ fontWeight: 400, color: "#9CA3AF" }}>({t("optional")})</span>
                </label>
                <input
                  type="text"
                  value={settleReference}
                  onChange={(e) => setSettleReference(e.target.value)}
                  placeholder={t("referencePlaceholder")}
                  className="w-full border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
                  style={{ padding: "9px 12px", fontSize: 13 }}
                />
              </div>

              {/* Note */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 6 }}>
                  {t("note")} <span style={{ fontWeight: 400, color: "#9CA3AF" }}>({t("optional")})</span>
                </label>
                <textarea
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  placeholder={t("notePlaceholder")}
                  rows={2}
                  className="w-full border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27] resize-none"
                  style={{ padding: "9px 12px", fontSize: 13 }}
                />
              </div>
            </div>

            {/* Footer */}
            <div className="border-t border-gray-200 flex" style={{ padding: "14px 20px", gap: 10 }}>
              <button
                onClick={() => setShowSettleModal(false)}
                className="flex-1 rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
                style={{ padding: "10px 0", fontSize: 14 }}
              >
                {t("cancel")}
              </button>
              <button
                onClick={handleSettleSubmit}
                disabled={settleLoading}
                className="flex-1 rounded-lg text-white font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                style={{ padding: "10px 0", fontSize: 14, backgroundColor: "#2D5A27" }}
              >
                <CheckCircle className="w-4 h-4" />
                {settleLoading ? t("recording") : t("recordPayment")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Print Receipt Modal ── */}
      {showReceiptModal && selectedReceipt && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" style={{ padding: 20 }}>
          <div className="bg-white rounded-xl shadow-2xl" style={{ width: isMobile ? "92vw" : 480, maxWidth: 480, maxHeight: "90vh", overflow: "auto" }}>
            <div className="flex items-center justify-between border-b border-gray-200" style={{ padding: "16px 20px" }}>
              <div className="flex items-center" style={{ gap: 10 }}>
                <div className="rounded-full flex items-center justify-center bg-[#2D5A27]/10" style={{ width: 36, height: 36 }}>
                  <Receipt style={{ width: 18, height: 18, color: "#2D5A27" }} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16 }} className="font-semibold text-gray-900">{t("receiptTitle")}</h3>
                  <p style={{ fontSize: 12 }} className="text-gray-500">{t("viewAndPrint")}</p>
                </div>
              </div>
              <button onClick={() => setShowReceiptModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div id="sauda-list-receipt" style={{ padding: 20 }}>
              <div style={{ textAlign: "center", borderBottom: "2px solid #2D5A27", paddingBottom: 15, marginBottom: 15 }}>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: "bold", color: "#2D5A27" }}>{t("receiptBrand")}</h1>
                <p style={{ margin: "8px 0 0", fontSize: 16, fontWeight: "600", color: "#333" }}>{t("receiptTitle")}</p>
                <p style={{ margin: "4px 0 0", fontSize: 11, color: "#888" }}>Annsetu</p>
              </div>
              <div style={{ background: "#f5f5f5", padding: 12, textAlign: "center", marginBottom: 15, borderRadius: 6 }}>
                <span style={{ fontSize: 11, color: "#666", display: "block" }}>{t("saudaNumber")} / SAUDA NO.</span>
                <span style={{ fontSize: 20, fontWeight: "bold", color: "#2D5A27" }}>{selectedReceipt.id}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 15, fontSize: 12, color: "#666" }}>
                <span>Date / तारीख: <strong style={{ color: "#333" }}>{selectedReceipt.date}</strong></span>
              </div>
              <div style={{ marginBottom: 15 }}>
                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>पार्टी विवरण / Party Details</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>Vendor / व्यापारी</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.vendor}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>Farmer / किसान</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.farmer}</span>
                </div>
              </div>

              <div style={{ marginBottom: 15 }}>
                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>सौदा विवरण / Deal Details</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>Commodity / फसल</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.commodity} ({selectedReceipt.variety})</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>Packets / पैकेट</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.packets}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>Rate / दर (Packet)</span>
                  <span style={{ fontWeight: 600 }}>₹{selectedReceipt.ratePerQtl}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>Advance / अग्रिम</span>
                  <span style={{ fontWeight: 600 }}>₹{selectedReceipt.advanceAmount}</span>
                </div>
              </div>

              <div style={{ background: "#2D5A27", color: "white", padding: 15, borderRadius: 6, marginBottom: 15 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 14 }}>देय राशि / Due Amount</span>
                  <span style={{ fontWeight: "bold", fontSize: 22 }}>₹{selectedReceipt.dueAmount}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-200 flex" style={{ padding: 16, gap: 12 }}>
              <button
                onClick={() => setShowReceiptModal(false)}
                className="flex-1 rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
                style={{ padding: "10px 0", fontSize: 14 }}
              >
                {t("close")}
              </button>
              <button
                onClick={handlePrintReceipt}
                className="flex-1 rounded-lg bg-[#2D5A27] text-white font-medium hover:bg-[#234a1f] transition-colors flex items-center justify-center gap-2"
                style={{ padding: "10px 0", fontSize: 14 }}
              >
                <Printer className="w-4 h-4" />
                {t("printReceipt")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
