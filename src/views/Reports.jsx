"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import useFetch from "../hooks/useFetch";
import entityService from "../services/entityService";
import dashboardService from "../services/dashboardService";
import {
  Calendar,
  ChevronDown,
  MapPin,
  TrendingUp,
  Landmark,
  ChevronRight,
} from "lucide-react";
import { useShell } from "@/components/layout/ShellContext";

/* ──────────────────── HELPERS ──────────────────── */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// getYearRange is now dynamic — see yearRange memo inside the component

function formatINR(value) {
  const num = Number(value || 0);
  return `₹${num.toLocaleString("en-IN")}`;
}

function formatPackets(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

/* ──────────────────── MAIN COMPONENT ──────────────────── */

export default function Reports() {
  const { isMobile } = useShell();
  const { data: settings } = useFetch(() => entityService.getSettings(), []);
  const { data: stats, loading: statsLoading } = useFetch(() => dashboardService.getStats(), []);
  const { data: roomUtilization, loading: roomsLoading } = useFetch(() => dashboardService.getRoomUtilization(), []);
  const { data: commodityDistribution, loading: commodityLoading } = useFetch(() => dashboardService.getCommodityDistribution(), []);
  const [mounted, setMounted] = useState(false);
  const [selectedMonthName, setSelectedMonthName] = useState(MONTHS[new Date().getMonth()]);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerStep, setPickerStep] = useState("year"); // "year" -> "month"
  const datePickerRef = useRef(null);

  // Filter state
  const [selectedChamber, setSelectedChamber] = useState("all");
  const [selectedCommodity, setSelectedCommodity] = useState("all");

  // Reports fetch depends on selected month/year
  const selectedMonthIndex = selectedMonthName ? MONTHS.indexOf(selectedMonthName) + 1 : null; // 1-12 or null for whole year
  const { data: reportsData, loading: reportsLoading } = useFetch(
    () => dashboardService.getReports({ month: selectedMonthIndex || undefined, year: selectedYear }),
    [selectedMonthIndex, selectedYear]
  );

  const selectedMonth = selectedMonthName ? `${selectedMonthName} ${selectedYear}` : `${selectedYear}`;
  const facilityName = settings?.facility?.name || "Manjula Sheetgrah Pvt. Ltd.";
  const facilityAddress =
    settings?.facility?.location ||
    [settings?.facility?.district, settings?.facility?.state].filter(Boolean).join(", ") ||
    "Agra";

  const isLoading = statsLoading || roomsLoading || commodityLoading || reportsLoading;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close date picker on outside click
  useEffect(() => {
    if (!showDatePicker) return;
    const handler = (e) => {
      if (datePickerRef.current && !datePickerRef.current.contains(e.target)) {
        setShowDatePicker(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showDatePicker]);

  /* ──────────────────── DERIVED DATA ──────────────────── */

  // Dynamic year range from database
  const yearRange = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const startYear = reportsData?.earliestYear || currentYear;
    const years = [];
    for (let y = currentYear; y >= startYear; y--) {
      years.push(y);
    }
    return years;
  }, [reportsData?.earliestYear]);

  // Set of available month indices (1-based) for the currently selected year
  const availableMonthsForYear = useMemo(() => {
    if (!reportsData?.availableMonths) return new Set();
    const set = new Set();
    for (const key of reportsData.availableMonths) {
      const [y, m] = key.split("-").map(Number);
      if (y === selectedYear) set.add(m);
    }
    return set;
  }, [reportsData?.availableMonths, selectedYear]);

  // Rooms list for chamber filter
  const rooms = roomUtilization?.rooms || [];

  // Commodity list for commodity filter
  const commodities = useMemo(() => {
    if (!commodityDistribution) return [];
    return commodityDistribution
      .filter((c) => c.name && c.name !== "No Stock")
      .map((c) => c.name);
  }, [commodityDistribution]);

  // Filter rooms by selected chamber
  const filteredRooms = useMemo(() => {
    if (selectedChamber === "all") return rooms;
    return rooms.filter((r) => r.name === selectedChamber);
  }, [rooms, selectedChamber]);

  // KPI cards from live data — react to chamber filter
  const kpiCards = useMemo(() => {
    const capacityPackets = filteredRooms.reduce((sum, r) => sum + r.capacityPackets, 0);
    const usedPackets = filteredRooms.reduce((sum, r) => sum + r.currentPackets, 0);
    const occupancyPercent = capacityPackets > 0
      ? Math.round((usedPackets / capacityPackets) * 100)
      : 0;

    // Find revenue for selected month from reportsData
    const selectedMonthShort = selectedMonthName ? selectedMonthName.slice(0, 3) : null;
    let monthlyRevenue = 0;
    let revenueLabel = "";
    if (selectedMonthShort) {
      const monthRevenue = reportsData?.monthlyRevenue?.find(
        (m) => m.month === selectedMonthShort && m.year === selectedYear
      );
      monthlyRevenue = monthRevenue?.revenue ?? 0;
      revenueLabel = monthRevenue
        ? `${selectedMonthShort} ${selectedYear}`
        : "No data for selected month";
    } else {
      // Whole year — sum all months for the selected year
      monthlyRevenue = (reportsData?.monthlyRevenue || [])
        .filter((m) => m.year === selectedYear)
        .reduce((sum, m) => sum + (m.revenue || 0), 0);
      revenueLabel = monthlyRevenue > 0 ? `${selectedYear}` : "No data for selected year";
    }
    const hasRevenueData = monthlyRevenue > 0;

    const pendingRent = stats?.pendingRent?.value ?? 0;

    const chamberLabel = selectedChamber !== "all" ? ` (${selectedChamber})` : "";

    return [
      {
        title: `TOTAL CAPACITY${chamberLabel}`,
        value: formatPackets(usedPackets),
        unit: "pkts",
        sub: `Max: ${formatPackets(capacityPackets)} pkts`,
      },
      {
        title: `OCCUPANCY${chamberLabel}`,
        value: `${occupancyPercent}%`,
        progress: occupancyPercent,
      },
      {
        title: selectedMonthName ? "MONTHLY BILLING" : "YEARLY BILLING",
        value: formatINR(monthlyRevenue),
        change: revenueLabel,
        changeColor: hasRevenueData ? "text-emerald-600" : "text-gray-400",
      },
      {
        title: "PENDING PAYMENTS",
        value: formatINR(pendingRent),
        sub: stats?.pendingRent?.trend === "up" ? "Trending up" : "Stable",
        isAlert: pendingRent > 0,
      },
    ];
  }, [stats, filteredRooms, reportsData, selectedMonthName, selectedYear, selectedChamber]);

  // Crop-wise storage from commodity distribution
  const cropData = useMemo(() => {
    if (!commodityDistribution) return [];
    let data = commodityDistribution.filter((c) => c.name && c.name !== "No Stock");
    if (selectedCommodity !== "all") {
      data = data.filter((c) => c.name === selectedCommodity);
    }
    return data.map((c) => ({
      name: c.name,
      value: `${c.value}`,
      unit: "MT",
      borderColor: "#2D5A27",
    }));
  }, [commodityDistribution, selectedCommodity]);

  // Chamber utilization table from room utilization (uses filteredRooms)
  const chamberTableData = useMemo(() => {
    return filteredRooms.map((r) => ({
      chamber: r.name,
      total: formatPackets(r.capacityPackets),
      used: formatPackets(r.currentPackets),
      available: formatPackets(Math.max(0, r.capacityPackets - r.currentPackets)),
    }));
  }, [filteredRooms]);

  // Revenue for selected month (or whole year)
  const selectedMonthRevenue = useMemo(() => {
    if (!reportsData?.monthlyRevenue) return null;
    if (selectedMonthName) {
      const selectedMonthShort = selectedMonthName.slice(0, 3);
      return reportsData.monthlyRevenue.find(
        (m) => m.month === selectedMonthShort && m.year === selectedYear
      ) || null;
    }
    // Whole year — aggregate all months for the selected year
    const yearEntries = reportsData.monthlyRevenue.filter((m) => m.year === selectedYear);
    if (yearEntries.length === 0) return null;
    return {
      revenue: yearEntries.reduce((s, m) => s + (m.revenue || 0), 0),
      expenses: yearEntries.reduce((s, m) => s + (m.expenses || 0), 0),
    };
  }, [reportsData, selectedMonthName, selectedYear]);

  const handleExportExcel = () => {
    // Helper to escape XML special characters
    const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    // Helper to build a row of cells
    const row = (cells) => {
      const cellsXml = cells.map((c) => {
        const type = typeof c === "number" ? "Number" : "String";
        return `<Cell><Data ss:Type="${type}">${esc(c)}</Data></Cell>`;
      }).join("");
      return `<Row>${cellsXml}</Row>`;
    };

    // Sheet 1: Summary
    const summaryRows = [
      row(["Report Period", selectedMonth]),
      row(["Facility", facilityName]),
      row(["Location", facilityAddress]),
      row([]),
      ...kpiCards.map((card) => row([card.title, card.value, card.unit || card.sub || ""])),
    ].join("\n");

    // Sheet 2: Chamber Utilization
    const chamberRows = [
      row(["Chamber", "Total (pkts)", "Used (pkts)", "Available (pkts)"]),
      ...chamberTableData.map((r) => row([r.chamber, r.total, r.used, r.available])),
    ].join("\n");

    // Sheet 3: Revenue Ledger
    const revenueEntries = (reportsData?.monthlyRevenue || []).filter((e) => e.revenue > 0 || e.expenses > 0);
    const revenueRows = [
      row(["Month", "Year", "Revenue (₹)", "Expenses (₹)", "Net (₹)"]),
      ...revenueEntries.map((e) => row([e.month, e.year, e.revenue, e.expenses, e.revenue - e.expenses])),
    ].join("\n");

    // Sheet 4: Crop-wise Storage
    const cropRows = [
      row(["Commodity", "Stock", "Unit"]),
      ...cropData.map((c) => row([c.name, c.value, c.unit])),
    ].join("\n");

    // Sheet 5: Stock Distribution (with percentages)
    const totalWeight = (commodityDistribution || []).reduce((s, c) => s + (c.value || 0), 0) || 1;
    const stockDistRows = [
      row(["Commodity", "Stock (MT)", "Share (%)"]),
      ...(commodityDistribution || []).filter((c) => c.name && c.name !== "No Stock").map((c) => row([c.name, c.value, Math.round((c.value / totalWeight) * 100)])),
    ].join("\n");

    // Sheet 6: Balance Sheet
    const cashValue = reportsData?.monthlyRevenue?.reduce((s, m) => s + m.revenue, 0) || 0;
    const receivablesValue = stats?.pendingRent?.value || 0;
    const payablesValue = reportsData?.monthlyRevenue?.reduce((s, m) => s + m.expenses, 0) || 0;
    const loansValue = 0;

    const balanceSheetRows = [
      row(["Category", "Item", "Value (₹)"]),
      row(["Assets", "Cash", cashValue]),
      row(["Assets", "Receivables", receivablesValue]),
      row(["Liabilities", "Payables", payablesValue]),
      row(["Liabilities", "Loans", loansValue]),
    ].join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="hdr"><Font ss:Bold="1"/><Interior ss:Color="#E8F5E9" ss:Pattern="Solid"/></Style>
  </Styles>
  <Worksheet ss:Name="Summary">
    <Table>${summaryRows}</Table>
  </Worksheet>
  <Worksheet ss:Name="Chamber Utilization">
    <Table>${chamberRows}</Table>
  </Worksheet>
  <Worksheet ss:Name="Revenue Ledger">
    <Table>${revenueRows}</Table>
  </Worksheet>
  <Worksheet ss:Name="Crop Storage">
    <Table>${cropRows}</Table>
  </Worksheet>
  <Worksheet ss:Name="Stock Distribution">
    <Table>${stockDistRows}</Table>
  </Worksheet>
  <Worksheet ss:Name="Balance Sheet">
    <Table>${balanceSheetRows}</Table>
  </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: "application/vnd.ms-excel" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Reports_${selectedMonth.replace(/\s+/g, "_")}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrintReports = () => {
    const printContent = document.getElementById("reports-print-content");
    if (!printContent) return;

    // Get all styles to preserve Tailwind/custom styling
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map(tag => tag.outerHTML)
      .join('');

    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
        <html>
        <head>
            <title>Reports & Analysis</title>
            <base href="${window.location.origin}/" />
            ${styles}
            <style>
                body { padding: 40px 20px; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; background-color: white; }
                @media print {
                  body { padding: 0; }
                }
            </style>
        </head>
        <body>
            <div class="max-w-[1480px] mx-auto">
                <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #2D5A27; padding-bottom: 15px; margin-bottom: 25px;">
                    <div>
                        <h1 style="margin: 0; font-size: 24px; font-weight: bold; color: #2D5A27;">${facilityName}</h1>
                    </div>
                    <div style="text-align: right;">
                        <p style="margin: 0; font-size: 18px; font-weight: 600; color: #333;">Reports & Analysis Overview</p>
                        <p style="margin: 4px 0 0; font-size: 14px; font-weight: 500; color: #2D5A27;">For: ${selectedMonth}</p>
                        <p style="margin: 3px 0 0; font-size: 12px; color: #888;">Report generated on ${new Date().toLocaleDateString('en-IN')} at ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
                    </div>
                </div>
                ${printContent.innerHTML}
            </div>
            <script>
                // Slight delay to ensure styles apply before printing
                setTimeout(() => {
                    window.print();
                }, 500);
            </script>
        </body>
        </html>
    `);
    printWindow.document.close();
  };

  return (
    <div
      className={`flex flex-col gap-10 w-full max-w-[1480px] mx-auto px-2 md:px-4 pb-12 pt-2 transition-opacity duration-500 ${mounted ? "opacity-100" : "opacity-0"
        }`}
    >
      {/* ═══ 1. PAGE HEADER ═══ */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5 mb-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
            Overview
          </p>
          <h1 className="text-[24px] font-bold text-gray-900 tracking-tight">
            Reports & Analysis
          </h1>
        </div>

        <div className="flex items-center flex-wrap" style={{ gap: 10 }}>
          <div className="relative print:hidden" ref={datePickerRef}>
            <button
              type="button"
              onClick={() => { setShowDatePicker(!showDatePicker); setPickerStep("year"); }}
              className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 font-medium transition-colors"
              style={{ padding: "9px 18px", fontSize: 14 }}
            >
              <Calendar className="w-4 h-4 text-gray-400" />
              <span>{selectedMonth}</span>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400" style={{ transform: showDatePicker ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
            </button>

            {showDatePicker && (
              <div
                className="absolute top-full mt-2 bg-white border border-gray-200 rounded-xl shadow-xl z-50 picker-dropdown overflow-hidden"
                style={{ left: 0, width: 200 }}
              >
                {/* Back / Skip bar when on month step */}
                {pickerStep === "month" && (
                  <div className="border-b border-gray-100 flex items-center justify-between overflow-hidden" style={{ padding: "8px 12px" }}>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={() => setPickerStep("year")}
                      onKeyDown={(e) => { if (e.key === "Enter") setPickerStep("year"); }}
                      className="text-[11px] text-gray-400 font-medium select-none cursor-pointer whitespace-nowrap"
                    >
                      Back
                    </span>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={() => { setSelectedMonthName(null); setShowDatePicker(false); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { setSelectedMonthName(null); setShowDatePicker(false); } }}
                      className="text-[11px] text-gray-400 font-medium select-none cursor-pointer whitespace-nowrap"
                    >
                      Skip
                    </span>
                  </div>
                )}
                {/* List */}
                <div className="picker-scroll" style={{ maxHeight: 280, overflowY: "auto" }}>
                  <div className="px-1.5 py-1.5 picker-list">
                    {pickerStep === "year"
                      ? yearRange.map((y) => (
                        <button
                          key={y}
                          type="button"
                          onClick={() => { setSelectedYear(y); setPickerStep("month"); }}
                          className={`w-full text-center rounded-lg transition-all duration-200 ${selectedYear === y
                            ? "bg-[#2D5A27] text-white font-semibold shadow-sm"
                            : "text-gray-700 hover:bg-gray-100"
                            }`}
                          style={{ padding: "10px 14px", fontSize: 13 }}
                        >
                          {y}
                        </button>
                      ))
                      : MONTHS.map((m, mIdx) => {
                        const monthNum = mIdx + 1;
                        const hasData = availableMonthsForYear.size === 0 || availableMonthsForYear.has(monthNum);
                        const isSelected = selectedMonthName === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            disabled={!hasData}
                            onClick={() => { if (hasData) { setSelectedMonthName(m); setShowDatePicker(false); } }}
                            className={`w-full text-center rounded-lg transition-all duration-200 ${isSelected
                              ? "bg-[#2D5A27] text-white font-semibold shadow-sm"
                              : hasData
                                ? "text-gray-700 hover:bg-gray-100"
                                : "text-gray-300 cursor-not-allowed"
                              }`}
                            style={{ padding: "10px 14px", fontSize: 13 }}
                          >
                            {m}
                          </button>
                        );
                      })
                    }
                  </div>
                </div>
              </div>
            )}
          </div>
          <button onClick={handleExportExcel} className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg hover:bg-[#234a1f] font-medium transition-colors" style={{ padding: "9px 18px", fontSize: 14 }}>
            Export Excel
          </button>
          <button onClick={handlePrintReports} className="flex items-center gap-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 font-medium transition-colors" style={{ padding: "9px 18px", fontSize: 14 }}>
            Download PDF
          </button>
        </div>
      </div>

      {/* ═══ 2. FILTER ROW ═══ */}
      <div id="reports-print-content" className="flex flex-col gap-10">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center" style={{ gap: 12 }}>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-400" style={{ marginBottom: 6 }}>
                Chamber Filter
              </label>
              <select
                value={selectedChamber}
                onChange={(e) => setSelectedChamber(e.target.value)}
                className="bg-white border border-gray-200 rounded-lg text-gray-700 focus:outline-none appearance-none cursor-pointer"
                style={{ padding: "9px 18px", fontSize: 14, minWidth: 140 }}
              >
                <option value="all">All Chambers</option>
                {rooms.map((room) => (
                  <option key={room.name} value={room.name}>
                    {room.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-400" style={{ marginBottom: 6 }}>
                Commodity
              </label>
              <select
                value={selectedCommodity}
                onChange={(e) => setSelectedCommodity(e.target.value)}
                className="bg-white border border-gray-200 rounded-lg text-gray-700 focus:outline-none appearance-none cursor-pointer"
                style={{ padding: "9px 18px", fontSize: 14, minWidth: 120 }}
              >
                <option value="all">All Crop</option>
                {commodities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 text-gray-500">
            <MapPin className="w-4 h-4 text-gray-400" />
            <span className="text-[13px] font-medium">{[facilityName, facilityAddress].filter(Boolean).join(", ")}</span>
          </div>
        </div>

        {/* ═══ 3. KPI CARDS ROW ═══ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {kpiCards.map((card, idx) => (
            <div
              key={idx}
              className={`rounded-xl border shadow-sm transition-all duration-300 hover:shadow-md ${card.isAlert
                ? "bg-red-50 border-red-200"
                : "bg-white border-gray-200"
                }`}
              style={{
                padding: "20px 22px",
                animation: mounted
                  ? `fadeSlideUp 0.5s ease-out ${idx * 80}ms both`
                  : "none",
              }}
            >
              <p
                className={`text-[11px] font-semibold uppercase tracking-wider ${card.isAlert ? "text-red-500" : "text-gray-400"
                  }`}
                style={{ marginBottom: 8 }}
              >
                {card.title}
              </p>

              <div>
                {isLoading ? (
                  <div className="h-8 w-24 bg-gray-100 rounded animate-pulse" />
                ) : (
                  <>
                    <h3
                      className={`text-[26px] font-bold ${card.isAlert ? "text-red-700" : "text-gray-900"
                        }`}
                    >
                      {card.value}
                    </h3>
                    {card.unit && (
                      <span className="text-[12px] text-gray-400 mt-0.5 inline-block">{card.unit}</span>
                    )}
                    {card.sub && (
                      <p
                        className={`text-[12px] mt-1 ${card.isAlert ? "text-red-500" : "text-gray-400"
                          }`}
                      >
                        {card.sub}
                      </p>
                    )}
                    {card.change && (
                      <p className={`text-[12px] mt-1.5 font-medium ${card.changeColor}`}>
                        {card.change}
                      </p>
                    )}
                    {card.progress !== undefined && (
                      <div className="mt-4 w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-1000 ease-out bg-blue-500"
                          style={{
                            width: mounted ? `${card.progress}%` : "0%",
                          }}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* ═══ 4. MAIN CONTENT GRID ═══ */}
        <div className="grid grid-cols-1 lg:grid-cols-12" style={{ gap: 20 }}>
          {/* ─── LEFT COLUMN (7 cols) ─── */}
          <div className="lg:col-span-7 flex flex-col" style={{ gap: 20 }}>
            {/* Stock Distribution - Crop-wise Storage */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="border-b border-gray-100" style={{ padding: "16px 24px" }}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400" style={{ marginBottom: 4 }}>
                  Stock Distribution
                </p>
                <h3 className="font-semibold text-gray-900" style={{ fontSize: 17 }}>
                  Crop-wise Storage
                </h3>
              </div>

              <div style={{ padding: "22px 24px" }}>
                {/* Crop cards */}
                <div className="flex flex-wrap" style={{ gap: 20, marginBottom: 24 }}>
                  {commodityLoading ? (
                    <div className="flex gap-4 w-full">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="flex-1 h-20 bg-gray-50 rounded animate-pulse" />
                      ))}
                    </div>
                  ) : cropData.length > 0 ? (
                    cropData.map((crop, i) => (
                      <div
                        key={i}
                        className="flex-1 border-l-[3px] min-w-[120px]"
                        style={{ paddingLeft: 16, paddingTop: 8, paddingBottom: 8, borderLeftColor: crop.borderColor }}
                      >
                        <p className="text-[13px] text-gray-500 font-medium mb-0.5">
                          {crop.name}
                        </p>
                        <p className="text-[26px] font-bold text-gray-900">
                          {crop.value}
                        </p>
                        <p className="text-[12px] text-gray-400 mt-0.5">{crop.unit}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-[13px] text-gray-400 py-4">No commodity data available</p>
                  )}
                </div>

                {/* Chamber Utilization Table */}
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400" style={{ marginBottom: 12 }}>
                  Chamber Utilization
                </p>
                <div className="w-full overflow-x-auto border border-gray-200 rounded-lg">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
                      <tr>
                        <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>
                          Chamber
                        </th>
                        <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>
                          Total
                        </th>
                        <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>
                          Used
                        </th>
                        <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>
                          Available
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {roomsLoading ? (
                        <tr>
                          <td colSpan={4} style={{ padding: "14px 12px" }}>
                            <div className="h-6 bg-gray-50 rounded animate-pulse" />
                          </td>
                        </tr>
                      ) : chamberTableData.length > 0 ? (
                        chamberTableData.map((row, i) => (
                          <tr
                            key={i}
                            className="hover:bg-gray-50/80 transition-colors"
                          >
                            <td className="font-medium text-gray-900" style={{ padding: "14px 12px", fontSize: 14 }}>
                              {row.chamber}
                            </td>
                            <td className="text-gray-600" style={{ padding: "14px 12px", fontSize: 14 }}>
                              {row.total}
                            </td>
                            <td className="text-emerald-600 font-semibold" style={{ padding: "14px 12px", fontSize: 14 }}>
                              {row.used}
                            </td>
                            <td className="text-gray-600" style={{ padding: "14px 12px", fontSize: 14 }}>
                              {row.available}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="text-gray-400 text-center" style={{ padding: "14px 12px", fontSize: 13 }}>
                            No rooms configured
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Daily Inflow / Outflow */}
            <div className="hidden bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="border-b border-gray-100 flex items-center justify-between" style={{ padding: "16px 24px" }}>
                <h3 className="font-semibold text-gray-900" style={{ fontSize: 17 }}>
                  Daily Inflow / Outflow
                </h3>
                <button className="text-[13px] text-blue-600 font-medium hover:underline flex items-center gap-1 transition-colors">
                  View All <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
                    <tr>
                      <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>
                        Date
                      </th>
                      <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>
                        Inflow (Packets)
                      </th>
                      <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>
                        Outflow (Packets)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    <tr>
                      <td colSpan={3} className="text-gray-400 text-center" style={{ padding: "24px 12px", fontSize: 13 }}>
                        Daily flow data will be available in a future update
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* ─── RIGHT COLUMN (5 cols) ─── */}
          <div className="lg:col-span-5 flex flex-col" style={{ gap: 20 }}>
            {/* Revenue Ledger / Financial Health */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="border-b border-gray-100" style={{ padding: "16px 24px" }}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400" style={{ marginBottom: 4 }}>
                  Financial Health
                </p>
                <h3 className="font-semibold text-gray-900" style={{ fontSize: 17 }}>
                  Revenue Ledger
                </h3>
              </div>
              <div style={{ padding: "22px 24px" }}>
                {/* Monthly Total */}
                <div className="bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between" style={{ padding: "14px 18px", marginBottom: 20 }}>
                  <span className="text-[14px] text-gray-500 font-medium">
                    {selectedMonthName ? "Gross Billing" : "Gross Billing (Year)"}
                  </span>
                  {reportsLoading ? (
                    <div className="h-7 w-20 bg-gray-100 rounded animate-pulse" />
                  ) : (
                    <span className="text-[22px] font-bold text-gray-900">
                      {formatINR(selectedMonthRevenue?.revenue || 0)}
                    </span>
                  )}
                </div>

                {/* Recent month breakdown */}
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400" style={{ marginBottom: 12 }}>
                  Transactions
                </p>
                <div className="flex flex-col" style={{ gap: 10 }}>
                  {reportsLoading ? (
                    [1, 2, 3].map((i) => (
                      <div key={i} className="h-14 bg-gray-50 rounded-xl animate-pulse" />
                    ))
                  ) : reportsData?.monthlyRevenue?.filter((e) => e.revenue > 0 || e.expenses > 0)?.length > 0 ? (
                    reportsData.monthlyRevenue.filter((e) => e.revenue > 0 || e.expenses > 0).slice(-3).reverse().map((entry, i) => {
                      const net = entry.revenue - entry.expenses;
                      const isPositive = net >= 0;
                      return (
                        <div
                          key={i}
                          className={`rounded-xl border flex items-center justify-between ${isPositive
                            ? "bg-gray-50 border-gray-200"
                            : "bg-red-50/40 border-red-200"
                            }`}
                          style={{ padding: "14px 18px" }}
                        >
                          <div>
                            <div className="font-semibold text-gray-900" style={{ fontSize: 13 }}>
                              {entry.month} {entry.year}
                            </div>
                            <div className="text-gray-400" style={{ fontSize: 11 }}>
                              Gross billing: {formatINR(entry.revenue)}
                            </div>
                          </div>
                          <div className="text-right flex items-center" style={{ gap: 10 }}>
                            <span
                              className={`font-bold ${isPositive ? "text-gray-900" : "text-red-600"}`}
                              style={{ fontSize: 15 }}
                            >
                              {formatINR(net)}
                            </span>
                            <span
                              className={`rounded-full font-bold uppercase tracking-wide ${isPositive
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-red-100 text-red-600"
                                }`}
                              style={{ fontSize: 9, padding: "3px 10px" }}
                            >
                              {isPositive ? "NET AFTER EXPENSES +" : "NET AFTER EXPENSES -"}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-[13px] text-gray-400 py-4 text-center">No revenue data available</p>
                  )}
                </div>
              </div>
            </div>

            {/* Profit & Loss */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div style={{ padding: "22px 24px" }}>
                <div className="flex items-center" style={{ gap: 12, marginBottom: 20 }}>
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center">
                    <TrendingUp className="w-4.5 h-4.5 text-emerald-600" />
                  </div>
                  <h3 className="font-semibold text-gray-900" style={{ fontSize: 17 }}>
                    Profit & Loss
                  </h3>
                </div>

                {reportsLoading ? (
                  <div className="space-y-4">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-6 bg-gray-50 rounded animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] text-gray-600">Revenue</span>
                      <span className="text-[16px] font-bold text-gray-900">
                        {formatINR(selectedMonthRevenue?.revenue || 0)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] text-gray-600">Expenses</span>
                      <span className="text-[16px] font-bold text-red-600">
                        {formatINR(selectedMonthRevenue?.expenses || 0)}
                      </span>
                    </div>
                    <div style={{ borderTop: "1px solid #e5e7eb", marginTop: 4, paddingTop: 18 }}>
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between" style={{ padding: "14px 18px" }}>
                        <span className="font-semibold text-emerald-700" style={{ fontSize: 14 }}>
                          NET PROFIT
                        </span>
                        <span className="font-bold text-emerald-700" style={{ fontSize: 22 }}>
                          {formatINR((selectedMonthRevenue?.revenue || 0) - (selectedMonthRevenue?.expenses || 0))}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Balance Sheet */}
            <div className="hidden bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div style={{ padding: "22px 24px" }}>
                <div className="flex items-center" style={{ gap: 12, marginBottom: 20 }}>
                  <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center">
                    <Landmark className="w-4.5 h-4.5 text-blue-600" />
                  </div>
                  <h3 className="font-semibold text-gray-900" style={{ fontSize: 17 }}>
                    Balance Sheet
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-6">
                  {/* Assets */}
                  <div className="border border-gray-200 rounded-lg p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-3">
                      Assets
                    </p>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] text-gray-500">Cash:</span>
                        <span className="text-[14px] font-bold text-gray-900">
                          {formatINR(reportsData?.monthlyRevenue?.reduce((s, m) => s + m.revenue, 0) || 0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] text-gray-500">
                          Receiv.:
                        </span>
                        <span className="text-[14px] font-bold text-gray-900">
                          {formatINR(stats?.pendingRent?.value || 0)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Liabilities */}
                  <div className="border border-gray-200 rounded-lg p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-3">
                      Liabilities
                    </p>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] text-gray-500">
                          Payables:
                        </span>
                        <span className="text-[14px] font-bold text-gray-900">
                          {formatINR(reportsData?.monthlyRevenue?.reduce((s, m) => s + m.expenses, 0) || 0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] text-gray-500">Loans:</span>
                        <span className="text-[14px] font-bold text-gray-900">
                          ₹0
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ═══ KEYFRAME ANIMATIONS ═══ */}
        <style>{`
        @keyframes fadeSlideUp {
          from {
            opacity: 0;
            transform: translateY(12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .picker-dropdown {
          animation: pickerIn 0.2s ease-out;
        }
        @keyframes pickerIn {
          from {
            opacity: 0;
            transform: translateY(-6px) scale(0.97);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        .picker-list {
          animation: pickerFade 0.18s ease-out;
        }
        @keyframes pickerFade {
          from { opacity: 0; transform: translateX(6px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .picker-scroll {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .picker-scroll::-webkit-scrollbar {
          display: none;
        }
      `}</style>
      </div>
    </div>
  );
}
