"use client";

import { useParams, useRouter } from "next/navigation";
import { Printer, ArrowLeft } from "lucide-react";
import entityService from "../services/entityService";
import useFetch from "../hooks/useFetch";
import { LEDGER_ACCOUNT_CODES } from "../lib/ledgerAccounts";

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function VoucherPrint() {
  const params = useParams();
  const router = useRouter();
  const voucherId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const { data, loading, error } = useFetch(() => entityService.getVoucherDetail(voucherId), [voucherId]);

  if (loading) {
    return <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: 28, height: 520 }} />;
  }

  if (error) {
    return <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "16px 18px" }}>{error}</div>;
  }

  const voucher = data?.voucher;
  const facility = data?.facility;

  if (!voucher) {
    return <div className="bg-gray-50 border border-gray-200 rounded-xl text-gray-600" style={{ padding: "16px 18px" }}>Voucher not found.</div>;
  }

  const displayLines = voucher.lines.filter((line) => {
    if (line.ledgerAccountCode !== LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE) {
      return true;
    }

    return voucher.sourceModule === "RECEIPT";
  });

  const displayTotals = {
    debit: displayLines.reduce((sum, line) => sum + Number(line.debitAmount || 0), 0),
    credit: displayLines.reduce((sum, line) => sum + Number(line.creditAmount || 0), 0),
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => router.push(`/voucher/${voucher.id}`)} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white text-gray-700" style={{ padding: "10px 14px", fontSize: 13, fontWeight: 700 }}>
          <ArrowLeft className="w-4 h-4" /> Back to Voucher
        </button>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] text-white" style={{ padding: "10px 14px", fontSize: 13, fontWeight: 700 }}>
          <Printer className="w-4 h-4" /> Print
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: 32 }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#0F172A" }}>{facility?.name || "Cold Storage"}</div>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 6 }}>{facility?.address || "-"}</div>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>{[facility?.phone, facility?.email].filter(Boolean).join(" • ")}</div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-gray-50" style={{ padding: 18, marginBottom: 24 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
            <SlipField label="Voucher No." value={voucher.voucherNumber} />
            <SlipField label="Voucher Date" value={formatDate(voucher.voucherDate)} />
            <SlipField label="Voucher Type" value={voucher.voucherType} />
            <SlipField label="Source Module" value={voucher.sourceModule} />
            <SlipField label="Created By" value={voucher.createdBy?.name || "System"} />
            <SlipField label="Status" value={voucher.status} />
          </div>
        </div>

        <div style={{ fontSize: 14, color: "#111827", marginBottom: 20 }}>
          <strong>Narration:</strong> {voucher.narration}
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 20 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid #E5E7EB" }}>
              {["Account", "Party", "Lot", "Debit", "Credit"].map((header) => (
                <th key={header} style={{ padding: "10px", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "#6B7280", textAlign: "left" }}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayLines.map((line) => (
              <tr key={line.id} style={{ borderBottom: "1px solid #F3F4F6" }}>
                <td style={{ padding: "12px 10px", fontSize: 13, color: "#111827" }}>{line.ledgerAccountName}</td>
                <td style={{ padding: "12px 10px", fontSize: 13, color: "#374151" }}>{line.party?.name || "-"}</td>
                <td style={{ padding: "12px 10px", fontSize: 13, color: "#374151" }}>{line.lot?.amadNumber || "-"}</td>
                <td style={{ padding: "12px 10px", fontSize: 13, color: "#166534", fontWeight: 700 }}>{line.debitAmount ? formatCurrency(line.debitAmount) : "-"}</td>
                <td style={{ padding: "12px 10px", fontSize: 13, color: "#B91C1C", fontWeight: 700 }}>{line.creditAmount ? formatCurrency(line.creditAmount) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="rounded-2xl border border-[#0F766E]/20 bg-[#ECFDF5]" style={{ padding: 18 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
            <span style={{ fontSize: 13, color: "#065F46", fontWeight: 700 }}>Total Debit</span>
            <span style={{ fontSize: 16, color: "#065F46", fontWeight: 800 }}>{formatCurrency(displayTotals.debit)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ fontSize: 13, color: "#065F46", fontWeight: 700 }}>Total Credit</span>
            <span style={{ fontSize: 16, color: "#065F46", fontWeight: 800 }}>{formatCurrency(displayTotals.credit)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function SlipField({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "#6B7280", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 14, color: "#111827", fontWeight: 600 }}>{value}</div>
    </div>
  );
}