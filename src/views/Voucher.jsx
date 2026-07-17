"use client";

import Link from "next/link";
import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  Receipt, IndianRupee, TrendingUp, Clock3, CheckCircle2,
  XCircle, PlusCircle, Users, BookOpen, Landmark, ArrowRightLeft,
  FileText, Search, RefreshCw, ChevronRight, Wheat, ArrowUpRight,
  ArrowDownLeft, Shuffle, PenLine, X, Eye, TriangleAlert,
  Wallet, ShieldCheck, Plus, Settings,
} from "lucide-react";
import useFetch from "../hooks/useFetch";
import entityService from "../services/entityService";
import { ledgerAccountDefinitions, LEDGER_ACCOUNT_CODES } from "../lib/ledgerAccounts";
import {
  TRANSACTION_CATEGORIES, PAYMENT_MODES, TRANSACTION_STATUSES,
  DATE_FILTERS, getCategoryForVoucherType, PAGINATION_BATCH_SIZE,
} from "../lib/transactionTaxonomy";
import {
  Button, FormField, FormGroup, MetricCard, PageHero, PageTabs,
  SelectInput as UiSelectInput, StickyActionBar,
  TextArea as UiTextArea, TextInput as UiTextInput,
} from "@/components/ui/primitives";

// ─── Voucher type visual config ───────────────────────────────────────────────

const VTYPE = {
  AMAD_RENT: { label: "Amad Rent", bg: "#EFF6FF", color: "#1D4ED8", Icon: Wheat },
  AMAD_LOADING: { label: "Amad Loading", bg: "#F0FDF4", color: "#166534", Icon: Wheat },
  NIKASI_BILL: { label: "Nikasi Bill", bg: "#FEF3C7", color: "#92400E", Icon: ArrowUpRight },
  NIKASI_CASH: { label: "Nikasi Cash", bg: "#FEF9C3", color: "#7C6F00", Icon: ArrowUpRight },
  NIKASI_UNLOADING: { label: "Nikasi Unloading", bg: "#FFF7ED", color: "#C2410C", Icon: ArrowUpRight },
  BARDANA_ISSUE: { label: "Bardana Issue", bg: "#F5F3FF", color: "#6D28D9", Icon: Shuffle },
  BARDANA_PURCHASE: { label: "Bardana Purchase", bg: "#EDE9FE", color: "#5B21B6", Icon: Shuffle },
  BARDANA_RETURN: { label: "Bardana Return", bg: "#F3F4F6", color: "#374151", Icon: Shuffle },
  BARDANA_TRANSFER: { label: "Bardana Transfer", bg: "#E0E7FF", color: "#3730A3", Icon: Shuffle },
  SAUDA_ADVANCE: { label: "Sauda Advance", bg: "#ECFDF5", color: "#065F46", Icon: IndianRupee },
  RECEIPT: { label: "Receipt", bg: "#DCFCE7", color: "#14532D", Icon: ArrowDownLeft },
  PAYMENT: { label: "Payment", bg: "#FEE2E2", color: "#991B1B", Icon: ArrowUpRight },
  CONTRA: { label: "Contra", bg: "#F3F4F6", color: "#374151", Icon: ArrowRightLeft },
  JOURNAL: { label: "Journal", bg: "#FDF4FF", color: "#701A75", Icon: PenLine },
};

const STATUS = {
  PAID: { bg: "#DCFCE7", color: "#14532D", label: "Paid" },
  PARTIAL: { bg: "#FEF3C7", color: "#92400E", label: "Partial" },
  PENDING: { bg: "#FFF7ED", color: "#C2410C", label: "Pending" },
  CANCELLED: { bg: "#F3F4F6", color: "#6B7280", label: "Cancelled" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const fmtDateTime = (d) => d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const getInitials = (name = "") => {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "TX";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const getAvatarBg = (name = "") => {
  const colors = [
    "#0F766E", "#1D4ED8", "#7C3AED", "#C2410C", "#0D9488",
    "#2563EB", "#4F46E5", "#B45309", "#059669", "#DC2626"
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % colors.length;
  return colors[index];
};

const getVoucherAmountFormat = (voucherType) => {
  switch (voucherType) {
    case "RECEIPT":
    case "SAUDA_ADVANCE":
    case "AMAD_RENT":
    case "AMAD_LOADING":
    case "NIKASI_BILL":
    case "NIKASI_CASH":
      return { prefix: "+", color: "#166534" }; // Positive (Green)
    case "PAYMENT":
    case "BARDANA_PURCHASE":
    case "NIKASI_UNLOADING":
      return { prefix: "-", color: "#B91C1C" }; // Negative (Red)
    default:
      return { prefix: "", color: "#111827" }; // Neutral (Black/Charcoal)
  }
};


function Badge({ value, config }) {
  const c = config?.[value] || { bg: "#F3F4F6", color: "#6B7280", label: value };
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 20, backgroundColor: c.bg, color: c.color, whiteSpace: "nowrap" }}>
      {c.label}
    </span>
  );
}

function TypeBadge({ type }) {
  const c = VTYPE[type] || { label: type, bg: "#F3F4F6", color: "#6B7280" };
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 20, backgroundColor: c.bg, color: c.color, whiteSpace: "nowrap" }}>
      {c.label}
    </span>
  );
}

// ─── TABS ─────────────────────────────────────────────────────────────────────

const TABS = [
  { id: "overview", label: "Dashboard", icon: Wallet },
  { id: "register", label: "Transactions", icon: BookOpen },
  { id: "entry", label: "New Entry", icon: PlusCircle },
  { id: "performance", label: "User Activity", icon: Users },
];

// ─── Manual Entry type definitions ────────────────────────────────────────────

const ENTRY_TYPES = [
  {
    id: "RECEIPT",
    label: "Receipt",
    Icon: ArrowDownLeft,
    color: "#166534",
    bg: "#DCFCE7",
    accent: "#22C55E",
    tagline: "Money received from vendor or farmer",
    description: "Use when a vendor pays their outstanding bill, or a farmer clears their dues. Debits Cash/Bank and credits the party's receivable account.",
    preview: (party, amount) => [
      { account: "Cash / Bank", dr: amount, cr: 0 },
      { account: party ? `${party} Receivable` : "Party Receivable", dr: 0, cr: amount },
    ],
  },
  {
    id: "PAYMENT",
    label: "Payment",
    Icon: ArrowUpRight,
    color: "#991B1B",
    bg: "#FEE2E2",
    accent: "#EF4444",
    tagline: "Money paid out to a farmer or vendor",
    description: "Use when paying a farmer their sale proceeds, or settling dues with a vendor. Debits the party's payable account and credits Cash/Bank.",
    preview: (party, amount) => [
      { account: party ? `${party} Payable` : "Party Payable", dr: amount, cr: 0 },
      { account: "Cash / Bank", dr: 0, cr: amount },
    ],
  },
  {
    id: "CONTRA",
    label: "Contra",
    Icon: ArrowRightLeft,
    color: "#374151",
    bg: "#F3F4F6",
    accent: "#9CA3AF",
    tagline: "Transfer between Cash and Bank",
    description: "Use for internal fund transfers — depositing cash into the bank account or withdrawing cash from bank. Both sides are within the cold storage's own accounts.",
    preview: (_, amount) => [
      { account: "Destination Account", dr: amount, cr: 0 },
      { account: "Source Account", dr: 0, cr: amount },
    ],
  },
  {
    id: "JOURNAL",
    label: "Journal",
    Icon: PenLine,
    color: "#701A75",
    bg: "#FDF4FF",
    accent: "#D946EF",
    tagline: "Manual accounting adjustment",
    description: "For corrections, write-offs, or any adjustment that doesn't fit the standard receipt/payment flow. Freely pick debit and credit accounts.",
    preview: (_, amount) => [
      { account: "Debit Account", dr: amount, cr: 0 },
      { account: "Credit Account", dr: 0, cr: amount },
    ],
  },
];

const COUNTER_ACCOUNTS = [
  { value: LEDGER_ACCOUNT_CODES.CASH, label: "Cash In Hand" },
  { value: LEDGER_ACCOUNT_CODES.BANK, label: "Bank Account" },
];

const PARTY_TYPES = [
  { value: "Farmer", label: "Farmer" },
  { value: "Vendor", label: "Vendor" },
];

// ─── OVERVIEW TAB ─────────────────────────────────────────────────────────────


function OverviewTab({ vouchers, loading, rawSummary = {} }) {
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [filters, setFilters] = useState({ search: "", type: "", mode: "", status: "", cashier: "", dateRange: "today", from: "", to: "", farmerOnly: false, pendingOnly: false });
  // PRD 6.2 — Pagination: infinite scrolling with lazy loading (batch size 50)
  const [visibleCount, setVisibleCount] = useState(PAGINATION_BATCH_SIZE);
  const sentinelRef = useRef(null);

  const stats = useMemo(() => {
    if (!vouchers || vouchers.length === 0) {
      return { collection: 0, payment: 0, pendingCollection: 0, cashBalance: 0, bankBalance: 0, collectionLabel: "Today's Collection", paymentLabel: "Today's Payment" };
    }
    const todayStr = new Date().toDateString();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const oneWeekAgo = today - 7 * 24 * 60 * 60 * 1000;
    const oneMonthAgo = today - 30 * 24 * 60 * 60 * 1000;

    let dateFilteredVouchers = [...vouchers];
    let collectionLabel = "Today's Collection";
    let paymentLabel = "Today's Payment";

    if (filters.dateRange === "today") {
      dateFilteredVouchers = vouchers.filter(v => new Date(v.voucherDate).getTime() >= today);
    } else if (filters.dateRange === "week") {
      dateFilteredVouchers = vouchers.filter(v => new Date(v.voucherDate).getTime() >= oneWeekAgo);
      collectionLabel = "This Week's Collection";
      paymentLabel = "This Week's Payment";
    } else if (filters.dateRange === "month") {
      dateFilteredVouchers = vouchers.filter(v => new Date(v.voucherDate).getTime() >= oneMonthAgo);
      collectionLabel = "This Month's Collection";
      paymentLabel = "This Month's Payment";
    } else if (filters.dateRange === "all") {
      collectionLabel = "Total Collection";
      paymentLabel = "Total Payment";
    }

    const collection = dateFilteredVouchers
      .filter(v => v.voucherType === "RECEIPT" || v.voucherType === "AMAD_RENT")
      .reduce((s, v) => s + Number(v.totalAmount || 0), 0);

    const payment = dateFilteredVouchers
      .filter(v => v.voucherType === "PAYMENT" || v.voucherType === "NIKASI_UNLOADING")
      .reduce((s, v) => s + Number(v.totalAmount || 0), 0);

    const pendingCollection = vouchers
      .filter(v => v.status === "PENDING" && (v.voucherType === "RECEIPT" || v.voucherType === "AMAD_RENT"))
      .reduce((s, v) => s + Number(v.totalAmount || 0), 0);

    const cashBalance = vouchers.reduce((sum, v) => {
      const cashLines = v.lines.filter(l =>
        l.ledgerAccountCode === LEDGER_ACCOUNT_CODES.CASH ||
        (l.ledgerAccountName || "").toLowerCase().includes("cash")
      );
      return sum + cashLines.reduce((s, l) => s + (l.debitAmount || 0) - (l.creditAmount || 0), 0);
    }, 0);

    const bankBalance = vouchers.reduce((sum, v) => {
      const bankLines = v.lines.filter(l =>
        l.ledgerAccountCode === LEDGER_ACCOUNT_CODES.BANK ||
        (l.ledgerAccountName || "").toLowerCase().includes("bank")
      );
      return sum + bankLines.reduce((s, l) => s + (l.debitAmount || 0) - (l.creditAmount || 0), 0);
    }, 0);

    return {
      collection,
      payment,
      pendingCollection,
      cashBalance,
      bankBalance,
      collectionLabel,
      paymentLabel
    };
  }, [vouchers, filters.dateRange]);

  const filteredVouchers = useMemo(() => {
    if (!vouchers) return [];
    let list = [...vouchers];

    // Date filter
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const oneWeekAgo = today - 7 * 24 * 60 * 60 * 1000;
    const oneMonthAgo = today - 30 * 24 * 60 * 60 * 1000;

    if (filters.dateRange === "today") {
      list = list.filter(v => new Date(v.voucherDate).getTime() >= today);
    } else if (filters.dateRange === "yesterday") {
      const yStart = today - 24 * 60 * 60 * 1000;
      list = list.filter(v => {
        const t = new Date(v.voucherDate).getTime();
        return t >= yStart && t < today;
      });
    } else if (filters.dateRange === "week") {
      list = list.filter(v => new Date(v.voucherDate).getTime() >= oneWeekAgo);
    } else if (filters.dateRange === "month") {
      list = list.filter(v => new Date(v.voucherDate).getTime() >= oneMonthAgo);
    } else if (filters.dateRange === "fy") {
      // Indian Financial Year: 1 April → 31 March
      const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      const fyStart = new Date(fyStartYear, 3, 1).getTime();
      list = list.filter(v => new Date(v.voucherDate).getTime() >= fyStart);
    } else if (filters.dateRange === "custom") {
      if (filters.from) list = list.filter(v => new Date(v.voucherDate).getTime() >= new Date(filters.from).getTime());
      if (filters.to) list = list.filter(v => new Date(v.voucherDate).getTime() <= new Date(filters.to).getTime() + 24 * 60 * 60 * 1000 - 1);
    }

    // Type filter (PRD 6.1 Transaction Taxonomy categories)
    if (filters.type) {
      list = list.filter(v => getCategoryForVoucherType(v.voucherType) === filters.type);
    }

    // Mode filter
    if (filters.mode) {
      list = list.filter(v => {
        const mode = filters.mode.toLowerCase();
        return (v.paymentMode || "").toLowerCase() === mode ||
          (v.narration || "").toLowerCase().includes(mode) ||
          v.lines.some(l => (l.ledgerAccountName || "").toLowerCase().includes(mode));
      });
    }

    // Farmer Only
    if (filters.farmerOnly) {
      list = list.filter(v => v.parties?.some(p => p.type === "Farmer"));
    }

    // Pending Only
    if (filters.pendingOnly) {
      list = list.filter(v => v.status === "PENDING");
    }

    // Status filter (PRD 6.2 Attributes)
    if (filters.status) {
      list = list.filter(v => v.status === filters.status);
    }

    // Cashier / Manager filter (PRD 6.2 Attributes)
    if (filters.cashier) {
      list = list.filter(v => (v.createdByName || "System") === filters.cashier);
    }

    // Omni Search
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(v => [
        v.voucherNumber, v.narration, v.createdByName,
        ...(v.parties || []).map(p => p.name + " " + (p.code || "")),
        ...(v.lots || []).map(l => l.amadNumber + " " + (l.commodity || "")),
      ].join(" ").toLowerCase().includes(q));
    }

    return list;
  }, [vouchers, filters]);

  // PRD 6.2 — Lazy loaded slice for infinite scrolling
  const paginatedVouchers = useMemo(
    () => filteredVouchers.slice(0, visibleCount),
    [filteredVouchers, visibleCount]
  );

  // Reset pagination when filters change
  useEffect(() => { setVisibleCount(PAGINATION_BATCH_SIZE); }, [filters]);

  // IntersectionObserver sentinel — load next batch when reaching bottom
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        setVisibleCount(c => Math.min(c + PAGINATION_BATCH_SIZE, filteredVouchers.length));
      }
    }, { rootMargin: "200px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [filteredVouchers.length]);

  // Distinct cashier list for attribute filter
  const cashierOptions = useMemo(() => {
    const names = new Set((vouchers || []).map(v => v.createdByName || "System"));
    return [...names].sort();
  }, [vouchers]);

  // Group timeline by Day
  const timelineGroups = useMemo(() => {
    const groups = {};
    paginatedVouchers.forEach(v => {
      const d = new Date(v.voucherDate);
      const todayStr = new Date().toDateString();
      const yesterdayStr = new Date(Date.now() - 24 * 60 * 60 * 1000).toDateString();

      let key = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
      if (d.toDateString() === todayStr) key = "TODAY";
      else if (d.toDateString() === yesterdayStr) key = "YESTERDAY";

      if (!groups[key]) groups[key] = [];
      groups[key].push(v);
    });
    return groups;
  }, [paginatedVouchers]);

  // Generate SVG cashflow chart coordinates
  const cashFlowChartData = useMemo(() => {
    const dataPoints = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const dayEnd = dayStart + 24 * 60 * 60 * 1000;

      const collections = (vouchers || []).filter(v => {
        const vt = new Date(v.voucherDate).getTime();
        return vt >= dayStart && vt < dayEnd && (v.voucherType === "RECEIPT" || v.voucherType === "AMAD_RENT");
      }).reduce((sum, v) => sum + v.totalAmount, 0);

      const payments = (vouchers || []).filter(v => {
        const vt = new Date(v.voucherDate).getTime();
        return vt >= dayStart && vt < dayEnd && (v.voucherType === "PAYMENT" || v.voucherType === "NIKASI_UNLOADING");
      }).reduce((sum, v) => sum + v.totalAmount, 0);

      dataPoints.push({
        label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        collections,
        payments
      });
    }
    return dataPoints;
  }, [vouchers]);

  if (loading) {
    return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF" }}>Loading transactions…</div>;
  }

  const maxChartVal = Math.max(...cashFlowChartData.flatMap(d => [d.collections, d.payments]), 1000);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* 5.1 Financial Overview Header */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
        <MetricCard label={stats.collectionLabel} value={fmt(stats.collection)} icon={ArrowDownLeft} accent="#22C55E" iconColor="#22C55E" />
        <MetricCard label={stats.paymentLabel} value={fmt(stats.payment)} icon={ArrowUpRight} accent="#EF4444" iconColor="#EF4444" />
        <MetricCard label="Pending Collection" value={fmt(stats.pendingCollection)} icon={Clock3} accent="#C2410C" iconColor="#C2410C" />
        <MetricCard label="Cash Balance" value={fmt(stats.cashBalance)} icon={Wallet} accent="#0F766E" iconColor="#0F766E" />
        <MetricCard label="Bank Balance" value={fmt(stats.bankBalance)} icon={Landmark} accent="#1D4ED8" iconColor="#1D4ED8" />
      </div>

      {/* Visual Analytics Cash Flow Widget */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: "#111827", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
          <TrendingUp size={15} color="#0F766E" /> Cash Flow Trend (Last 7 Days)
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", height: 160, padding: "10px 0 20px" }}>
          {cashFlowChartData.map((d, index) => {
            const hCol = (d.collections / maxChartVal) * 110;
            const hPay = (d.payments / maxChartVal) * 110;
            return (
              <div key={index} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 110 }}>
                  <div style={{ width: 14, height: Math.max(hCol, 4), backgroundColor: "#22C55E", borderRadius: "3px 3px 0 0" }} title={`Collections: ${fmt(d.collections)}`} />
                  <div style={{ width: 14, height: Math.max(hPay, 4), backgroundColor: "#EF4444", borderRadius: "3px 3px 0 0" }} title={`Payments: ${fmt(d.payments)}`} />
                </div>
                <span style={{ fontSize: 10, color: "#6B7280", fontWeight: 600 }}>{d.label}</span>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 16, borderTop: "1px solid #F3F4F6", paddingTop: 10, fontSize: 12, color: "#4B5563" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, backgroundColor: "#22C55E", borderRadius: 2 }} /> Inflow (Collections)
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, backgroundColor: "#EF4444", borderRadius: 2 }} /> Outflow (Payments)
          </div>
        </div>
      </div>

      {/* 5.1 UI/UX Specifications: Search, Filters, and Navigation */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
        {/* Omni Search */}
        <div style={{ position: "relative" }}>
          <Search size={16} color="#9CA3AF" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
          <input
            type="text"
            placeholder="Search transactions (ID, Name, Mobile, Amount)..."
            value={filters.search}
            onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
            style={{ width: "100%", paddingLeft: 36, paddingRight: 12, paddingTop: 10, paddingBottom: 10, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none", boxSizing: "border-box" }}
          />
        </div>

        {/* Dynamic Filter Pills */}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          {/* Quick Date Pills */}
          <div style={{ display: "flex", gap: 6, border: "1px solid #E5E7EB", padding: 3, borderRadius: 8, backgroundColor: "#F9FAFB" }}>
            {DATE_FILTERS.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setFilters(f => ({ ...f, dateRange: id }))}
                style={{
                  padding: "6px 12px", border: "none", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer",
                  backgroundColor: filters.dateRange === id ? "#fff" : "transparent",
                  color: filters.dateRange === id ? "#0F766E" : "#6B7280",
                  boxShadow: filters.dateRange === id ? "0 1px 3px rgba(0,0,0,0.08)" : "none"
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Farmer Only Pill */}
          <button
            onClick={() => setFilters(f => ({ ...f, farmerOnly: !f.farmerOnly }))}
            style={{
              padding: "8px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
              border: filters.farmerOnly ? "1px solid #0F766E" : "1px solid #E5E7EB",
              backgroundColor: filters.farmerOnly ? "#E6F4F1" : "#fff",
              color: filters.farmerOnly ? "#0F766E" : "#4B5563",
              transition: "all 0.15s"
            }}
          >
            {filters.farmerOnly && <span style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#0F766E" }} />}
            Farmer Only
          </button>

          {/* Pending Only Pill */}
          <button
            onClick={() => setFilters(f => ({ ...f, pendingOnly: !f.pendingOnly }))}
            style={{
              padding: "8px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
              border: filters.pendingOnly ? "1px solid #D97706" : "1px solid #E5E7EB",
              backgroundColor: filters.pendingOnly ? "#FEF3C7" : "#fff",
              color: filters.pendingOnly ? "#B45309" : "#4B5563",
              transition: "all 0.15s"
            }}
          >
            {filters.pendingOnly && <span style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#D97706" }} />}
            Pending Only
          </button>

          {/* Advanced Toggle */}
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            style={{
              padding: "8px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
              border: "1px solid #E5E7EB",
              backgroundColor: showAdvanced ? "#F3F4F6" : "#fff",
              color: showAdvanced ? "#111827" : "#4B5563",
              transition: "all 0.15s",
              marginLeft: "auto"
            }}
          >
            <Settings size={14} />
            Advanced
          </button>
        </div>

        {/* PRD 6.2 — Custom Date Range */}
        {filters.dateRange === "custom" && (
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input type="date" value={filters.from} onChange={e => setFilters(f => ({ ...f, from: e.target.value }))}
              style={{ padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12 }} />
            <span style={{ fontSize: 12, color: "#6B7280" }}>to</span>
            <input type="date" value={filters.to} onChange={e => setFilters(f => ({ ...f, to: e.target.value }))}
              style={{ padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12 }} />
          </div>
        )}

        {/* Toggleable Advanced Dropdowns */}
        {showAdvanced && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, paddingTop: 10, borderTop: "1px solid #F3F4F6" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#6B7280" }}>Transaction Type</label>
              <select
                value={filters.type}
                onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}
                style={{ padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12, backgroundColor: "#fff", outline: "none", width: "100%" }}
              >
                <option value="">All Transactions</option>
                {Object.values(TRANSACTION_CATEGORIES).map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.label}</option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#6B7280" }}>Payment Mode</label>
              <select
                value={filters.mode}
                onChange={e => setFilters(f => ({ ...f, mode: e.target.value }))}
                style={{ padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12, backgroundColor: "#fff", outline: "none", width: "100%" }}
              >
                <option value="">All Modes</option>
                {PAYMENT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#6B7280" }}>Status</label>
              <select
                value={filters.status}
                onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}
                style={{ padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12, backgroundColor: "#fff", outline: "none", width: "100%" }}
              >
                <option value="">All Statuses</option>
                {TRANSACTION_STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#6B7280" }}>Cashier / Manager</label>
              <select
                value={filters.cashier}
                onChange={e => setFilters(f => ({ ...f, cashier: e.target.value }))}
                style={{ padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12, backgroundColor: "#fff", outline: "none", width: "100%" }}
              >
                <option value="">All Users</option>
                {cashierOptions.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Transaction Timeline (Paytm / PhonePe / GPay Style) */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {loading ? (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "40px", textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>
            Loading transactions…
          </div>
        ) : Object.keys(timelineGroups).length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "40px", textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>
            No transactions match the selected filters.
          </div>
        ) : (
          Object.entries(timelineGroups).map(([dateKey, txns]) => (
            <div key={dateKey} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {/* Date Section Header */}
              <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", letterSpacing: "0.05em", textTransform: "uppercase", paddingLeft: 4, marginTop: 8 }}>
                {dateKey}
              </div>

              {/* Grouped Transaction List (PRD 5.2 Transaction Card Component Specs) */}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {txns.map((v) => {
                  const isIncoming = v.voucherType === "RECEIPT" || v.voucherType === "AMAD_RENT";
                  const party = v.parties?.[0];
                  const partyName = party ? party.name : v.narration || "General Transaction";
                  const hasLot = v.lots?.[0];

                  const statusColors = {
                    PAID: "#16A34A",
                    PENDING: "#D97706",
                    CANCELLED: "#DC2626"
                  };
                  const statusColor = statusColors[v.status] || "#6B7280";

                  return (
                    <div
                      key={v.id}
                      className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-gray-300"
                      style={{
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        transition: "all 0.15s"
                      }}
                    >
                      {/* Main Card Body */}
                      <div
                        onClick={() => setSelectedTxn(v)}
                        style={{
                          padding: "14px 18px",
                          display: "flex",
                          alignItems: "center",
                          gap: 14,
                          cursor: "pointer"
                        }}
                      >
                        {/* Left: Avatar with initials */}
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 22,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                            backgroundColor: getAvatarBg(partyName),
                            color: "#fff",
                            fontWeight: 700,
                            fontSize: 14,
                            boxShadow: "0 2px 4px rgba(0,0,0,0.04)"
                          }}
                        >
                          {getInitials(partyName)}
                        </div>

                        {/* Middle & Right details */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                              {partyName}
                            </span>
                            {(() => {
                              const fmtCfg = getVoucherAmountFormat(v.voucherType);
                              return (
                                <span style={{ fontSize: 16, fontWeight: 700, color: fmtCfg.color }}>
                                  {fmtCfg.prefix}{fmt(v.totalAmount)}
                                </span>
                              );
                            })()}
                          </div>

                          {/* Body description / commodity / mode */}
                          <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4, textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                            {v.narration || "No remarks"}
                            {hasLot && (
                              <span style={{ color: "#0F766E", fontWeight: 600 }}>
                                &nbsp;&bull;&nbsp;Lot: {v.lots[0].commodity} ({v.lots[0].quantity || v.lots[0].packetCount || 0} bags)
                              </span>
                            )}
                          </div>

                          {/* Metadata row */}
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, fontSize: 11 }}>
                            <span style={{ color: "#9CA3AF", display: "flex", alignItems: "center", gap: 6 }}>
                              <span style={{ fontFamily: "monospace", padding: "1px 5px", borderRadius: 4, backgroundColor: "#F3F4F6", color: "#4B5563", fontWeight: 600 }}>
                                {v.voucherNumber}
                              </span>
                              <span>&bull;</span>
                              <span>{v.paymentMode || "Cash"}</span>
                              <span>&bull;</span>
                              <span>by {v.createdByName || "System"}</span>
                            </span>
                            <span style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 600, color: statusColor }}>
                              <span style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor }} />
                              {v.status}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Footer Actions (PRD 5.2 Specifications Footer Actions) */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          display: "flex",
                          borderTop: "1px solid #F3F4F6",
                          padding: "10px 18px",
                          gap: 16,
                          fontSize: 11,
                          color: "#4B5563",
                          backgroundColor: "#FAFBFB"
                        }}
                      >
                        <button
                          onClick={() => setSelectedTxn(v)}
                          style={{ border: "none", backgroundColor: "transparent", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, color: "#0F766E", fontWeight: 700 }}
                        >
                          <Eye size={12} /> View Details
                        </button>
                        <button
                          onClick={() => {
                            window.open(`/voucher/${v.id}/print`, "_blank");
                          }}
                          style={{ border: "none", backgroundColor: "transparent", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, color: "#4B5563", fontWeight: 600 }}
                        >
                          <FileText size={12} /> Print Receipt
                        </button>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(window.location.origin + "/voucher/" + v.id + "/print");
                            alert("Voucher receipt link copied to clipboard!");
                          }}
                          style={{ border: "none", backgroundColor: "transparent", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, color: "#4B5563", fontWeight: 600 }}
                        >
                          <PlusCircle size={12} /> Share
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}

        {/* PRD 6.2 — Infinite scroll sentinel + progress indicator */}
        {!loading && filteredVouchers.length > 0 && (
          <div ref={sentinelRef} style={{ textAlign: "center", padding: "14px 0", fontSize: 12, color: "#9CA3AF" }}>
            {visibleCount < filteredVouchers.length
              ? `Loading more… (showing ${Math.min(visibleCount, filteredVouchers.length)} of ${filteredVouchers.length})`
              : `Showing all ${filteredVouchers.length} transaction${filteredVouchers.length !== 1 ? "s" : ""}`}
          </div>
        )}
      </div>

      {/* Detailed Transaction Drawer Modal */}
      {selectedTxn && (
        <TransactionDrawer txn={selectedTxn} onClose={() => setSelectedTxn(null)} />
      )}


    </div>
  );
}

// ─── TRANSACTION DRAWER MODAL ────────────────────────────────────────────────
function TransactionDrawer({ txn, onClose }) {
  const isIncoming = txn.voucherType === "RECEIPT" || txn.voucherType === "AMAD_RENT";
  const party = txn.parties?.[0];
  const [reversalReason, setReversalReason] = useState("");
  const [loading, setLoading] = useState(false);

  const handleReversalAction = async (actionType) => {
    if (actionType === "request_reversal" && !reversalReason) {
      alert("Please provide a reason for the reversal request.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/vouchers/${txn.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionType, reason: reversalReason })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      alert(data.message);
      onClose();
      window.location.reload();
    } catch (err) {
      alert("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.4)", zIndex: 100, display: "flex", justifyContent: "flex-end" }}>
      <div style={{ width: 420, height: "100%", backgroundColor: "#fff", display: "flex", flexDirection: "column", boxShadow: "-4px 0 24px rgba(0,0,0,0.15)" }}>
        {/* Header */}
        <div style={{ padding: "20px 24px", borderBottom: "1px solid #E5E7EB", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontWeight: 700, fontSize: 16, color: "#111827" }}>Transaction Details</span>
          <button onClick={onClose} style={{ border: "none", backgroundColor: "transparent", cursor: "pointer", color: "#6B7280" }}><X size={20} /></button>
        </div>

        {/* Scrollable Receipt Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "24px", display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Status Header */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, paddingBottom: 20, borderBottom: "1px dashed #E5E7EB" }}>
            <div style={{
              width: 54, height: 54, borderRadius: 27, display: "flex", alignItems: "center", justifyContent: "center",
              backgroundColor: isIncoming ? "#DCFCE7" : "#FEE2E2", color: isIncoming ? "#166534" : "#991B1B"
            }}>
              {isIncoming ? <ArrowDownLeft size={28} /> : <ArrowUpRight size={28} />}
            </div>
            <span style={{ fontSize: 24, fontWeight: 800, color: "#111827" }}>{fmt(txn.totalAmount)}</span>
            <Badge value={txn.status} config={STATUS} />
          </div>

          {/* Core Info (PRD 5.3 Specifications Details Page) */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Transaction ID</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111827", fontFamily: "monospace" }}>{txn.id}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Internal Voucher Number</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{txn.voucherNumber}</span>
            </div>
            {txn.reference && (
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontSize: 13, color: "#6B7280" }}>Reference Number</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: "#111827", fontFamily: "monospace" }}>{txn.reference}</span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Transaction Type</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: isIncoming ? "#166534" : "#991B1B" }}>{txn.voucherType}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Payment Method</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{txn.paymentMode || "Cash"}</span>
            </div>
            {/* PRD 5.3 Timestamps: Date, Time */}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Date</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{fmtDate(txn.voucherDate)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Time</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>
                {new Date(txn.createdAt || txn.voucherDate).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Status</span>
              <Badge value={txn.status} config={STATUS} />
            </div>
            {party && (
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontSize: 13, color: "#6B7280" }}>{party.type} Name</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: "#0F766E" }}>{party.name}</span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Cashier</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{txn.createdByName || "System"}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Approved By</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{txn.status === "PAID" ? "System Auto" : "Pending Approval"}</span>
            </div>

            {/* Operational Data */}
            {txn.lots?.[0] && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed #F3F4F6", paddingTop: 10, marginTop: 4 }}>
                  <span style={{ fontSize: 13, color: "#6B7280" }}>Commodity</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{txn.lots[0].commodity}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 13, color: "#6B7280" }}>Packet Count</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{txn.lots[0].quantity || txn.lots[0].packetCount || "—"} bags</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 13, color: "#6B7280" }}>Room Number</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>Chamber {txn.lots[0].chamber || txn.lots[0].roomNumber || "—"}</span>
                </div>
              </>
            )}

            {/* Additional Remarks */}
            {txn.narration && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8, padding: "10px 12px", backgroundColor: "#F9FAFB", borderRadius: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: "#9CA3AF" }}>Remarks / Notes</span>
                <span style={{ fontSize: 12, color: "#374151", lineHeight: 1.4 }}>{txn.narration}</span>
              </div>
            )}
          </div>

          {/* PRD 5.3 Additional Info: Attachments, Digital Receipt */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px dashed #E5E7EB", paddingTop: 16 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#4B5563" }}>Additional Info</span>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Attachments</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#9CA3AF" }}>
                {txn.attachments?.length ? `${txn.attachments.length} file(s)` : "No attachments"}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 13, color: "#6B7280" }}>Digital Receipt</span>
              <button
                onClick={() => window.open(`/voucher/${txn.id}/print`, "_blank")}
                style={{ border: "1px solid #E5E7EB", backgroundColor: "#fff", borderRadius: 6, padding: "4px 10px", fontSize: 11, fontWeight: 600, color: "#0F766E", cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}
              >
                <FileText size={11} /> Generate
              </button>
            </div>
          </div>

          {/* PRD 5.3 System Info: Audit Log summary */}
          <div className="bg-gray-50 rounded-xl" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#4B5563", display: "flex", alignItems: "center", gap: 6 }}>
              <ShieldCheck size={13} color="#0F766E" /> Audit Log Summary
            </div>
            <div style={{ fontSize: 12, color: "#6B7280", display: "flex", flexDirection: "column", gap: 4 }}>
              <span>• Created by <b>{txn.createdByName || "System"}</b> on {fmtDateTime(txn.createdAt || txn.voucherDate)}</span>
              {txn.updatedAt && txn.updatedAt !== txn.createdAt && (
                <span>• Last modified on {fmtDateTime(txn.updatedAt)}</span>
              )}
              <span>• Current status: <b>{txn.status}</b></span>
              {txn.status === "CANCELLED" && <span style={{ color: "#DC2626" }}>• This transaction was reversed/cancelled.</span>}
            </div>
          </div>

          {/* Ledger Accounts Details */}
          <div className="bg-gray-50 rounded-xl" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#4B5563" }}>Ledger Entries</div>
            {txn.lines.map(line => (
              <div key={line.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                <span style={{ color: "#4B5563" }}>{line.ledgerAccountName}</span>
                <span style={{ fontWeight: 600, color: line.debitAmount > 0 ? "#166534" : "#991B1B" }}>
                  {line.debitAmount > 0 ? `Dr ${fmt(line.debitAmount)}` : `Cr ${fmt(line.creditAmount)}`}
                </span>
              </div>
            ))}
          </div>

          {/* Reversal action workflows (PRD 7.1 Reversal reason inputs) */}
          {txn.status !== "CANCELLED" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px dashed #E5E7EB", paddingTop: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#4B5563" }}>Reversal Actions</span>
              <input
                type="text"
                placeholder="Reason for reversal..."
                value={reversalReason}
                onChange={e => setReversalReason(e.target.value)}
                style={{ width: "100%", padding: 8, border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12, boxSizing: "border-box" }}
              />
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  disabled={loading}
                  onClick={() => handleReversalAction("request_reversal")}
                  style={{ flex: 1, padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 6, backgroundColor: "#FAFAFA", color: "#374151", fontSize: 11, fontWeight: 600, cursor: "pointer" }}
                >
                  Request Reversal
                </button>
                <button
                  disabled={loading}
                  onClick={() => handleReversalAction("approve_reversal")}
                  style={{ flex: 1, padding: "8px 12px", border: "none", borderRadius: 6, backgroundColor: "#EF4444", color: "#fff", fontSize: 11, fontWeight: 600, cursor: "pointer" }}
                >
                  Approve Reversal
                </button>
              </div>
            </div>
          )}

          {/* Remarks */}
          {txn.narration && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, color: "#6B7280" }}>Narration/Remarks</span>
              <span style={{ fontSize: 13, color: "#374151", fontStyle: "italic" }}>"{txn.narration}"</span>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div style={{ padding: "20px 24px", borderTop: "1px solid #E5E7EB", display: "flex", gap: 10 }}>
          <button
            onClick={() => window.open(`/voucher/${txn.id}/print`, "_blank")}
            style={{
              flex: 1, padding: "10px 14px", border: "1px solid #E5E7EB", borderRadius: 8, backgroundColor: "#fff",
              color: "#374151", fontSize: 13, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6
            }}
          >
            <FileText size={15} /> Print Receipt
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── TRANSACTION WIZARD MODAL ────────────────────────────────────────────────
// ─── TRANSACTION WIZARD MODAL ────────────────────────────────────────────────
function TransactionWizardModal({ onClose, onSuccess }) {
  const [step, setStep] = useState(1);
  const [txnType, setTxnType] = useState("RECEIPT");
  const [formData, setFormData] = useState({
    amount: "",
    partyId: "",
    partyType: "Farmer",
    note: "",
    paymentMode: "Cash",
    debitAccountCode: "",
    creditAccountCode: "",
    debitPartyType: "",
    debitPartyId: "",
    creditPartyType: "",
    creditPartyId: "",
  });
  const [createdVoucher, setCreatedVoucher] = useState(null);
  const [attachments, setAttachments] = useState([]);

  const { data: farmersData } = useFetch(() => entityService.getFarmers(), []);
  const { data: vendorsData } = useFetch(() => entityService.getVendors(), []);
  const farmers = farmersData?.farmers || farmersData || [];
  const vendors = vendorsData?.vendors || vendorsData || [];

  const handleNext = () => setStep(s => s + 1);
  const handlePrev = () => setStep(s => s - 1);

  const handleSubmit = async () => {
    try {
      const payload = {
        voucherType: txnType,
        amount: parseFloat(formData.amount),
        note: formData.note || null,
        voucherDate: new Date().toISOString().slice(0, 10),
      };

      if (txnType === "JOURNAL") {
        payload.debitAccountCode = formData.debitAccountCode;
        payload.creditAccountCode = formData.creditAccountCode;
        if (formData.debitPartyType && formData.debitPartyId) {
          payload.debitPartyType = formData.debitPartyType;
          payload.debitPartyId = formData.debitPartyId;
        }
        if (formData.creditPartyType && formData.creditPartyId) {
          payload.creditPartyType = formData.creditPartyType;
          payload.creditPartyId = formData.creditPartyId;
        }
      } else {
        payload.partyType = formData.partyType;
        payload.partyId = formData.partyId;
        payload.paymentMode = formData.paymentMode;
      }

      const response = await entityService.createManualVoucher(payload);
      
      // Update UI without full page refresh
      if (onSuccess) {
        onSuccess();
      }

      setCreatedVoucher(response);
      setStep("SUCCESS");
    } catch (err) {
      alert("Failed: " + err.message);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.4)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="bg-white rounded-2xl" style={{ width: 440, padding: 24, boxShadow: "0 10px 25px rgba(0,0,0,0.1)" }}>
        {/* Step Indicator */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#6B7280" }}>
            {step === "SUCCESS" ? "Done" : `Step ${step} of 3`}
          </span>
          <button onClick={onClose} style={{ border: "none", backgroundColor: "transparent", cursor: "pointer", color: "#6B7280" }}><X size={20} /></button>
        </div>

        {/* Step 1: Select Type */}
        {step === 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Select Transaction Type</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
              <button
                type="button"
                onClick={() => { setTxnType("RECEIPT"); handleNext(); }}
                style={{ padding: "16px 10px", border: "2px solid #E5E7EB", borderRadius: 12, cursor: "pointer", textAlign: "center", backgroundColor: "#F0FDF4" }}
              >
                <ArrowDownLeft size={24} color="#166534" style={{ margin: "0 auto 8px" }} />
                <div style={{ fontWeight: 700, color: "#166534", fontSize: 12 }}>Receive Payment</div>
              </button>
              <button
                type="button"
                onClick={() => { setTxnType("PAYMENT"); handleNext(); }}
                style={{ padding: "16px 10px", border: "2px solid #E5E7EB", borderRadius: 12, cursor: "pointer", textAlign: "center", backgroundColor: "#FEF2F2" }}
              >
                <ArrowUpRight size={24} color="#991B1B" style={{ margin: "0 auto 8px" }} />
                <div style={{ fontWeight: 700, color: "#991B1B", fontSize: 12 }}>Make Payment</div>
              </button>
              <button
                type="button"
                onClick={() => { setTxnType("JOURNAL"); handleNext(); }}
                style={{ padding: "16px 10px", border: "2px solid #E5E7EB", borderRadius: 12, cursor: "pointer", textAlign: "center", backgroundColor: "#F5F3FF" }}
              >
                <ArrowRightLeft size={24} color="#6D28D9" style={{ margin: "0 auto 8px" }} />
                <div style={{ fontWeight: 700, color: "#6D28D9", fontSize: 12 }}>Adjustment</div>
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Select Party & Details (For Receipt / Payment) */}
        {step === 2 && txnType !== "JOURNAL" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Party & Value</h3>

            <div style={{ display: "flex", gap: 8 }}>
              {["Farmer", "Vendor"].map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFormData(f => ({ ...f, partyType: t, partyId: "" }))}
                  style={{
                    flex: 1, padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, cursor: "pointer",
                    backgroundColor: formData.partyType === t ? "#0F766E" : "#fff",
                    color: formData.partyType === t ? "#fff" : "#374151"
                  }}
                >
                  {t}
                </button>
              ))}
            </div>

            <select
              value={formData.partyId}
              onChange={e => setFormData(f => ({ ...f, partyId: e.target.value }))}
              style={{ width: "100%", padding: 10, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13 }}
            >
              <option value="">Select Party</option>
              {(formData.partyType === "Farmer" ? farmers : vendors).map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            <input
              type="number"
              placeholder="Amount (₹)"
              value={formData.amount}
              onChange={e => setFormData(f => ({ ...f, amount: e.target.value }))}
              style={{ width: "100%", padding: 10, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, boxSizing: "border-box" }}
            />

            <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
              <button type="button" onClick={handlePrev} style={{ flex: 1, padding: 10, border: "1px solid #E5E7EB", borderRadius: 8, cursor: "pointer", backgroundColor: "#fff" }}>Back</button>
              <button type="button" onClick={handleNext} disabled={!formData.partyId || !formData.amount} style={{ flex: 1, padding: 10, border: "none", borderRadius: 8, cursor: "pointer", backgroundColor: "#0F766E", color: "#fff" }}>Next</button>
            </div>
          </div>
        )}

        {/* Step 2: Adjustment Details (For Journal) */}
        {step === 2 && txnType === "JOURNAL" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Adjustment Details</h3>

            {/* Debit Account */}
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Debit Account</span>
              <select
                value={formData.debitAccountCode}
                onChange={e => setFormData(f => ({ ...f, debitAccountCode: e.target.value }))}
                style={{ width: "100%", padding: 8, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13 }}
              >
                <option value="">Select Debit Account</option>
                {ledgerAccountDefinitions.map(acc => (
                  <option key={acc.accountCode} value={acc.accountCode}>
                    {acc.accountName} ({acc.accountCode})
                  </option>
                ))}
              </select>
            </div>

            {/* Credit Account */}
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Credit Account</span>
              <select
                value={formData.creditAccountCode}
                onChange={e => setFormData(f => ({ ...f, creditAccountCode: e.target.value }))}
                style={{ width: "100%", padding: 8, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13 }}
              >
                <option value="">Select Credit Account</option>
                {ledgerAccountDefinitions.map(acc => (
                  <option key={acc.accountCode} value={acc.accountCode}>
                    {acc.accountName} ({acc.accountCode})
                  </option>
                ))}
              </select>
            </div>

            {/* Amount */}
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Amount (₹)</span>
              <input
                type="number"
                placeholder="Amount (₹)"
                value={formData.amount}
                onChange={e => setFormData(f => ({ ...f, amount: e.target.value }))}
                style={{ width: "100%", padding: 8, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, boxSizing: "border-box" }}
              />
            </div>

            {/* Optional Debit Party */}
            <div style={{ border: "1px solid #F3F4F6", borderRadius: 8, padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#9CA3AF" }}>DEBIT PARTY (OPTIONAL)</span>
              <div style={{ display: "flex", gap: 6 }}>
                {["None", "Farmer", "Vendor"].map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFormData(f => ({ ...f, debitPartyType: t === "None" ? "" : t, debitPartyId: "" }))}
                    style={{
                      flex: 1, padding: "4px 8px", border: "1px solid #E5E7EB", borderRadius: 6, cursor: "pointer", fontSize: 11,
                      backgroundColor: (t === "None" && !formData.debitPartyType) || formData.debitPartyType === t ? "#0F766E" : "#fff",
                      color: (t === "None" && !formData.debitPartyType) || formData.debitPartyType === t ? "#fff" : "#374151"
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {formData.debitPartyType && (
                <select
                  value={formData.debitPartyId}
                  onChange={e => setFormData(f => ({ ...f, debitPartyId: e.target.value }))}
                  style={{ width: "100%", padding: 6, border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12 }}
                >
                  <option value="">Select Party</option>
                  {(formData.debitPartyType === "Farmer" ? farmers : vendors).map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Optional Credit Party */}
            <div style={{ border: "1px solid #F3F4F6", borderRadius: 8, padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#9CA3AF" }}>CREDIT PARTY (OPTIONAL)</span>
              <div style={{ display: "flex", gap: 6 }}>
                {["None", "Farmer", "Vendor"].map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFormData(f => ({ ...f, creditPartyType: t === "None" ? "" : t, creditPartyId: "" }))}
                    style={{
                      flex: 1, padding: "4px 8px", border: "1px solid #E5E7EB", borderRadius: 6, cursor: "pointer", fontSize: 11,
                      backgroundColor: (t === "None" && !formData.creditPartyType) || formData.creditPartyType === t ? "#0F766E" : "#fff",
                      color: (t === "None" && !formData.creditPartyType) || formData.creditPartyType === t ? "#fff" : "#374151"
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {formData.creditPartyType && (
                <select
                  value={formData.creditPartyId}
                  onChange={e => setFormData(f => ({ ...f, creditPartyId: e.target.value }))}
                  style={{ width: "100%", padding: 6, border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 12 }}
                >
                  <option value="">Select Party</option>
                  {(formData.creditPartyType === "Farmer" ? farmers : vendors).map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              )}
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <button type="button" onClick={handlePrev} style={{ flex: 1, padding: 8, border: "1px solid #E5E7EB", borderRadius: 8, cursor: "pointer", backgroundColor: "#fff", fontSize: 13 }}>Back</button>
              <button
                type="button"
                onClick={handleNext}
                disabled={!formData.debitAccountCode || !formData.creditAccountCode || !formData.amount}
                style={{ flex: 1, padding: 8, border: "none", borderRadius: 8, cursor: "pointer", backgroundColor: "#0F766E", color: "#fff", fontSize: 13 }}
              >
                Next
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Payment Mode, Remarks & Attachments */}
        {step === 3 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Review & Submit</h3>

            {txnType !== "JOURNAL" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Payment Mode</span>
                <select
                  value={formData.paymentMode}
                  onChange={e => setFormData(f => ({ ...f, paymentMode: e.target.value }))}
                  style={{ width: "100%", padding: 10, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13 }}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Remarks / Narration</span>
              <input
                type="text"
                placeholder="Remarks / Narration"
                value={formData.note}
                onChange={e => setFormData(f => ({ ...f, note: e.target.value }))}
                style={{ width: "100%", padding: 10, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, boxSizing: "border-box" }}
              />
            </div>

            {/* Attachments input */}
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Attachments (Optional)</span>
              <input
                type="file"
                multiple
                onChange={e => {
                  const files = Array.from(e.target.files || []);
                  setAttachments(files);
                }}
                style={{ fontSize: 12 }}
              />
              {attachments.length > 0 && (
                <div style={{ fontSize: 12, color: "#0F766E", marginTop: 4 }}>
                  Attached: {attachments.map(f => f.name).join(", ")}
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
              <button type="button" onClick={handlePrev} style={{ flex: 1, padding: 10, border: "1px solid #E5E7EB", borderRadius: 8, cursor: "pointer", backgroundColor: "#fff" }}>Back</button>
              <button type="button" onClick={handleSubmit} style={{ flex: 1, padding: 10, border: "none", borderRadius: 8, cursor: "pointer", backgroundColor: "#0F766E", color: "#fff" }}>Submit</button>
            </div>
          </div>
        )}

        {/* Step SUCCESS: Transaction Created */}
        {step === "SUCCESS" && createdVoucher && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, textAlign: "center", padding: "10px 0" }}>
            <div style={{ width: 56, height: 56, borderRadius: "50%", backgroundColor: "#DCFCE7", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <CheckCircle2 size={36} color="#166534" />
            </div>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 4px 0", color: "#111827" }}>Transaction Posted!</h3>
              <p style={{ fontSize: 13, color: "#6B7280", margin: 0 }}>Voucher Number: <b>{createdVoucher.voucherNumber}</b></p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", marginTop: 10 }}>
              <button
                type="button"
                onClick={() => {
                  window.open(`/voucher/${createdVoucher.id}/print`, "_blank");
                }}
                style={{
                  width: "100%", padding: "12px 14px", border: "1px solid #E5E7EB", borderRadius: 10, backgroundColor: "#fff",
                  color: "#374151", fontSize: 13, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6
                }}
              >
                <FileText size={15} /> Print/View Digital Receipt
              </button>

              <button
                type="button"
                onClick={onClose}
                style={{
                  width: "100%", padding: "12px 14px", border: "none", borderRadius: 10, backgroundColor: "#0F766E",
                  color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer"
                }}
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── REGISTER TAB ─────────────────────────────────────────────────────────────

function RegisterTab({ vouchers, loading, filterUsers, onRefetch }) {
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [filters, setFilters] = useState({ search: "", voucherType: "", status: "", from: "", to: "", userId: "" });

  const getInitials = (name) => {
    if (!name) return "?";
    const parts = name.split(" ").filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const getAvatarBg = (name) => {
    if (!name) return "#9CA3AF";
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = [
      "#0F766E", "#1E3A8A", "#6D28D9", "#B91C1C", "#C2410C",
      "#047857", "#4338CA", "#A21CAF", "#0369A1", "#5B21B6"
    ];
    return colors[Math.abs(hash) % colors.length];
  };


  const filtered = useMemo(() => {
    if (!vouchers) return [];
    let list = [...vouchers];
    if (filters.voucherType) list = list.filter(v => v.voucherType === filters.voucherType);
    if (filters.status) list = list.filter(v => v.status === filters.status);
    if (filters.userId) list = list.filter(v => v.createdByUserId === filters.userId);
    if (filters.from) list = list.filter(v => v.voucherDate >= filters.from);
    if (filters.to) list = list.filter(v => v.voucherDate <= filters.to);
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(v => [
        v.voucherNumber, v.narration, v.createdByName,
        ...(v.parties || []).map(p => p.name + " " + (p.code || "")),
        ...(v.lots || []).map(l => l.amadNumber + " " + (l.commodity || "")),
      ].join(" ").toLowerCase().includes(q));
    }
    return list;
  }, [vouchers, filters]);

  const totalAmount = useMemo(() => filtered.reduce((s, v) => s + Number(v.totalAmount || 0), 0), [filtered]);

  // Group timeline by Day
  const timelineGroups = useMemo(() => {
    const groups = {};
    (filtered || []).forEach(v => {
      const d = new Date(v.voucherDate);
      const todayStr = new Date().toDateString();
      const yesterdayStr = new Date(Date.now() - 24 * 60 * 60 * 1000).toDateString();

      let key = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
      if (d.toDateString() === todayStr) key = "TODAY";
      else if (d.toDateString() === yesterdayStr) key = "YESTERDAY";

      if (!groups[key]) groups[key] = [];
      groups[key].push(v);
    });
    return groups;
  }, [filtered]);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "16px 20px" }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          {/* Search */}
          <div style={{ flex: "1 1 200px", minWidth: 180 }}>
            <div style={{ position: "relative" }}>
              <Search size={14} color="#9CA3AF" style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
              <input
                type="text"
                placeholder="Search voucher, party, lot…"
                value={filters.search}
                onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
                style={{ width: "100%", paddingLeft: 32, paddingRight: 12, paddingTop: 8, paddingBottom: 8, border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none", boxSizing: "border-box" }}
              />
            </div>
          </div>
          {/* Type filter */}
          <div style={{ flex: "0 0 auto" }}>
            <select value={filters.voucherType} onChange={e => setFilters(f => ({ ...f, voucherType: e.target.value }))}
              style={{ padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none", backgroundColor: "#fff" }}>
              <option value="">All Types</option>
              {Object.entries(VTYPE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          {/* Status filter */}
          <div style={{ flex: "0 0 auto" }}>
            <select value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}
              style={{ padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none", backgroundColor: "#fff" }}>
              <option value="">All Status</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          {/* From */}
          <div style={{ flex: "0 0 auto" }}>
            <input type="date" value={filters.from} onChange={e => setFilters(f => ({ ...f, from: e.target.value }))}
              style={{ padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none" }} />
          </div>
          {/* To */}
          <div style={{ flex: "0 0 auto" }}>
            <input type="date" value={filters.to} onChange={e => setFilters(f => ({ ...f, to: e.target.value }))}
              style={{ padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none" }} />
          </div>
          {/* User filter */}
          {filterUsers?.length > 0 && (
            <div style={{ flex: "0 0 auto" }}>
              <select value={filters.userId} onChange={e => setFilters(f => ({ ...f, userId: e.target.value }))}
                style={{ padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none", backgroundColor: "#fff" }}>
                <option value="">All Users</option>
                {filterUsers.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          )}
          {/* Clear + Refresh */}
          {activeFilterCount > 0 && (
            <button onClick={() => setFilters({ search: "", voucherType: "", status: "", from: "", to: "", userId: "" })}
              style={{ display: "flex", alignItems: "center", gap: 4, padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 12, color: "#6B7280", backgroundColor: "#fff", cursor: "pointer" }}>
              <X size={12} /> Clear
            </button>
          )}
          <button onClick={onRefetch}
            style={{ display: "flex", alignItems: "center", gap: 4, padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 12, color: "#0F766E", backgroundColor: "#fff", cursor: "pointer" }}>
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {/* Summary row */}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <div style={{ padding: "10px 16px", backgroundColor: "#F0FDF4", borderRadius: 8, fontSize: 13, color: "#166534", fontWeight: 600 }}>
          {filtered.length} transaction{filtered.length !== 1 ? "s" : ""}
        </div>
        <div style={{ padding: "10px 16px", backgroundColor: "#EFF6FF", borderRadius: 8, fontSize: 13, color: "#1D4ED8", fontWeight: 600 }}>
          Total: {fmt(totalAmount)}
        </div>
      </div>

      {/* Transaction Timeline (PRD 5.2 Transaction Card Component Specs) */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {loading ? (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "40px", textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>
            Loading transactions…
          </div>
        ) : Object.keys(timelineGroups).length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "40px", textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>
            No transactions match the selected filters.
          </div>
        ) : (
          Object.entries(timelineGroups).map(([dateKey, txns]) => (
            <div key={dateKey} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {/* Date Section Header */}
              <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", letterSpacing: "0.05em", textTransform: "uppercase", paddingLeft: 4, marginTop: 8 }}>
                {dateKey}
              </div>

              {/* Grouped Transaction List */}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {txns.map((v) => {
                  const isIncoming = v.voucherType === "RECEIPT" || v.voucherType === "AMAD_RENT";
                  const party = v.parties?.[0];
                  const partyName = party ? party.name : v.narration || "General Transaction";
                  const hasLot = v.lots?.[0];

                  const statusColors = {
                    PAID: "#16A34A",
                    PENDING: "#D97706",
                    CANCELLED: "#DC2626"
                  };
                  const statusColor = statusColors[v.status] || "#6B7280";

                  return (
                    <div
                      key={v.id}
                      className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-gray-300"
                      style={{
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        transition: "all 0.15s"
                      }}
                    >
                      {/* Main Card Body */}
                      <div
                        onClick={() => setSelectedTxn(v)}
                        style={{
                          padding: "14px 18px",
                          display: "flex",
                          alignItems: "center",
                          gap: 14,
                          cursor: "pointer"
                        }}
                      >
                        {/* Left: Avatar with initials */}
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 22,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                            backgroundColor: getAvatarBg(partyName),
                            color: "#fff",
                            fontWeight: 700,
                            fontSize: 14,
                            boxShadow: "0 2px 4px rgba(0,0,0,0.04)"
                          }}
                        >
                          {getInitials(partyName)}
                        </div>

                        {/* Middle & Right details */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                              {partyName}
                            </span>
                            {(() => {
                              const fmtCfg = getVoucherAmountFormat(v.voucherType);
                              return (
                                <span style={{ fontSize: 16, fontWeight: 700, color: fmtCfg.color }}>
                                  {fmtCfg.prefix}{fmt(v.totalAmount)}
                                </span>
                              );
                            })()}
                          </div>

                          {/* Body description / commodity / mode */}
                          <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4, textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                            {v.narration || "No remarks"}
                            {hasLot && (
                              <span style={{ color: "#0F766E", fontWeight: 600 }}>
                                &nbsp;&bull;&nbsp;Lot: {v.lots[0].commodity} ({v.lots[0].quantity || v.lots[0].packetCount || 0} bags)
                              </span>
                            )}
                          </div>

                          {/* Metadata row */}
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, fontSize: 11 }}>
                            <span style={{ color: "#9CA3AF", display: "flex", alignItems: "center", gap: 6 }}>
                              <span style={{ fontFamily: "monospace", padding: "1px 5px", borderRadius: 4, backgroundColor: "#F3F4F6", color: "#4B5563", fontWeight: 600 }}>
                                {v.voucherNumber}
                              </span>
                              <span>&bull;</span>
                              <span>{v.paymentMode || "Cash"}</span>
                              <span>&bull;</span>
                              <span>by {v.createdByName || "System"}</span>
                            </span>
                            <span style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 600, color: statusColor }}>
                              <span style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor }} />
                              {v.status}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Footer Actions (PRD 5.2 Specifications Footer Actions) */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          display: "flex",
                          borderTop: "1px solid #F3F4F6",
                          padding: "10px 18px",
                          gap: 16,
                          fontSize: 11,
                          color: "#4B5563",
                          backgroundColor: "#FAFBFB"
                        }}
                      >
                        <button
                          onClick={() => setSelectedTxn(v)}
                          style={{ border: "none", backgroundColor: "transparent", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, color: "#0F766E", fontWeight: 700 }}
                        >
                          <Eye size={12} /> View Details
                        </button>
                        <button
                          onClick={() => {
                            window.open(`/voucher/${v.id}/print`, "_blank");
                          }}
                          style={{ border: "none", backgroundColor: "transparent", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, color: "#4B5563", fontWeight: 600 }}
                        >
                          <FileText size={12} /> Print Receipt
                        </button>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(window.location.origin + "/voucher/" + v.id + "/print");
                            alert("Voucher receipt link copied to clipboard!");
                          }}
                          style={{ border: "none", backgroundColor: "transparent", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, color: "#4B5563", fontWeight: 600 }}
                        >
                          <PlusCircle size={12} /> Share
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Detailed Transaction Drawer Modal */}
      {selectedTxn && (
        <TransactionDrawer txn={selectedTxn} onClose={() => setSelectedTxn(null)} />
      )}


    </div>
  );
}

// ─── ENTRY TAB ────────────────────────────────────────────────────────────────

const EMPTY_FORM = {
  voucherDate: new Date().toISOString().slice(0, 10),
  amount: "",
  partyType: "Vendor",
  partyId: "",
  counterAccountCode: LEDGER_ACCOUNT_CODES.CASH,
  debitAccountCode: LEDGER_ACCOUNT_CODES.CASH,
  creditAccountCode: LEDGER_ACCOUNT_CODES.BANK,
  debitPartyType: "",
  debitPartyId: "",
  creditPartyType: "",
  creditPartyId: "",
  lotId: "",
  reference: "",
  note: "",
};

function EntryTab({ farmers, vendors, lots, onSuccess }) {
  const [entryType, setEntryType] = useState("RECEIPT");
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [successMsg, setSuccessMsg] = useState(null);

  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target ? e.target.value : e }));
  const setVal = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const farmerOptions = useMemo(() => (farmers || []).map(f => ({ value: f.id, label: `${f.name} (${f.accountNumber || ""})` })), [farmers]);
  const vendorOptions = useMemo(() => (vendors || []).map(v => ({ value: v.id, label: `${v.name} (${v.vendorCode || ""})` })), [vendors]);
  // normalizeAmadEntry uses id=amadNumber, lotId=dbId
  const lotOptions = useMemo(() => (lots || []).map(l => ({ value: l.lotId, label: `${l.id} — ${l.commodity}` })), [lots]);
  const allLedgerOptions = ledgerAccountDefinitions.map(a => ({ value: a.accountCode, label: a.accountName }));

  const partyOptions = form.partyType === "Farmer" ? farmerOptions : vendorOptions;
  const debitPartyOptions = form.debitPartyType === "Farmer" ? farmerOptions : vendorOptions;
  const creditPartyOptions = form.creditPartyType === "Farmer" ? farmerOptions : vendorOptions;

  const selectedType = ENTRY_TYPES.find(e => e.id === entryType);

  // Live preview rows
  const previewRows = useMemo(() => {
    const amount = parseFloat(form.amount) || 0;
    const amtStr = amount > 0 ? `₹${amount.toLocaleString("en-IN")}` : "₹—";
    if (entryType === "RECEIPT" || entryType === "PAYMENT") {
      const counterLabel = form.counterAccountCode === LEDGER_ACCOUNT_CODES.BANK ? "Bank Account" : "Cash In Hand";
      const partyLabel = form.partyType === "Farmer" ? "Farmer" : "Vendor";
      if (entryType === "RECEIPT") {
        return [
          { account: counterLabel, debit: amtStr, credit: "—" },
          { account: `${partyLabel} Receivable`, debit: "—", credit: amtStr },
        ];
      } else {
        return [
          { account: `${partyLabel} Payable`, debit: amtStr, credit: "—" },
          { account: counterLabel, debit: "—", credit: amtStr },
        ];
      }
    }
    if (entryType === "CONTRA") {
      const debitLabel = allLedgerOptions.find(o => o.value === form.debitAccountCode)?.label || form.debitAccountCode;
      const creditLabel = allLedgerOptions.find(o => o.value === form.creditAccountCode)?.label || form.creditAccountCode;
      return [
        { account: debitLabel, debit: amtStr, credit: "—" },
        { account: creditLabel, debit: "—", credit: amtStr },
      ];
    }
    if (entryType === "JOURNAL") {
      const debitLabel = allLedgerOptions.find(o => o.value === form.debitAccountCode)?.label || form.debitAccountCode || "Debit Account";
      const creditLabel = allLedgerOptions.find(o => o.value === form.creditAccountCode)?.label || form.creditAccountCode || "Credit Account";
      return [
        { account: debitLabel, debit: amtStr, credit: "—" },
        { account: creditLabel, debit: "—", credit: amtStr },
      ];
    }
    return [];
  }, [entryType, form]);

  function validate() {
    const e = {};
    if (!form.amount || isNaN(Number(form.amount)) || Number(form.amount) <= 0) e.amount = "Enter a valid amount";
    if ((entryType === "RECEIPT" || entryType === "PAYMENT") && !form.partyId) e.partyId = "Select a party";
    if (entryType === "CONTRA" && form.debitAccountCode === form.creditAccountCode) e.creditAccountCode = "Choose different accounts";
    if (entryType === "JOURNAL") {
      if (!form.debitAccountCode) e.debitAccountCode = "Required";
      if (!form.creditAccountCode) e.creditAccountCode = "Required";
      if (form.debitAccountCode && form.debitAccountCode === form.creditAccountCode) e.creditAccountCode = "Choose different accounts";
    }
    return e;
  }

  async function handleSubmit() {
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    setErrors({});
    setSaving(true);
    setSuccessMsg(null);
    try {
      const payload = { voucherType: entryType, ...form };
      if (payload.amount) payload.amount = parseFloat(payload.amount);
      if (!payload.lotId) delete payload.lotId;
      if (!payload.reference) delete payload.reference;
      if (!payload.note) delete payload.note;
      // Clean up fields not needed for this type
      if (entryType !== "JOURNAL") {
        delete payload.debitPartyType; delete payload.debitPartyId;
        delete payload.creditPartyType; delete payload.creditPartyId;
      }
      if (entryType === "RECEIPT" || entryType === "PAYMENT") {
        delete payload.debitAccountCode; delete payload.creditAccountCode;
      }
      if (entryType === "CONTRA") {
        delete payload.partyType; delete payload.partyId; delete payload.counterAccountCode;
      }
      if (entryType === "JOURNAL") {
        delete payload.partyType; delete payload.partyId; delete payload.counterAccountCode;
      }
      const result = await entityService.createManualVoucher(payload);
      setSuccessMsg(`Voucher ${result.voucherNumber} created successfully.`);
      setForm(EMPTY_FORM);
      onSuccess?.();
    } catch (err) {
      setErrors({ submit: err?.message || "Failed to create voucher. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Type selector */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: "#374151", marginBottom: 14 }}>Select Transaction Type</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          {ENTRY_TYPES.map(type => {
            const active = entryType === type.id;
            return (
              <button key={type.id} onClick={() => { setEntryType(type.id); setErrors({}); setSuccessMsg(null); }}
                style={{
                  padding: "16px 18px", borderRadius: 10, textAlign: "left", cursor: "pointer", transition: "all 0.15s",
                  border: active ? `2px solid ${type.accent}` : "2px solid #E5E7EB",
                  backgroundColor: active ? type.bg : "#FAFAFA",
                }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: active ? type.accent : "#E5E7EB", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <type.Icon size={16} color={active ? "#fff" : "#6B7280"} />
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 14, color: active ? type.color : "#374151" }}>{type.label}</span>
                </div>
                <div style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.4 }}>{type.tagline}</div>
              </button>
            );
          })}
        </div>
        <div style={{ marginTop: 14, padding: "12px 16px", backgroundColor: "#F9FAFB", borderRadius: 8, fontSize: 12, color: "#6B7280", lineHeight: 1.5 }}>
          <ShieldCheck size={13} style={{ display: "inline", marginRight: 6, color: "#0F766E" }} />
          {selectedType?.description}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 20, alignItems: "start" }}>
        {/* Form */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: "#111827", marginBottom: 18 }}>
            {selectedType?.label} Details
          </div>

          {successMsg && (
            <div style={{ padding: "12px 16px", backgroundColor: "#DCFCE7", borderRadius: 8, color: "#166534", fontSize: 13, fontWeight: 600, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
              <CheckCircle2 size={15} /> {successMsg}
            </div>
          )}
          {errors.submit && (
            <div style={{ padding: "12px 16px", backgroundColor: "#FEE2E2", borderRadius: 8, color: "#991B1B", fontSize: 13, fontWeight: 600, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
              <TriangleAlert size={15} /> {errors.submit}
            </div>
          )}

          <FormGroup>
            <FormField label="Transaction Date" required>
              <UiTextInput type="date" value={form.voucherDate} onChange={set("voucherDate")} />
            </FormField>
            <FormField label="Amount (₹)" required error={errors.amount}>
              <UiTextInput type="number" min="0" step="0.01" placeholder="0.00" value={form.amount} onChange={set("amount")} />
            </FormField>
          </FormGroup>

          {/* RECEIPT / PAYMENT fields */}
          {(entryType === "RECEIPT" || entryType === "PAYMENT") && (
            <>
              <FormGroup>
                <FormField label="Party Type" required>
                  <UiSelectInput value={form.partyType} onChange={set("partyType")}
                    options={PARTY_TYPES} placeholder="Select party type" />
                </FormField>
                <FormField label={form.partyType === "Farmer" ? "Farmer" : "Vendor"} required error={errors.partyId}>
                  <UiSelectInput value={form.partyId} onChange={set("partyId")}
                    options={partyOptions} placeholder={`Select ${form.partyType}`} />
                </FormField>
              </FormGroup>
              <FormGroup>
                <FormField label="Cash / Bank Account" required>
                  <UiSelectInput value={form.counterAccountCode} onChange={set("counterAccountCode")}
                    options={COUNTER_ACCOUNTS} placeholder="Select account" />
                </FormField>
                <FormField label="Linked Lot (optional)">
                  <UiSelectInput value={form.lotId} onChange={set("lotId")}
                    options={[{ value: "", label: "— No lot —" }, ...lotOptions]} placeholder="Select lot" />
                </FormField>
              </FormGroup>
            </>
          )}

          {/* CONTRA fields */}
          {entryType === "CONTRA" && (
            <FormGroup>
              <FormField label="Debit Account (Money Coming Into)" required>
                <UiSelectInput value={form.debitAccountCode} onChange={set("debitAccountCode")}
                  options={COUNTER_ACCOUNTS} placeholder="Select account" />
              </FormField>
              <FormField label="Credit Account (Money Going Out Of)" required error={errors.creditAccountCode}>
                <UiSelectInput value={form.creditAccountCode} onChange={set("creditAccountCode")}
                  options={COUNTER_ACCOUNTS} placeholder="Select account" />
              </FormField>
            </FormGroup>
          )}

          {/* JOURNAL fields */}
          {entryType === "JOURNAL" && (
            <>
              <FormGroup>
                <FormField label="Debit Account" required error={errors.debitAccountCode}>
                  <UiSelectInput value={form.debitAccountCode} onChange={set("debitAccountCode")}
                    options={allLedgerOptions} placeholder="Select account" />
                </FormField>
                <FormField label="Debit Party (optional)">
                  <div style={{ display: "flex", gap: 6 }}>
                    <div style={{ width: 110, flexShrink: 0 }}>
                      <UiSelectInput value={form.debitPartyType} onChange={set("debitPartyType")}
                        options={[{ value: "", label: "None" }, ...PARTY_TYPES]} placeholder="Type" />
                    </div>
                    {form.debitPartyType && (
                      <div style={{ flex: 1 }}>
                        <UiSelectInput value={form.debitPartyId} onChange={set("debitPartyId")}
                          options={debitPartyOptions} placeholder={`Select ${form.debitPartyType}`} />
                      </div>
                    )}
                  </div>
                </FormField>
              </FormGroup>
              <FormGroup>
                <FormField label="Credit Account" required error={errors.creditAccountCode}>
                  <UiSelectInput value={form.creditAccountCode} onChange={set("creditAccountCode")}
                    options={allLedgerOptions} placeholder="Select account" />
                </FormField>
                <FormField label="Credit Party (optional)">
                  <div style={{ display: "flex", gap: 6 }}>
                    <div style={{ width: 110, flexShrink: 0 }}>
                      <UiSelectInput value={form.creditPartyType} onChange={set("creditPartyType")}
                        options={[{ value: "", label: "None" }, ...PARTY_TYPES]} placeholder="Type" />
                    </div>
                    {form.creditPartyType && (
                      <div style={{ flex: 1 }}>
                        <UiSelectInput value={form.creditPartyId} onChange={set("creditPartyId")}
                          options={creditPartyOptions} placeholder={`Select ${form.creditPartyType}`} />
                      </div>
                    )}
                  </div>
                </FormField>
              </FormGroup>
              <FormField label="Linked Lot (optional)">
                <UiSelectInput value={form.lotId} onChange={set("lotId")}
                  options={[{ value: "", label: "— No lot —" }, ...lotOptions]} placeholder="Select lot" />
              </FormField>
            </>
          )}

          <FormGroup>
            <FormField label="Reference / Cheque No. (optional)">
              <UiTextInput placeholder="e.g. CHQ-001234" value={form.reference} onChange={set("reference")} />
            </FormField>
          </FormGroup>
          <FormField label="Narration / Note (optional)">
            <UiTextArea rows={2} placeholder="Describe the purpose of this entry…" value={form.note} onChange={set("note")} />
          </FormField>
        </div>

        {/* Preview Panel */}
        <div style={{ width: 300, flexShrink: 0 }}>
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "18px 20px" }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: "#374151", marginBottom: 14, display: "flex", alignItems: "center", gap: 6 }}>
              <FileText size={13} color="#0F766E" /> Entry Preview
            </div>
            <div style={{ fontFamily: "monospace", fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", color: "#9CA3AF", borderBottom: "1px solid #E5E7EB", paddingBottom: 6, marginBottom: 8 }}>
                <span style={{ flex: 1 }}>Account</span>
                <span style={{ width: 60, textAlign: "right" }}>Dr</span>
                <span style={{ width: 60, textAlign: "right" }}>Cr</span>
              </div>
              {previewRows.map((row, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: i < previewRows.length - 1 ? "1px dashed #F3F4F6" : "none" }}>
                  <span style={{ flex: 1, color: "#374151", fontSize: 11, lineHeight: 1.3 }}>{row.account}</span>
                  <span style={{ width: 60, textAlign: "right", color: row.debit !== "—" ? "#166534" : "#D1D5DB", fontWeight: row.debit !== "—" ? 700 : 400 }}>{row.debit}</span>
                  <span style={{ width: 60, textAlign: "right", color: row.credit !== "—" ? "#991B1B" : "#D1D5DB", fontWeight: row.credit !== "—" ? 700 : 400 }}>{row.credit}</span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 16, padding: "10px 12px", backgroundColor: "#F9FAFB", borderRadius: 8, fontSize: 11, color: "#6B7280" }}>
              Every transaction is double-entry: total debits always equal total credits.
            </div>
          </div>
        </div>
      </div>

      <StickyActionBar>
        <Button type="submit" disabled={saving} onClick={handleSubmit}>
          <PlusCircle size={15} />
          {saving ? "Creating…" : `Create ${selectedType?.label} Transaction`}
        </Button>
      </StickyActionBar>
    </div>
  );
}

// ─── PERFORMANCE TAB ──────────────────────────────────────────────────────────

function PerformanceTab() {
  const { data: perf, loading } = useFetch(() => entityService.getVoucherPerformance(), []);

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF" }}>Loading…</div>;
  if (!perf) return null;

  const { users = [], matrix = {} } = perf;
  const voucherTypes = Object.keys(VTYPE);

  const userTotals = users.map(u => ({
    ...u,
    total: voucherTypes.reduce((s, t) => s + (matrix[u.id]?.[t]?.count || 0), 0),
    amount: voucherTypes.reduce((s, t) => s + (matrix[u.id]?.[t]?.amount || 0), 0),
  })).sort((a, b) => b.total - a.total);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: "#111827", marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
          <Users size={15} color="#0F766E" /> Staff Voucher Activity
        </div>
        {users.length === 0 ? (
          <div style={{ textAlign: "center", color: "#9CA3AF", padding: "30px 0", fontSize: 13 }}>No user data available</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #E5E7EB", backgroundColor: "#F9FAFB" }}>
                  <th className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 14px", fontSize: 11 }}>Staff Member</th>
                  {voucherTypes.filter(t => users.some(u => matrix[u.id]?.[t]?.count)).map(t => (
                    <th key={t} className="text-right font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 14px", fontSize: 10, whiteSpace: "nowrap" }}>
                      {VTYPE[t]?.label || t}
                    </th>
                  ))}
                  <th className="text-right font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 14px", fontSize: 11 }}>Total</th>
                  <th className="text-right font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 14px", fontSize: 11 }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {userTotals.map(u => {
                  const usedTypes = voucherTypes.filter(t => users.some(usr => matrix[usr.id]?.[t]?.count));
                  return (
                    <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{u.name}</div>
                        <div style={{ fontSize: 11, color: "#9CA3AF" }}>{u.role}</div>
                      </td>
                      {usedTypes.map(t => (
                        <td key={t} style={{ padding: "12px 14px", textAlign: "right" }}>
                          {matrix[u.id]?.[t]?.count
                            ? <span style={{ fontSize: 12, fontWeight: 700, color: VTYPE[t]?.color || "#374151" }}>{matrix[u.id][t].count}</span>
                            : <span style={{ fontSize: 12, color: "#D1D5DB" }}>—</span>}
                        </td>
                      ))}
                      <td style={{ padding: "12px 14px", textAlign: "right" }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: "#0F766E" }}>{u.total}</span>
                      </td>
                      <td style={{ padding: "12px 14px", textAlign: "right" }}>
                        <span style={{ fontSize: 12, color: "#374151" }}>{fmt(u.amount)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────

export default function Voucher() {
  const [activeTab, setActiveTab] = useState("overview");
  const [showEntryWizard, setShowEntryWizard] = useState(false);

  const { data: voucherData, loading: loadingVouchers, refetch: refetchVouchers } =
    useFetch(() => entityService.getVouchers({}), []);

  const { data: farmersData } = useFetch(() => entityService.getFarmers(), []);
  const { data: vendorsData } = useFetch(() => entityService.getVendors(), []);
  const { data: lotsData } = useFetch(() => entityService.getAmadLots(), []);

  const vouchers = voucherData?.vouchers || [];
  const filterUsers = voucherData?.filters?.users || [];
  const farmers = farmersData?.farmers || farmersData || [];
  const vendors = vendorsData?.vendors || vendorsData || [];
  const lots = lotsData?.lots || lotsData || [];

  const handleEntrySuccess = useCallback(() => {
    refetchVouchers();
    setActiveTab("register");
  }, [refetchVouchers]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <PageHero
        title="Transaction Workspace"
        description="Complete financial records — storage rent, dispatch billing, vendor receipts, farmer payments and manual adjustments."
        badge="Finance"
        badgeIcon={Receipt}
        tone="green"
      />

      <PageTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} tone="green" />

      {activeTab === "overview" && (
        <OverviewTab vouchers={vouchers} loading={loadingVouchers} />
      )}
      {activeTab === "register" && (
        <RegisterTab
          vouchers={vouchers}
          loading={loadingVouchers}
          filterUsers={filterUsers}
          onRefetch={refetchVouchers}
        />
      )}
      {activeTab === "entry" && (
        <EntryTab
          farmers={farmers}
          vendors={vendors}
          lots={lots}
          onSuccess={handleEntrySuccess}
        />
      )}
      {activeTab === "performance" && (
        <PerformanceTab />
      )}

      {/* Floating Action Button (FAB) for New Transaction (PRD 5.1/5.2 Dashboard Layout Specs) */}
      {activeTab !== "entry" && (
        <button
          onClick={() => setShowEntryWizard(true)}
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            padding: "12px 20px",
            borderRadius: 30,
            backgroundColor: "#0F766E",
            color: "#fff",
            border: "none",
            boxShadow: "0 4px 14px rgba(15, 118, 110, 0.4)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            zIndex: 40,
            fontWeight: 700,
            fontSize: 13,
            transition: "transform 0.15s, background-color 0.15s"
          }}
          className="hover:scale-105 active:scale-95"
        >
          <Plus size={16} /> NEW TRANSACTION
        </button>
      )}

      {/* New Transaction Step Wizard Modal overlay */}
      {showEntryWizard && (
        <TransactionWizardModal
          onClose={() => setShowEntryWizard(false)}
          onSuccess={handleEntrySuccess}
        />
      )}
    </div>
  );
}
