"use client";

import { Search, Plus, Truck, MapPin, X, MoreVertical, Printer, CheckCircle, XCircle, Filter } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import useFetch from "../hooks/useFetch";
import { useShell } from "@/components/layout/ShellContext";
import dashboardService from "../services/dashboardService";

export default function Dispatch() {
  const router = useRouter();
  const { isMobile } = useShell();
  const t = useTranslations("Nikasi");

  const statusConfig = {
    "in-transit": { bg: "#FFF3E0", color: "#E65100", label: t("inTransit") },
    delivered: { bg: "#E8F5E9", color: "#2D5A27", label: t("delivered") },
    cancelled: { bg: "#FEE2E2", color: "#B91C1C", label: t("cancelled") },
  };

  const STATUS_OPTIONS = [
    { value: "in-transit", label: t("inTransit") },
    { value: "delivered", label: t("delivered") },
    { value: "cancelled", label: t("cancelled") },
  ];
  const { data, loading } = useFetch(() => dashboardService.getDispatchEntries());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFromFilter, setDateFromFilter] = useState("");
  const [dateToFilter, setDateToFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // Receipt modal
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  // Three-dot menu
  const [openMenuId, setOpenMenuId] = useState(null);
  const menuRef = useRef(null);

  // Set Status modal
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [activeEntry, setActiveEntry] = useState(null);
  const [newStatus, setNewStatus] = useState("");
  const [statusLoading, setStatusLoading] = useState(false);

  // Cancel confirmation
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);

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
    const printContent = document.getElementById("nikasi-list-receipt");
    if (!printContent) return;
    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
        <html>
        <head>
            <title>Nikasi Receipt - ${selectedReceipt?.id}</title>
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
    setOpenMenuId(openMenuId === entry.id ? null : entry.id);
    setActiveEntry(entry);
  };

  const handleSetStatusClick = () => {
    setNewStatus(activeEntry?.status || "");
    setShowStatusModal(true);
    setOpenMenuId(null);
  };

  const handleCancelClick = () => {
    setShowCancelConfirm(true);
    setOpenMenuId(null);
  };

  const handlePrintClick = () => {
    setSelectedReceipt(activeEntry);
    setShowReceiptModal(true);
    setOpenMenuId(null);
  };

  const handleStatusSave = async () => {
    if (!activeEntry || !newStatus) return;
    setStatusLoading(true);
    try {
      await fetch(`/api/nikasi/${activeEntry.id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
    } catch (_) { }
    setStatusLoading(false);
    setShowStatusModal(false);
    window.location.reload();
  };

  const handleCancelConfirm = async () => {
    if (!activeEntry) return;
    setCancelLoading(true);
    try {
      await fetch(`/api/nikasi/${activeEntry.id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
    } catch (_) { }
    setCancelLoading(false);
    setShowCancelConfirm(false);
    window.location.reload();
  };

  if (loading || !data) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: "22px 24px", height: 500 }} />
      </div>
    );
  }

  const filtered = data.filter(
    (e) => {
      const matchesSearch =
        e.id.toLowerCase().includes(search.toLowerCase()) ||
        e.farmer.toLowerCase().includes(search.toLowerCase()) ||
        e.buyer.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = !statusFilter || e.status === statusFilter;
      const matchesDateFrom = !dateFromFilter || new Date(e.date) >= new Date(dateFromFilter);
      const matchesDateTo = !dateToFilter || new Date(e.date) <= new Date(dateToFilter);
      return matchesSearch && matchesStatus && matchesDateFrom && matchesDateTo;
    }
  );

  const inTransit = data.filter((e) => e.status === "in-transit").length;
  const delivered = data.filter((e) => e.status === "delivered").length;
  const totalDispatched = data.reduce((s, e) => s + parseFloat(e.weight), 0);

  // Count active filters
  const activeFilters = [statusFilter, dateFromFilter, dateToFilter].filter(Boolean).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? 12 : 16 }}>
        {[
          { label: t("inTransit"), value: inTransit },
          { label: t("delivered"), value: delivered },
          { label: t("totalNikasi"), value: `${totalDispatched.toFixed(1)} Qtl` },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
            <p style={{ fontSize: 11, marginBottom: 8 }} className="font-semibold text-gray-400 uppercase tracking-wider">{s.label}</p>
            <span style={{ fontSize: 28 }} className="font-bold text-gray-900">{s.value}</span>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
          <h2 style={{ fontSize: 17 }} className="font-semibold text-gray-900">{t("nikasiEntries")}</h2>
          <div className="flex items-center" style={{ gap: 12, flexWrap: "wrap", flex: isMobile ? "1 1 100%" : "0 1 auto" }}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder={t("searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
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
            <button
              onClick={() => router.push("/dispatch/addnikasi")}
              className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors"
              style={{ padding: "9px 18px", fontSize: 14 }}
            >
              <Plus className="w-4 h-4" /> {t("newNikasi")}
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
                  <option value="in-transit">{t("inTransit")}</option>
                  <option value="delivered">{t("delivered")}</option>
                  <option value="cancelled">{t("cancelled")}</option>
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
                  onClick={() => { setStatusFilter(""); setDateFromFilter(""); setDateToFilter(""); }}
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
                {[t("nikasiId"), t("date"), t("farmer"), t("buyer"), t("commodity"), t("bagsWeight"), t("destination"), t("vehicle"), t("status"), ""].map((h) => (
                  <th key={h} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 10px", fontSize: 11 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center text-gray-500" style={{ padding: "24px 12px", fontSize: 14 }}>
                    {t("noEntries")}
                  </td>
                </tr>
              ) : (
                filtered.map((entry) => {
                  const sc = statusConfig[entry.status] || statusConfig.delivered;
                  return (
                    <tr key={entry.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer">
                      <td style={{ padding: "14px 10px" }}>
                        <div className="flex items-center" style={{ gap: 6 }}>
                          <Truck className="w-4 h-4 text-blue-600" />
                          <span style={{ fontSize: 13 }} className="font-medium text-blue-600">{entry.id}</span>
                        </div>
                      </td>
                      <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.date}</td>
                      <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-700 font-medium">{entry.farmer}</td>
                      <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-700 font-medium">{entry.buyer}</td>
                      <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.commodity}</td>
                      <td style={{ padding: "14px 10px", fontSize: 14 }} className="font-semibold text-gray-900">{entry.bags} {t("bags")} / {entry.weight}</td>
                      <td style={{ padding: "14px 10px" }}>
                        <div className="flex items-center" style={{ gap: 4 }}>
                          <MapPin className="w-3.5 h-3.5 text-gray-400" />
                          <span style={{ fontSize: 13 }} className="text-gray-600">{entry.destination}</span>
                        </div>
                      </td>
                      <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.vehicle}</td>
                      <td style={{ padding: "14px 10px" }}>
                        <span className="rounded-full font-medium" style={{ fontSize: 12, padding: "4px 12px", backgroundColor: sc.bg, color: sc.color }}>
                          {sc.label}
                        </span>
                      </td>
                      <td style={{ padding: "14px 10px", position: "relative" }} ref={openMenuId === entry.id ? menuRef : null}>
                        <button
                          onClick={(e) => openMenu(e, entry)}
                          className="text-gray-400 hover:text-gray-700 transition-colors rounded-md hover:bg-gray-100"
                          style={{ padding: 4 }}
                          title="Actions"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {openMenuId === entry.id && (
                          <div
                            className="absolute right-0 bg-white border border-gray-200 rounded-xl shadow-lg z-50"
                            style={{ top: "calc(100% - 4px)", minWidth: 168 }}
                          >
                            <button
                              onClick={handleSetStatusClick}
                              className="w-full flex items-center gap-2.5 text-left text-gray-700 hover:bg-gray-50 transition-colors"
                              style={{ padding: "10px 14px", fontSize: 13 }}
                            >
                              <CheckCircle className="w-4 h-4 text-blue-500" />
                              {t("setStatus")}
                            </button>
                            <div className="border-t border-gray-100" />
                            <button
                              onClick={handleCancelClick}
                              className="w-full flex items-center gap-2.5 text-left text-red-600 hover:bg-red-50 transition-colors"
                              style={{ padding: "10px 14px", fontSize: 13 }}
                            >
                              <XCircle className="w-4 h-4" />
                              {t("cancelNikasi")}
                            </button>
                            <div className="border-t border-gray-100" />
                            <button
                              onClick={handlePrintClick}
                              className="w-full flex items-center gap-2.5 text-left text-gray-700 hover:bg-gray-50 transition-colors"
                              style={{ padding: "10px 14px", fontSize: 13 }}
                            >
                              <Printer className="w-4 h-4 text-gray-500" />
                              {t("printReceipt")}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Set Status Modal */}
      {showStatusModal && activeEntry && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" style={{ padding: 20 }}>
          <div className="bg-white rounded-xl shadow-2xl" style={{ width: isMobile ? "92vw" : 380, maxWidth: 380 }}>
            <div className="flex items-center justify-between border-b border-gray-200" style={{ padding: "16px 20px" }}>
              <div className="flex items-center" style={{ gap: 10 }}>
                <div className="rounded-full flex items-center justify-center bg-blue-50" style={{ width: 36, height: 36 }}>
                  <CheckCircle style={{ width: 18, height: 18, color: "#2563EB" }} />
                </div>
                <div>
                  <h3 style={{ fontSize: 15 }} className="font-semibold text-gray-900">{t("setStatus")}</h3>
                  <p style={{ fontSize: 12 }} className="text-gray-500">{activeEntry.id}</p>
                </div>
              </div>
              <button onClick={() => setShowStatusModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div style={{ padding: "20px 20px 16px" }}>
              <p style={{ fontSize: 13, marginBottom: 12 }} className="text-gray-600">{t("selectStatusPrompt")}</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {STATUS_OPTIONS.map((opt) => {
                  const sc = statusConfig[opt.value];
                  return (
                    <label
                      key={opt.value}
                      className="flex items-center gap-3 rounded-lg border cursor-pointer transition-colors"
                      style={{
                        padding: "10px 14px",
                        borderColor: newStatus === opt.value ? sc.color : "#E5E7EB",
                        backgroundColor: newStatus === opt.value ? sc.bg : "white",
                      }}
                    >
                      <input
                        type="radio"
                        name="status"
                        value={opt.value}
                        checked={newStatus === opt.value}
                        onChange={() => setNewStatus(opt.value)}
                        style={{ accentColor: sc.color }}
                      />
                      <span style={{ fontSize: 13, fontWeight: 500, color: sc.color }}>{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="border-t border-gray-200 flex" style={{ padding: 16, gap: 10 }}>
              <button
                onClick={() => setShowStatusModal(false)}
                className="flex-1 rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
                style={{ padding: "10px 0", fontSize: 14 }}
              >
                {t("cancel")}
              </button>
              <button
                onClick={handleStatusSave}
                disabled={statusLoading || newStatus === activeEntry.status}
                className="flex-1 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
                style={{ padding: "10px 0", fontSize: 14 }}
              >
                {statusLoading ? t("saving") : t("saveStatus")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Nikasi Confirmation */}
      {showCancelConfirm && activeEntry && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" style={{ padding: 20 }}>
          <div className="bg-white rounded-xl shadow-2xl" style={{ width: isMobile ? "92vw" : 360, maxWidth: 360 }}>
            <div style={{ padding: "24px 20px 16px", textAlign: "center" }}>
              <div className="flex items-center justify-center" style={{ marginBottom: 14 }}>
                <div className="rounded-full flex items-center justify-center bg-red-50" style={{ width: 48, height: 48 }}>
                  <XCircle style={{ width: 24, height: 24, color: "#B91C1C" }} />
                </div>
              </div>
              <h3 style={{ fontSize: 16, marginBottom: 6 }} className="font-semibold text-gray-900">{t("cancelNikasiTitle")}</h3>
              <p style={{ fontSize: 13, lineHeight: 1.5 }} className="text-gray-500">
                {t("cancelNikasiConfirm")} <strong className="text-gray-700">{activeEntry.id}</strong>? {t("cannotUndo")}
              </p>
            </div>
            <div className="border-t border-gray-200 flex" style={{ padding: 16, gap: 10 }}>
              <button
                onClick={() => setShowCancelConfirm(false)}
                className="flex-1 rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
                style={{ padding: "10px 0", fontSize: 14 }}
              >
                {t("keep")}
              </button>
              <button
                onClick={handleCancelConfirm}
                disabled={cancelLoading}
                className="flex-1 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
                style={{ padding: "10px 0", fontSize: 14 }}
              >
                {cancelLoading ? t("cancelling") : t("yesCancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Receipt Modal */}
      {showReceiptModal && selectedReceipt && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" style={{ padding: 20 }}>
          <div className="bg-white rounded-xl shadow-2xl" style={{ width: isMobile ? "92vw" : 480, maxWidth: 480, maxHeight: "90vh", overflow: "auto" }}>
            <div className="flex items-center justify-between border-b border-gray-200" style={{ padding: "16px 20px" }}>
              <div className="flex items-center" style={{ gap: 10 }}>
                <div className="rounded-full flex items-center justify-center bg-blue-50" style={{ width: 36, height: 36 }}>
                  <Printer style={{ width: 18, height: 18, color: "#2563EB" }} />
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

            <div id="nikasi-list-receipt" style={{ padding: 20 }}>
              <div style={{ textAlign: "center", borderBottom: "2px solid #2563EB", paddingBottom: 15, marginBottom: 15 }}>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: "bold", color: "#2563EB" }}>{t("receiptBrand")}</h1>
                <p style={{ margin: "8px 0 0", fontSize: 16, fontWeight: "600", color: "#333" }}>{t("receiptTitle")}</p>
                <p style={{ margin: "4px 0 0", fontSize: 11, color: "#888" }}>Annsetu</p>
              </div>
              <div style={{ background: "#f5f5f5", padding: 12, textAlign: "center", marginBottom: 15, borderRadius: 6 }}>
                <span style={{ fontSize: 11, color: "#666", display: "block" }}>{t("nikasiNumber")} / NIKASI NO.</span>
                <span style={{ fontSize: 20, fontWeight: "bold", color: "#2563EB" }}>{selectedReceipt.id}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 15, fontSize: 12, color: "#666" }}>
                <span>{t("date")} / तारीख: <strong style={{ color: "#333" }}>{selectedReceipt.date}</strong></span>
              </div>
              <div style={{ marginBottom: 15 }}>
                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>{t("partyDetails")}</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("farmer")} / किसान</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.farmer}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("buyer")} / खरीददार</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.buyer}</span>
                </div>
              </div>

              <div style={{ marginBottom: 15 }}>
                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>{t("dispatchDetails")}</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("commodity")} / फसल</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.commodity}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("totalWeight")} / कुल वज़न</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.weight}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("destination")} / गंतव्य</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.destination}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("vehicle")} / वाहन</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.vehicle}</span>
                </div>
              </div>

              <div style={{ background: "#2563EB", color: "white", padding: 15, borderRadius: 6, marginBottom: 15 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 14 }}>{t("totalPackets")} / कुल पैकेट</span>
                  <span style={{ fontWeight: "bold", fontSize: 22 }}>{selectedReceipt.bags}</span>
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
                className="flex-1 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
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
