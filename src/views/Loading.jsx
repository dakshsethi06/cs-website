"use client";

import { Search, Plus, PackagePlus, CheckCircle, Receipt, X, Filter } from "lucide-react";
import { useState } from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import useFetch from "../hooks/useFetch";
import { useShell } from "@/components/layout/ShellContext";
import dashboardService from "../services/dashboardService";

export default function Loading() {
  const router = useRouter();
  const t = useTranslations("Amad");
  const { isMobile } = useShell();
  const { data, loading } = useFetch(() => dashboardService.getLoadingEntries());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [commodityFilter, setCommodityFilter] = useState("");
  const [dateFromFilter, setDateFromFilter] = useState("");
  const [dateToFilter, setDateToFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const handlePrintReceipt = () => {
    const printContent = document.getElementById("amad-list-receipt");
    if (!printContent) return;
    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
        <html>
        <head>
            <title>Amad Receipt - ${selectedReceipt?.id}</title>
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
        e.commodity.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = !statusFilter || e.status === statusFilter;
      const matchesCommodity = !commodityFilter || e.commodity.toLowerCase().includes(commodityFilter.toLowerCase());
      const matchesDateFrom = !dateFromFilter || new Date(e.date) >= new Date(dateFromFilter);
      const matchesDateTo = !dateToFilter || new Date(e.date) <= new Date(dateToFilter);
      return matchesSearch && matchesStatus && matchesCommodity && matchesDateFrom && matchesDateTo;
    }
  );

  const today = new Date().toISOString().slice(0, 10);
  const todayEntries = data.filter((e) => e.date === today).length;
  const totalBags = data.reduce((s, e) => s + e.bags, 0);
  const totalWeight = data.reduce((s, e) => s + parseFloat(e.weight), 0);

  // Count active filters
  const activeFilters = [statusFilter, commodityFilter, dateFromFilter, dateToFilter].filter(Boolean).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? 12 : 16 }}>
        {[
          { label: t("todayEntries"), value: todayEntries },
          { label: t("totalBags"), value: totalBags },
          { label: t("totalWeight"), value: `${totalWeight.toFixed(1)} Qtl` },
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
          <h2 style={{ fontSize: 17 }} className="font-semibold text-gray-900">{t("title")}</h2>
          <div className="flex items-center" style={{ gap: 12, flexWrap: "wrap", flex: isMobile ? "1 1 100%" : "0 1 auto" }}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder={t("searchEntries")}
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
              onClick={() => router.push("/loading/addamad")}
              className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors"
              style={{ padding: "9px 18px", fontSize: 14 }}
            >
              <Plus className="w-4 h-4" /> {t("addAmad")}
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
                  <option value="active">{t("active")}</option>
                  <option value="stored">{t("stored")}</option>
                  <option value="cancelled">{t("cancelled")}</option>
                </select>
              </div>
              <div className="flex flex-col">
                <label style={{ fontSize: 12 }} className="block font-semibold text-gray-700 mb-2.5 uppercase tracking-wide">{t("commodity")}</label>
                <input
                  type="text"
                  placeholder={t("searchCommodity")}
                  value={commodityFilter}
                  onChange={(e) => setCommodityFilter(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg text-sm text-gray-700 placeholder-gray-400 font-medium focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/30 focus:border-[#2D5A27] transition-all hover:border-gray-400"
                  style={{ padding: "10px 12px" }}
                />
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
                  onClick={() => { setStatusFilter(""); setCommodityFilter(""); setDateFromFilter(""); setDateToFilter(""); }}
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
                  { key: "amadNumber", label: "Amad Number" },
                  { key: "date", label: "Date" },
                  { key: "farmer", label: "Farmer" },
                  { key: "commodity", label: "Commodity" },
                  { key: "bags", label: "Bags" },
                  { key: "weight", label: "Weight" },
                  { key: "roomRack", label: "Room / Rack" },
                  { key: "vehicle", label: "Vehicle" },
                  { key: "gatePass", label: "Gate Pass" },
                  { key: "status", label: "Status" }
                ].map((h) => (
                  <th key={h.key} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 10px", fontSize: 11 }}>
                    {t(h.key)}
                  </th>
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
                filtered.map((entry) => (
                  <tr key={entry.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer">
                    <td style={{ padding: "14px 10px" }}>
                      <div className="flex items-center" style={{ gap: 6 }}>
                        <PackagePlus className="w-4 h-4 text-[#2D5A27]" />
                        <span style={{ fontSize: 13 }} className="font-medium text-[#2D5A27]">{entry.id}</span>
                      </div>
                    </td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.date}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-700 font-medium">{entry.farmer}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.commodity} ({entry.variety})</td>
                    <td style={{ padding: "14px 10px", fontSize: 14 }} className="font-semibold text-gray-900">{entry.bags}</td>
                    <td style={{ padding: "14px 10px", fontSize: 14 }} className="font-semibold text-gray-900">{entry.weight}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">
                      {entry.allocations && entry.allocations.length > 0 ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                          {entry.allocations.map((a, i) => (
                            <div key={i} style={{ fontSize: 11 }}>
                              {a.roomName}{a.rackCode && a.rackCode !== "-" ? ` / ${a.rackCode}` : ""} ({a.packets} pkts)
                            </div>
                          ))}
                        </div>
                      ) : (
                        `${entry.room} / ${entry.rack}`
                      )}
                    </td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.vehicle}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.gatePass}</td>
                    <td style={{ padding: "14px 10px" }}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center" style={{ gap: 4 }}>
                          <CheckCircle className="w-4 h-4 text-green-600" />
                          <span style={{ fontSize: 12, color: "#2D5A27" }} className="font-medium">{entry.status.replaceAll("_", " ")}</span>
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedReceipt(entry); setShowReceiptModal(true); }}
                          className="text-gray-400 hover:text-[#2D5A27] transition-colors ml-2"
                          title="View Receipt"
                        >
                          <Receipt className="w-4.5 h-4.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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
              <button
                onClick={() => setShowReceiptModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div id="amad-list-receipt" style={{ padding: 20 }}>
              <div style={{ textAlign: "center", borderBottom: "2px solid #2D5A27", paddingBottom: 15, marginBottom: 15 }}>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: "bold", color: "#2D5A27" }}>{t("receiptBrand")}</h1>
                <p style={{ margin: "8px 0 0", fontSize: 16, fontWeight: "600", color: "#333" }}>{t("receiptTitle")}</p>
                <p style={{ margin: "4px 0 0", fontSize: 11, color: "#888" }}>Annsetu</p>
              </div>
              <div style={{ background: "#f5f5f5", padding: 12, textAlign: "center", marginBottom: 15, borderRadius: 6 }}>
                <span style={{ fontSize: 11, color: "#666", display: "block" }}>{t("amadNumber")} / AMAD NO.</span>
                <span style={{ fontSize: 20, fontWeight: "bold", color: "#2D5A27" }}>{selectedReceipt.id}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 15, fontSize: 12, color: "#666" }}>
                <span>{t("date")} / तारीख: <strong style={{ color: "#333" }}>{selectedReceipt.date}</strong></span>
              </div>
              <div style={{ marginBottom: 15 }}>
                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>{t("farmerDetails")}</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("name")}</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.farmer}</span>
                </div>
              </div>

              <div style={{ marginBottom: 15 }}>
                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>{t("cropDetails")}</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("commodity")}</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.commodity} ({selectedReceipt.variety})</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("totalWeightLabel")}</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.weight}</span>
                </div>
                {selectedReceipt.allocations && selectedReceipt.allocations.length > 0 ? (
                  <div style={{ marginBottom: 5 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 2 }}>
                      <span style={{ color: "#666" }}>{t("locationLabel")}</span>
                      <span style={{ fontWeight: 600 }}>{t("multiStack") || "Multi-Stack"}</span>
                    </div>
                    <div style={{ paddingLeft: 10, borderLeft: "2px solid #2D5A27", marginTop: 4 }}>
                      {selectedReceipt.allocations.map((a, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>
                          <span style={{ color: "#555" }}>{a.roomName}{a.rackCode && a.rackCode !== "-" ? ` / ${a.rackCode}` : ""}</span>
                          <span style={{ fontWeight: 600, color: "#333" }}>{a.packets} pkts</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                    <span style={{ color: "#666" }}>{t("locationLabel")}</span>
                    <span style={{ fontWeight: 600 }}>{selectedReceipt.room} / {selectedReceipt.rack}</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("vehicleLabel")}</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.vehicle}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#666" }}>{t("gatePassLabel")}</span>
                  <span style={{ fontWeight: 600 }}>{selectedReceipt.gatePass}</span>
                </div>
              </div>

              <div style={{ background: "#2D5A27", color: "white", padding: 15, borderRadius: 6, marginBottom: 15 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 14 }}>{t("totalPacketsLabel")}</span>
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
                className="flex-1 rounded-lg bg-[#2D5A27] text-white font-medium hover:bg-[#234a1f] transition-colors flex items-center justify-center gap-2"
                style={{ padding: "10px 0", fontSize: 14 }}
              >
                {t("printReceipt")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
