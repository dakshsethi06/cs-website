"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Wallet, User, Package } from "lucide-react";
import entityService from "../services/entityService";
import useFetch from "../hooks/useFetch";
import { LEDGER_ACCOUNT_CODES } from "../lib/ledgerAccounts";

const receivableAccountCodes = new Set([
  LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
  LEDGER_ACCOUNT_CODES.VENDOR_RECEIVABLE,
  LEDGER_ACCOUNT_CODES.LOAN_RECEIVABLE,
]);

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

export default function PartyLedger() {
  const params = useParams();
  const router = useRouter();
  const [ledgerView, setLedgerView] = useState("receivable");
  const partyType = Array.isArray(params?.partyType) ? params.partyType[0] : params?.partyType;
  const partyId = Array.isArray(params?.partyId) ? params.partyId[0] : params?.partyId;
  const { data, loading, error } = useFetch(() => entityService.getPartyLedger(partyType, partyId), [partyType, partyId]);

  const party = data?.party;
  const entries = data?.entries || [];

  const filteredEntries = useMemo(() => {
    const relevantEntries = entries.filter((entry) => {
      const isReceivableEntry = receivableAccountCodes.has(entry.ledgerAccountCode);
      return ledgerView === "receivable" ? isReceivableEntry : !isReceivableEntry;
    });

    let runningBalance = 0;

    return relevantEntries.map((entry) => {
      runningBalance += Number(entry.debitAmount || 0) - Number(entry.creditAmount || 0);
      return {
        ...entry,
        runningBalance,
      };
    });
  }, [entries, ledgerView]);

  const summary = useMemo(() => {
    const totalDebit = filteredEntries.reduce((sum, entry) => sum + Number(entry.debitAmount || 0), 0);
    const totalCredit = filteredEntries.reduce((sum, entry) => sum + Number(entry.creditAmount || 0), 0);

    return {
      totalDebit,
      totalCredit,
      netBalance: totalDebit - totalCredit,
      voucherCount: new Set(filteredEntries.map((entry) => entry.voucherId)).size,
    };
  }, [filteredEntries]);

  if (loading) {
    return <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: 28, height: 520 }} />;
  }

  if (error) {
    return <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "16px 18px" }}>{error}</div>;
  }

  if (!party) {
    return <div className="bg-gray-50 border border-gray-200 rounded-xl text-gray-600" style={{ padding: "16px 18px" }}>Party ledger not found.</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="rounded-xl overflow-hidden" style={{ padding: 28, color: "#F8FAFC", background: "linear-gradient(135deg, #0F172A 0%, #12314C 44%, #0F766E 100%)" }}>
        <button type="button" onClick={() => router.push("/voucher")} className="inline-flex items-center gap-2 rounded-full bg-white/10 text-white" style={{ padding: "8px 12px", fontSize: 13, marginBottom: 16 }}>
          <ArrowLeft className="w-4 h-4" /> Back to Voucher
        </button>
        <div className="inline-flex items-center rounded-full" style={{ gap: 8, padding: "7px 12px", backgroundColor: "rgba(255,255,255,0.12)", fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 14 }}>
          <User className="w-3.5 h-3.5" /> Party Ledger
        </div>
        <h1 style={{ fontSize: 30, fontWeight: 700 }}>{party.name}</h1>
        <p style={{ fontSize: 14, color: "rgba(248,250,252,0.78)", marginTop: 8 }}>{party.type} • {party.code} • {party.place || "-"}</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        <MetricCard label="Total Debit" value={formatCurrency(summary.displayTotalDebit ?? summary.totalDebit)} icon={Wallet} />
        <MetricCard label="Total Credit" value={formatCurrency(summary.totalCredit)} icon={Wallet} />
        <MetricCard label="Net Balance" value={formatCurrency(summary.netBalance)} icon={Wallet} />
        <MetricCard label="Vouchers" value={summary.voucherCount} icon={Wallet} />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 20, gap: 16, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ fontSize: 17 }} className="font-semibold text-gray-900">Ledger Entries</h2>
            <p style={{ fontSize: 13, marginTop: 4 }} className="text-gray-500">
              {ledgerView === "receivable"
                ? "Receivable-side voucher postings linked to this party."
                : "Current ledger view for this party, excluding receivable accounts."}
            </p>
          </div>

          <div className="inline-flex items-center rounded-2xl border border-gray-200 bg-[#F8FAFC]" style={{ padding: 4, gap: 4 }}>
            {[
              { id: "receivable", label: "Receivable Ledger" },
              { id: "current", label: "Current Ledger" },
            ].map((option) => {
              const isActive = ledgerView === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setLedgerView(option.id)}
                  className="rounded-xl"
                  style={{
                    padding: "8px 14px",
                    fontSize: 13,
                    fontWeight: 700,
                    border: "none",
                    cursor: "pointer",
                    backgroundColor: isActive ? "#0F766E" : "transparent",
                    color: isActive ? "#FFFFFF" : "#4B5563",
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr className="border-b border-gray-200">
                {["Voucher", "Date", "Type", "Account", "Debit", "Credit", "Balance", "Lot"].map((header) => (
                  <th key={header} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 10px", fontSize: 11 }}>{header}</th>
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
                  <td style={{ padding: "14px 10px", fontSize: 13, color: "#166534", fontWeight: 700 }}>{entry.debitAmount ? formatCurrency(entry.debitAmount) : "-"}</td>
                  <td style={{ padding: "14px 10px", fontSize: 13, color: "#B91C1C", fontWeight: 700 }}>{entry.creditAmount ? formatCurrency(entry.creditAmount) : "-"}</td>
                  <td style={{ padding: "14px 10px", fontSize: 13, fontWeight: 700 }} className="text-gray-900">{formatCurrency(entry.runningBalance)}</td>
                  <td style={{ padding: "14px 10px", fontSize: 13 }}>
                    {entry.lot ? <Link href={`/voucher/lot-ledger/${entry.lot.id}`} className="text-[#0F766E]" style={{ textDecoration: "none" }}>{entry.lot.amadNumber}</Link> : "-"}
                  </td>
                </tr>
              ))}
              {!filteredEntries.length ? (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500" style={{ padding: "28px 16px", fontSize: 13 }}>
                    {ledgerView === "receivable"
                      ? "No receivable ledger entries found for this party."
                      : "No current ledger entries found for this party."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon: Icon }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
        <p style={{ fontSize: 11 }} className="font-semibold text-gray-400 uppercase tracking-wider">{label}</p>
        <div className="rounded-xl flex items-center justify-center" style={{ width: 38, height: 38, backgroundColor: "#EFF6FF" }}>
          <Icon className="w-4.5 h-4.5" style={{ color: "#1D4ED8", width: 18, height: 18 }} />
        </div>
      </div>
      <span style={{ fontSize: 24 }} className="font-bold text-gray-900">{value}</span>
    </div>
  );
}