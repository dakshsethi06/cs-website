"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRightLeft,
  BarChart3,
  Building2,
  ChevronRight,
  IndianRupee,
  Package,
  Receipt,
  Store,
  Tractor,
  Truck,
  Wallet,
} from "lucide-react";
import entityService from "../services/entityService";
import useFetch from "../hooks/useFetch";
import { LEDGER_ACCOUNT_CODES } from "../lib/ledgerAccounts";

const receivableAccountCodes = new Set([
  LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
  LEDGER_ACCOUNT_CODES.VENDOR_RECEIVABLE,
  LEDGER_ACCOUNT_CODES.LOAN_RECEIVABLE,
]);

function fmt(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

function fmtDate(d) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

const TABS = [
  { id: "summary", label: "Financial Summary", icon: BarChart3 },
  { id: "transactions", label: "Transactions", icon: ArrowRightLeft },
  { id: "ledger", label: "Accounting Ledger", icon: Receipt },
];

export default function LotLedger() {
  const params = useParams();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("summary");
  const [ledgerView, setLedgerView] = useState("receivable");
  const lotId = Array.isArray(params?.lotId) ? params.lotId[0] : params?.lotId;

  const { data: summary, loading: summaryLoading, error: summaryError } = useFetch(
    () => entityService.getLotSummary(lotId),
    [lotId]
  );
  const { data: ledgerData, loading: ledgerLoading, error: ledgerError } = useFetch(
    () => entityService.getLotLedger(lotId),
    [lotId]
  );

  const lot = summary?.lot || ledgerData?.lot;

  const filteredEntries = useMemo(() => {
    const entries = ledgerData?.entries || [];
    const relevantEntries = entries.filter((entry) => {
      const isReceivableEntry = receivableAccountCodes.has(entry.ledgerAccountCode);
      return ledgerView === "receivable" ? isReceivableEntry : !isReceivableEntry;
    });
    let runningBalance = 0;
    return relevantEntries.map((entry) => {
      runningBalance += Number(entry.debitAmount || 0) - Number(entry.creditAmount || 0);
      return { ...entry, runningBalance };
    });
  }, [ledgerData, ledgerView]);

  const ledgerSummary = useMemo(() => {
    const totalDebit = filteredEntries.reduce((sum, e) => sum + Number(e.debitAmount || 0), 0);
    const totalCredit = filteredEntries.reduce((sum, e) => sum + Number(e.creditAmount || 0), 0);
    return { totalDebit, totalCredit, netBalance: totalDebit - totalCredit };
  }, [filteredEntries]);

  const loading = summaryLoading && ledgerLoading;
  const error = summaryError && ledgerError;

  if (loading) {
    return <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: 28, height: 520 }} />;
  }
  if (error) {
    return <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "16px 18px" }}>{error}</div>;
  }
  if (!lot) {
    return <div className="bg-gray-50 border border-gray-200 rounded-xl text-gray-600" style={{ padding: "16px 18px" }}>Lot not found.</div>;
  }

  const lotStatusColor = { STORED: "#166534", DISPATCHED: "#1D4ED8", CANCELLED: "#B91C1C" }[lot.status] || "#4B5563";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Hero Banner */}
      <div className="rounded-xl overflow-hidden" style={{ padding: 28, color: "#F8FAFC", background: "linear-gradient(135deg, #0F172A 0%, #12314C 44%, #0F766E 100%)" }}>
        <button type="button" onClick={() => router.push("/voucher")} className="inline-flex items-center gap-2 rounded-full bg-white/10 text-white" style={{ padding: "8px 12px", fontSize: 13, marginBottom: 16 }}>
          <ArrowLeft className="w-4 h-4" /> Back to Voucher
        </button>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div>
            <div className="inline-flex items-center rounded-full" style={{ gap: 8, padding: "7px 12px", backgroundColor: "rgba(255,255,255,0.12)", fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 14 }}>
              <Package className="w-3.5 h-3.5" /> Lot Ledger
            </div>
            <h1 style={{ fontSize: 30, fontWeight: 700 }}>{lot.amadNumber}</h1>
            <p style={{ fontSize: 14, color: "rgba(248,250,252,0.78)", marginTop: 6 }}>
              {lot.commodity}{lot.variety && lot.variety !== "-" ? ` • ${lot.variety}` : ""} • {lot.packets} packets • {lot.room} / {lot.rack}
            </p>
            {lot.farmer && (
              <p style={{ fontSize: 13, color: "rgba(248,250,252,0.65)", marginTop: 4 }}>
                <Tractor className="w-3.5 h-3.5 inline mr-1" />{lot.farmer.name} ({lot.farmer.code})
              </p>
            )}
          </div>
          <span className="rounded-full font-semibold text-sm" style={{ padding: "6px 16px", backgroundColor: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)", height: "fit-content" }}>
            {lot.status}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1" style={{ width: "fit-content" }}>
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="inline-flex items-center gap-2 rounded-lg text-sm font-semibold transition-all"
              style={{
                padding: "9px 18px",
                backgroundColor: active ? "#0F766E" : "transparent",
                color: active ? "#fff" : "#6B7280",
                border: "none",
                cursor: "pointer",
              }}
            >
              <Icon size={15} /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: SUMMARY ─────────────────────────────────────── */}
      {activeTab === "summary" && summary && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>

            {/* Farmer Settlement */}
            <SummaryCard
              title="Farmer Settlement"
              icon={Tractor}
              accent="#DCFCE7"
              iconColor="#166534"
              question="How much will the farmer receive?"
            >
              <SummaryRow label="Sale Value (Nikasi)" value={fmt(summary.farmerSettlement.totalSaleValue)} />
              {summary.farmerSettlement.advanceReceived > 0 && (
                <SummaryRow label="Advance Received" value={`−${fmt(summary.farmerSettlement.advanceReceived)}`} negative />
              )}
              <SummaryRow label="Storage Rent" value={`−${fmt(summary.farmerSettlement.storageRent)}`} negative />
              {summary.farmerSettlement.loadingUnloadingCharges > 0 && (
                <SummaryRow label="Loading / Unloading Charges" value={`−${fmt(summary.farmerSettlement.loadingUnloadingCharges)}`} negative />
              )}
              {summary.farmerSettlement.otherCharges > 0 && (
                <SummaryRow label="Other Charges" value={`−${fmt(summary.farmerSettlement.otherCharges)}`} negative />
              )}
              <div style={{ borderTop: "1px solid #E5E7EB", marginTop: 10, paddingTop: 10 }}>
                <SummaryRow label="Net Payable to Farmer" value={fmt(summary.farmerSettlement.netPayable)} bold />
                <SummaryRow label="Paid" value={fmt(summary.farmerSettlement.paid)} accent="#166534" />
                <SummaryRow label="Remaining" value={fmt(summary.farmerSettlement.remaining)} bold accent={summary.farmerSettlement.remaining > 0 ? "#B91C1C" : "#166534"} />
              </div>
            </SummaryCard>

            {/* Storage Earnings */}
            <SummaryCard
              title="Cold Storage Earnings"
              icon={Building2}
              accent="#DBEAFE"
              iconColor="#1D4ED8"
              question="How much did the storage earn?"
            >
              <SummaryRow label="Storage Rent" value={fmt(summary.storageEarnings.storageRent)} />
              <SummaryRow label="Loading / Unloading Charges" value={fmt(summary.storageEarnings.otherCharges)} />
              <div style={{ borderTop: "1px solid #E5E7EB", marginTop: 10, paddingTop: 10 }}>
                <SummaryRow label="Total Income" value={fmt(summary.storageEarnings.totalIncome)} bold />
                <SummaryRow label="Collected (from Vendor)" value={fmt(summary.storageEarnings.collected)} accent="#166534" />
                <SummaryRow label="Paid to Farmer" value={fmt(summary.storageEarnings.paidToFarmer)} accent="#1D4ED8" />
                <SummaryRow label="Outstanding" value={fmt(summary.storageEarnings.outstanding)} accent={summary.storageEarnings.outstanding > 0 ? "#B45309" : "#166534"} />
              </div>
            </SummaryCard>
          </div>

          {/* Vendor Payment Cards */}
          {summary.vendorSummaries.length > 0 && (
            <div>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 12 }}>Vendor Payments</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
                {summary.vendorSummaries.map((vs) => (
                  <SummaryCard
                    key={vs.saudaId}
                    title={vs.vendor?.name || "Unknown Vendor"}
                    icon={Store}
                    accent="#FEF3C7"
                    iconColor="#B45309"
                    question={`Sauda ${vs.saudaNumber} • ${vs.packets} pkts @ ₹${Number(vs.ratePerQtl).toFixed(0)}/Qtl`}
                  >
                    <SummaryRow label="Purchase Value" value={fmt(vs.purchaseValue)} />
                    <SummaryRow label="Advance Paid" value={`−${fmt(vs.advancePaid)}`} negative />
                    <div style={{ borderTop: "1px solid #E5E7EB", marginTop: 10, paddingTop: 10 }}>
                      <SummaryRow label="Remaining Due" value={fmt(vs.remainingDue)} bold accent={vs.remainingDue > 0 ? "#B45309" : "#166534"} />
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <StatusBadge status={vs.settlementStatus} />
                    </div>
                  </SummaryCard>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: TRANSACTIONS ─────────────────────────────────── */}
      {activeTab === "transactions" && summary && (
        <div className="bg-white rounded-xl border border-gray-200" style={{ overflow: "hidden" }}>
          <div style={{ padding: "20px 24px", borderBottom: "1px solid #F3F4F6" }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Transaction Timeline</h2>
            <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>All movements for this lot in chronological order.</p>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #E5E7EB", backgroundColor: "#F9FAFB" }}>
                  {["Type", "Date", "Number", "Packets", "Weight", "Party", "Amount", "Status"].map((h) => (
                    <th key={h} style={{ padding: "10px 16px", fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "left" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.transactions.map((tx) => {
                  const typeConfig = {
                    AMAD: { bg: "#DBEAFE", color: "#1D4ED8", icon: Package },
                    SAUDA: { bg: "#FEF3C7", color: "#B45309", icon: Store },
                    NIKASI: { bg: "#DCFCE7", color: "#166534", icon: Truck },
                    CHARGE: { bg: "#FEE2E2", color: "#B91C1C", icon: IndianRupee },
                    PAYMENT: { bg: "#E0E7FF", color: "#4338CA", icon: Wallet },
                  }[tx.type] || { bg: "#F3F4F6", color: "#6B7280", icon: Receipt };
                  const Icon = typeConfig.icon;
                  return (
                    <tr key={tx.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td style={{ padding: "12px 16px" }}>
                        <span className="inline-flex items-center gap-1.5 rounded-full text-xs font-semibold px-2.5 py-1" style={{ backgroundColor: typeConfig.bg, color: typeConfig.color }}>
                          <Icon size={11} /> {tx.label}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", fontSize: 13, color: "#4B5563" }}>{fmtDate(tx.date)}</td>
                      <td style={{ padding: "12px 16px", fontSize: 13, fontWeight: 600, color: "#111827" }}>{tx.number}</td>
                      <td style={{ padding: "12px 16px", fontSize: 13, color: "#4B5563" }}>{tx.packets ?? "-"}</td>
                      <td style={{ padding: "12px 16px", fontSize: 13, color: "#4B5563" }}>{tx.weightQtl != null ? `${Number(tx.weightQtl).toFixed(1)} Qtl` : "-"}</td>
                      <td style={{ padding: "12px 16px", fontSize: 13, color: "#4B5563" }}>{tx.party?.name || "-"}</td>
                      <td style={{ padding: "12px 16px", fontSize: 13, fontWeight: 600, color: tx.amount ? "#111827" : "#9CA3AF" }}>{tx.amount != null ? fmt(tx.amount) : "-"}</td>
                      <td style={{ padding: "12px 16px" }}>
                        <StatusBadge status={tx.status} />
                      </td>
                    </tr>
                  );
                })}
                {!summary.transactions.length && (
                  <tr><td colSpan={8} style={{ padding: "28px 16px", textAlign: "center", fontSize: 13, color: "#9CA3AF" }}>No transactions recorded for this lot yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 3: ACCOUNTING LEDGER ────────────────────────────── */}
      {activeTab === "ledger" && (
        <>
          {ledgerLoading ? (
            <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: 28, height: 200 }} />
          ) : ledgerError ? (
            <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "16px 18px" }}>{ledgerError}</div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
                <MetricCard label="Total Debit" value={fmt(ledgerSummary.totalDebit)} icon={Wallet} />
                <MetricCard label="Total Credit" value={fmt(ledgerSummary.totalCredit)} icon={Wallet} />
                <MetricCard label="Net Balance" value={fmt(ledgerSummary.netBalance)} icon={Wallet} />
                <MetricCard label="Vouchers" value={new Set(filteredEntries.map((e) => e.voucherId)).size} icon={Receipt} />
              </div>

              <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
                <div className="flex items-center justify-between" style={{ marginBottom: 20, gap: 16, flexWrap: "wrap" }}>
                  <div>
                    <h2 style={{ fontSize: 17 }} className="font-semibold text-gray-900">Ledger Entries</h2>
                    <p style={{ fontSize: 13, marginTop: 4 }} className="text-gray-500">
                      {ledgerView === "receivable" ? "Receivable-side postings for this lot." : "Current ledger view, excluding receivable accounts."}
                    </p>
                  </div>
                  <div className="inline-flex items-center rounded-2xl border border-gray-200 bg-[#F8FAFC]" style={{ padding: 4, gap: 4 }}>
                    {[{ id: "receivable", label: "Receivable Ledger" }, { id: "current", label: "Current Ledger" }].map((opt) => {
                      const isActive = ledgerView === opt.id;
                      return (
                        <button key={opt.id} type="button" onClick={() => setLedgerView(opt.id)} className="rounded-xl"
                          style={{ padding: "8px 14px", fontSize: 13, fontWeight: 700, border: "none", cursor: "pointer", backgroundColor: isActive ? "#0F766E" : "transparent", color: isActive ? "#ffffff" : "#4B5563" }}>
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr className="border-b border-gray-200">
                        {["Voucher", "Date", "Type", "Account", "Party", "Debit", "Credit", "Balance"].map((h) => (
                          <th key={h} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 10px", fontSize: 11 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEntries.map((entry) => (
                        <tr key={entry.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td style={{ padding: "14px 10px" }}>
                            <Link href={`/voucher/${entry.voucherId}`} className="font-medium text-[#0F766E]" style={{ fontSize: 13, textDecoration: "none" }}>{entry.voucherNumber}</Link>
                            <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>{entry.narration}</div>
                          </td>
                          <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{entry.voucherDate}</td>
                          <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-700">{entry.voucherType}</td>
                          <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-700">{entry.ledgerAccountName}</td>
                          <td style={{ padding: "14px 10px", fontSize: 13 }}>
                            {entry.party ? <Link href={`/voucher/party-ledger/${entry.party.type.toLowerCase()}/${entry.party.id}`} className="text-[#0F766E]" style={{ textDecoration: "none" }}>{entry.party.name}</Link> : "-"}
                          </td>
                          <td style={{ padding: "14px 10px", fontSize: 13, color: "#166534", fontWeight: 700 }}>{entry.debitAmount ? fmt(entry.debitAmount) : "-"}</td>
                          <td style={{ padding: "14px 10px", fontSize: 13, color: "#B91C1C", fontWeight: 700 }}>{entry.creditAmount ? fmt(entry.creditAmount) : "-"}</td>
                          <td style={{ padding: "14px 10px", fontSize: 13, fontWeight: 700 }} className="text-gray-900">{fmt(entry.runningBalance)}</td>
                        </tr>
                      ))}
                      {!filteredEntries.length && (
                        <tr><td colSpan={8} className="text-center text-gray-500" style={{ padding: "28px 16px", fontSize: 13 }}>No ledger entries found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function SummaryCard({ title, icon: Icon, accent, iconColor, question, children }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon size={18} style={{ color: iconColor }} />
        </div>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{title}</h3>
          <p style={{ fontSize: 12, color: "#9CA3AF", marginTop: 1 }}>{question}</p>
        </div>
      </div>
      <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        {children}
      </div>
    </div>
  );
}

function SummaryRow({ label, value, bold, negative, accent }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ fontSize: 13, color: "#6B7280" }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: bold ? 700 : 500, color: accent || (negative ? "#B91C1C" : "#111827") }}>
        {value}
      </span>
    </div>
  );
}

function StatusBadge({ status }) {
  if (!status) return <span style={{ color: "#9CA3AF", fontSize: 12 }}>-</span>;
  const map = {
    STORED: { bg: "#DCFCE7", color: "#166534" },
    DISPATCHED: { bg: "#DBEAFE", color: "#1D4ED8" },
    CANCELLED: { bg: "#FEE2E2", color: "#B91C1C" },
    OPEN: { bg: "#FEF3C7", color: "#B45309" },
    CLOSED: { bg: "#DCFCE7", color: "#166534" },
    PENDING: { bg: "#FEF3C7", color: "#B45309" },
    COMPLETED: { bg: "#DCFCE7", color: "#166534" },
    SETTLED: { bg: "#DCFCE7", color: "#166534" },
    PARTIAL: { bg: "#FEF3C7", color: "#B45309" },
    RECEIVED: { bg: "#E0E7FF", color: "#4338CA" },
  };
  const cfg = map[status] || { bg: "#F3F4F6", color: "#6B7280" };
  return (
    <span className="rounded-full text-xs font-semibold px-2.5 py-1" style={{ backgroundColor: cfg.bg, color: cfg.color }}>
      {String(status).replace(/_/g, " ")}
    </span>
  );
}

function MetricCard({ label, value, icon: Icon }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "18px 20px" }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
        <p style={{ fontSize: 11 }} className="font-semibold text-gray-400 uppercase tracking-wider">{label}</p>
        <div className="rounded-xl flex items-center justify-center" style={{ width: 34, height: 34, backgroundColor: "#EFF6FF" }}>
          <Icon style={{ color: "#1D4ED8", width: 16, height: 16 }} />
        </div>
      </div>
      <span style={{ fontSize: 22 }} className="font-bold text-gray-900">{value}</span>
    </div>
  );
}
