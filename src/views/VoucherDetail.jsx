"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Printer, Receipt, FileText, User, Package } from "lucide-react";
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

export default function VoucherDetail() {
  const params = useParams();
  const router = useRouter();
  const voucherId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const { data, loading, error } = useFetch(() => entityService.getVoucherDetail(voucherId), [voucherId]);

  const voucher = data?.voucher;
  const facility = data?.facility;

  const groupedLines = useMemo(() => {
    if (!voucher?.lines) {
      return [];
    }

    return voucher.lines.filter((line) => {
      if (line.ledgerAccountCode !== LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE) {
        return true;
      }

      return voucher.sourceModule === "RECEIPT";
    });
  }, [voucher]);

  const displayTotals = useMemo(() => ({
    debit: groupedLines.reduce((sum, line) => sum + Number(line.debitAmount || 0), 0),
    credit: groupedLines.reduce((sum, line) => sum + Number(line.creditAmount || 0), 0),
  }), [groupedLines]);

  if (loading) {
    return <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: 28, height: 520 }} />;
  }

  if (error) {
    return <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "16px 18px" }}>{error}</div>;
  }

  if (!voucher) {
    return <div className="bg-gray-50 border border-gray-200 rounded-xl text-gray-600" style={{ padding: "16px 18px" }}>Voucher not found.</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="rounded-xl overflow-hidden" style={{ padding: 28, color: "#F8FAFC", background: "linear-gradient(135deg, #0F172A 0%, #12314C 44%, #0F766E 100%)" }}>
        <div className="flex items-start justify-between" style={{ gap: 16, flexWrap: "wrap" }}>
          <div>
            <button type="button" onClick={() => router.push("/voucher")} className="inline-flex items-center gap-2 rounded-full bg-white/10 text-white" style={{ padding: "8px 12px", fontSize: 13, marginBottom: 16 }}>
              <ArrowLeft className="w-4 h-4" /> Back to Voucher
            </button>
            <div className="inline-flex items-center rounded-full" style={{ gap: 8, padding: "7px 12px", backgroundColor: "rgba(255,255,255,0.12)", fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 14 }}>
              <Receipt className="w-3.5 h-3.5" /> Voucher Detail
            </div>
            <h1 style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1 }}>{voucher.voucherNumber}</h1>
            <p style={{ fontSize: 14, color: "rgba(248,250,252,0.78)", marginTop: 8, maxWidth: 760 }}>{voucher.narration}</p>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link href={`/voucher/${voucher.id}/print`} className="inline-flex items-center gap-2 rounded-xl bg-white text-gray-900" style={{ padding: "10px 14px", fontSize: 13, fontWeight: 700 }}>
              <Printer className="w-4 h-4" /> Print Slip
            </Link>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: 20 }}>
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: 24 }}>
          <div className="flex items-center gap-2" style={{ marginBottom: 18 }}>
            <FileText className="w-5 h-5 text-[#0F766E]" />
            <h2 style={{ fontSize: 18 }} className="font-semibold text-gray-900">Voucher Lines</h2>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr className="border-b border-gray-200">
                  {["Account", "Party", "Lot", "Debit", "Credit", "Note"].map((header) => (
                    <th key={header} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 10px", fontSize: 11 }}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groupedLines.map((line) => (
                  <tr key={line.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td style={{ padding: "14px 10px" }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{line.ledgerAccountName}</div>
                      <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>{line.ledgerAccountCode}</div>
                    </td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-700">{line.party?.name || "-"}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{line.lot?.amadNumber || "-"}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13, color: "#166534", fontWeight: 700 }}>{line.debitAmount > 0 ? formatCurrency(line.debitAmount) : "-"}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13, color: "#B91C1C", fontWeight: 700 }}>{line.creditAmount > 0 ? formatCurrency(line.creditAmount) : "-"}</td>
                    <td style={{ padding: "14px 10px", fontSize: 13 }} className="text-gray-600">{line.note || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: 24 }}>
            <h2 style={{ fontSize: 18, marginBottom: 16 }} className="font-semibold text-gray-900">Voucher Summary</h2>
            <DetailItem label="Voucher Date" value={formatDate(voucher.voucherDate)} />
            <DetailItem label="Voucher Type" value={voucher.voucherType} />
            <DetailItem label="Source Module" value={voucher.sourceModule} />
            <DetailItem label="Status" value={voucher.status} />
            <DetailItem label="Created By" value={voucher.createdBy?.name || "System"} />
            <DetailItem label="Total Debit" value={formatCurrency(displayTotals.debit)} />
            <DetailItem label="Total Credit" value={formatCurrency(displayTotals.credit)} />
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: 24 }}>
            <h2 style={{ fontSize: 18, marginBottom: 16 }} className="font-semibold text-gray-900">Linked Parties</h2>
            {voucher.parties.length > 0 ? voucher.parties.map((party) => (
              <Link key={`${party.type}-${party.id}`} href={`/voucher/party-ledger/${party.type.toLowerCase()}/${party.id}`} className="flex items-center justify-between rounded-2xl border border-gray-200 bg-gray-50" style={{ padding: 14, marginBottom: 10, textDecoration: "none" }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{party.name}</div>
                  <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>{party.type} • {party.code || "-"}</div>
                </div>
                <User className="w-4 h-4 text-[#0F766E]" />
              </Link>
            )) : <div className="text-sm text-gray-500">No linked parties</div>}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: 24 }}>
            <h2 style={{ fontSize: 18, marginBottom: 16 }} className="font-semibold text-gray-900">Linked Lots</h2>
            {voucher.lots.length > 0 ? voucher.lots.map((lot) => (
              <Link key={lot.id} href={`/voucher/lot-ledger/${lot.id}`} className="flex items-center justify-between rounded-2xl border border-gray-200 bg-gray-50" style={{ padding: 14, marginBottom: 10, textDecoration: "none" }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{lot.amadNumber}</div>
                  <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>{lot.commodity}</div>
                </div>
                <Package className="w-4 h-4 text-[#0F766E]" />
              </Link>
            )) : <div className="text-sm text-gray-500">No linked lots</div>}
          </div>

          {facility ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: 24 }}>
              <h2 style={{ fontSize: 18, marginBottom: 16 }} className="font-semibold text-gray-900">Facility</h2>
              <DetailItem label="Name" value={facility.name} />
              <DetailItem label="Address" value={facility.address} />
              <DetailItem label="Phone" value={facility.phone || "-"} />
              <DetailItem label="Email" value={facility.email || "-"} />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function DetailItem({ label, value }) {
  return (
    <div className="flex items-start justify-between" style={{ gap: 12, padding: "10px 0", borderBottom: "1px solid #F3F4F6" }}>
      <span style={{ fontSize: 12 }} className="font-medium text-gray-500">{label}</span>
      <span style={{ fontSize: 13, textAlign: "right" }} className="text-gray-900">{value}</span>
    </div>
  );
}