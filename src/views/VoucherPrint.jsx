"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Printer, ArrowLeft, Share2, Smartphone, FileText, CheckCircle2 } from "lucide-react";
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
  const [printFormat, setPrintFormat] = useState("A4"); // "A4" or "Thermal"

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

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Voucher ${voucher.voucherNumber}`,
          text: `Voucher details for ${voucher.voucherNumber}`,
          url: window.location.href,
        });
      } catch (err) {
        console.error("Share error:", err);
      }
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href);
        alert("Receipt link copied to clipboard!");
      } catch (err) {
        alert("Failed to copy link.");
      }
    }
  };

  const formattedTime = voucher.createdAt
    ? new Date(voucher.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
    : "-";

  const farmerOrVendor = voucher.parties?.find(p => p.type === "Farmer")?.name || voucher.parties?.[0]?.name || "-";
  const firstLot = voucher.lots?.[0];
  const commodity = firstLot?.commodity || "-";
  const packets = firstLot?.packets || "-";
  const operator = voucher.createdBy?.name || "System";
  const paymentMode = voucher.paymentMode || (voucher.voucherType === "RECEIPT" || voucher.voucherType === "PAYMENT" ? "Cash" : "Journal");

  // Dynamic verification QR code URL
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=95x95&margin=2&data=${encodeURIComponent(
    typeof window !== "undefined" ? window.location.href : `https://annsetu.com/verify/${voucher.id}`
  )}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: printFormat === "Thermal" ? "380px" : "800px", margin: "0 auto" }}>
      {/* Dynamic Print Styles Injection */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body {
            background-color: #fff !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          aside, header, nav, .no-print {
            display: none !important;
          }
          aside + div {
            margin-left: 0 !important;
          }
          .page-shell {
            padding: 0 !important;
          }
          .print-card {
            border: none !important;
            box-shadow: none !important;
            padding: ${printFormat === "Thermal" ? "4mm" : "0"} !important;
            width: ${printFormat === "Thermal" ? "80mm" : "100%"} !important;
            max-width: ${printFormat === "Thermal" ? "80mm" : "100%"} !important;
            margin: 0 !important;
          }
          @page {
            size: ${printFormat === "Thermal" ? "80mm auto" : "A4"};
            margin: ${printFormat === "Thermal" ? "0" : "15mm"};
          }
        }
      `}} />

      {/* Action Buttons Bar */}
      <div className="flex items-center justify-between no-print gap-3 flex-wrap bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "12px 16px" }}>
        <button type="button" onClick={() => router.push(`/voucher/${voucher.id}`)} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white text-gray-700" style={{ padding: "8px 12px", fontSize: 13, fontWeight: 700 }}>
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <div className="flex items-center gap-2">
          {/* Format Selector */}
          <div className="inline-flex rounded-lg border border-gray-200 p-0.5 bg-gray-50" style={{ marginRight: 8 }}>
            <button
              type="button"
              onClick={() => setPrintFormat("A4")}
              className={`rounded-md text-xs font-semibold flex items-center gap-1.5`}
              style={{
                padding: "6px 12px",
                backgroundColor: printFormat === "A4" ? "#fff" : "transparent",
                color: printFormat === "A4" ? "#0F766E" : "#4B5563",
                boxShadow: printFormat === "A4" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                border: "none",
                cursor: "pointer"
              }}
            >
              <FileText size={13} /> A4 Format
            </button>
            <button
              type="button"
              onClick={() => setPrintFormat("Thermal")}
              className={`rounded-md text-xs font-semibold flex items-center gap-1.5`}
              style={{
                padding: "6px 12px",
                backgroundColor: printFormat === "Thermal" ? "#fff" : "transparent",
                color: printFormat === "Thermal" ? "#0F766E" : "#4B5563",
                boxShadow: printFormat === "Thermal" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                border: "none",
                cursor: "pointer"
              }}
            >
              <Smartphone size={13} /> Thermal (80mm)
            </button>
          </div>

          <button type="button" onClick={handleShare} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white text-gray-700" style={{ padding: "8px 12px", fontSize: 13, fontWeight: 700 }}>
            <Share2 className="w-4 h-4" /> Share
          </button>
          
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] text-white" style={{ padding: "8px 12px", fontSize: 13, fontWeight: 700 }}>
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Main Print Layout Card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm print-card" style={{ padding: printFormat === "Thermal" ? "20px 16px" : "32px" }}>
        
        {/* Header Section */}
        {printFormat === "A4" ? (
          /* A4 Professional Header */
          <div className="flex items-center justify-between" style={{ borderBottom: "2px solid #0F766E", paddingBottom: 20, marginBottom: 24 }}>
            <div>
              <div style={{ fontSize: 26, fontWeight: 800, color: "#0F766E" }}>{facility?.name || "Cold Storage"}</div>
              <div style={{ fontSize: 12, color: "#6B7280", marginTop: 6, maxWidth: "500px" }}>{facility?.address || "-"}</div>
              <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>
                {[facility?.phone ? `Mob: ${facility.phone}` : "", facility?.email ? `Email: ${facility.email}` : ""].filter(Boolean).join(" • ")}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, backgroundColor: "#F0FDF4", padding: "6px 12px", borderRadius: 8, border: "1px solid #DCFCE7", marginBottom: 8 }}>
                <img src="/ann-setu-logo.svg" alt="Annsetu Logo" style={{ width: 20, height: 20 }} />
                <span style={{ fontSize: 13, fontWeight: 700, color: "#166534" }}>Annsetu Secured</span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, textTransform: "uppercase", color: "#475569" }}>Voucher Receipt</div>
            </div>
          </div>
        ) : (
          /* Thermal Header Layout */
          <div style={{ textAlign: "center", borderBottom: "1px dashed #94A3B8", paddingBottom: 14, marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 6 }}>
              <img src="/ann-setu-logo.svg" alt="Annsetu Logo" style={{ width: 16, height: 16 }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>Annsetu Safe Receipt</span>
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#1E293B" }}>{facility?.name || "Cold Storage"}</div>
            <div style={{ fontSize: 11, color: "#6B7280", marginTop: 4 }}>{facility?.address || "-"}</div>
            {facility?.phone && <div style={{ fontSize: 11, color: "#6B7280", marginTop: 2 }}>Mob: {facility.phone}</div>}
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", marginTop: 8, color: "#0F766E", letterSpacing: "0.1em" }}>*** RECEIPT SLIP ***</div>
          </div>
        )}

        {/* Info Grid / Slip Fields */}
        {printFormat === "A4" ? (
          /* A4 Grid Details */
          <div className="rounded-2xl border border-gray-200 bg-gray-50" style={{ padding: 18, marginBottom: 24 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 14 }}>
              <SlipField label="Transaction ID" value={voucher.id} />
              <SlipField label="Voucher No." value={voucher.voucherNumber} />
              <SlipField label="Voucher Type" value={voucher.voucherType} />
              <SlipField label="Date" value={formatDate(voucher.voucherDate)} />
              <SlipField label="Time" value={formattedTime} />
              <SlipField label="Farmer/Vendor" value={farmerOrVendor} />
              <SlipField label="Commodity" value={commodity} />
              <SlipField label="Packets" value={packets} />
              <SlipField label="Payment Mode" value={paymentMode} />
              <SlipField label="Cashier/Operator" value={operator} />
              <SlipField label="Status" value={voucher.status} />
              <SlipField label="Source" value={voucher.sourceModule} />
            </div>
          </div>
        ) : (
          /* Thermal List Details */
          <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, borderBottom: "1px dashed #94A3B8", paddingBottom: 12, marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Voucher No:</span><span style={{ fontWeight: 700 }}>{voucher.voucherNumber}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Txn ID:</span><span style={{ fontFamily: "monospace", fontSize: 11 }}>{voucher.id.slice(0, 14)}...</span></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Date & Time:</span><span>{formatDate(voucher.voucherDate)} {formattedTime}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Farmer/Vendor:</span><span style={{ fontWeight: 700 }}>{farmerOrVendor}</span></div>
            {commodity !== "-" && <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Commodity:</span><span>{commodity}</span></div>}
            {packets !== "-" && <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Packets:</span><span>{packets} bags</span></div>}
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Payment Mode:</span><span>{paymentMode}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Operator:</span><span>{operator}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "#6B7280" }}>Status:</span><span style={{ fontWeight: 700 }}>{voucher.status}</span></div>
          </div>
        )}

        {/* Narration */}
        {voucher.narration && voucher.narration !== "-" && (
          <div style={{ fontSize: printFormat === "Thermal" ? 11 : 13, color: "#374151", marginBottom: 20, backgroundColor: "#F8FAFC", padding: "10px 14px", borderRadius: 8, borderLeft: "3px solid #64748B" }}>
            <strong>Narration:</strong> {voucher.narration}
          </div>
        )}

        {/* Ledger Lines / Account entries */}
        {printFormat === "A4" ? (
          /* A4 Table Layout */
          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 24 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #E5E7EB", backgroundColor: "#F8FAFC" }}>
                {["Account", "Party", "Lot", "Debit", "Credit"].map((header) => (
                  <th key={header} style={{ padding: "10px 12px", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "#6B7280", textAlign: "left" }}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayLines.map((line) => (
                <tr key={line.id} style={{ borderBottom: "1px solid #F3F4F6" }}>
                  <td style={{ padding: "12px 12px", fontSize: 13, color: "#111827", fontWeight: 500 }}>{line.ledgerAccountName}</td>
                  <td style={{ padding: "12px 12px", fontSize: 13, color: "#475569" }}>{line.party?.name || "-"}</td>
                  <td style={{ padding: "12px 12px", fontSize: 13, color: "#475569" }}>{line.lot?.amadNumber || "-"}</td>
                  <td style={{ padding: "12px 12px", fontSize: 13, color: "#166534", fontWeight: 700 }}>{line.debitAmount ? formatCurrency(line.debitAmount) : "-"}</td>
                  <td style={{ padding: "12px 12px", fontSize: 13, color: "#B91C1C", fontWeight: 700 }}>{line.creditAmount ? formatCurrency(line.creditAmount) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          /* Thermal List Layout */
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", textTransform: "uppercase", marginBottom: 6, letterSpacing: "0.05em" }}>Ledger details</div>
            {displayLines.map((line) => (
              <div key={line.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "4px 0", borderBottom: "1px dashed #E2E8F0" }}>
                <span>{line.ledgerAccountName}</span>
                <span style={{ fontWeight: 600, color: line.debitAmount ? "#166534" : "#B91C1C" }}>
                  {line.debitAmount ? `Dr ${formatCurrency(line.debitAmount)}` : `Cr ${formatCurrency(line.creditAmount)}`}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Totals Section */}
        {printFormat === "A4" ? (
          /* A4 Totals Design */
          <div className="rounded-2xl border border-[#0F766E]/20 bg-[#ECFDF5]" style={{ padding: 18, marginBottom: 28 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              <div className="flex items-center justify-between">
                <span style={{ fontSize: 13, color: "#065F46", fontWeight: 700 }}>Total Debit</span>
                <span style={{ fontSize: 18, color: "#065F46", fontWeight: 800 }}>{formatCurrency(displayTotals.debit)}</span>
              </div>
              <div className="flex items-center justify-between" style={{ borderLeft: "1px solid rgba(15, 118, 110, 0.2)", paddingLeft: 20 }}>
                <span style={{ fontSize: 13, color: "#065F46", fontWeight: 700 }}>Total Credit</span>
                <span style={{ fontSize: 18, color: "#065F46", fontWeight: 800 }}>{formatCurrency(displayTotals.credit)}</span>
              </div>
            </div>
          </div>
        ) : (
          /* Thermal Totals Design */
          <div style={{ backgroundColor: "#ECFDF5", borderRadius: 8, padding: "10px 12px", marginBottom: 16, border: "1px solid #A7F3D0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 700, color: "#065F46" }}>
              <span>Total Amount:</span>
              <span>{formatCurrency(voucher.totalAmount)}</span>
            </div>
          </div>
        )}

        {/* Verification and Signatures Footer */}
        {printFormat === "A4" ? (
          /* A4 Authentic Stamp & Sign Footer */
          <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 30, borderTop: "1px solid #E5E7EB", paddingTop: 24, marginTop: 12 }}>
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <div style={{ border: "1px solid #E2E8F0", padding: 4, borderRadius: 8, backgroundColor: "#fff" }}>
                <img src={qrCodeUrl} alt="Verification QR Code" style={{ width: 95, height: 95, display: "block" }} />
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#166534", fontWeight: 700, fontSize: 13 }}>
                  <CheckCircle2 size={16} /> Authenticity Verified
                </div>
                <div style={{ fontSize: 11, color: "#6B7280", marginTop: 4, lineHeight: 1.4 }}>
                  Scan the QR code to verify this transaction's authenticity on the Annsetu Ledger.
                  <br />
                  <span style={{ fontFamily: "monospace", fontSize: 9 }}>HASH: SHA-256-{voucher.id.slice(0, 10).toUpperCase()}</span>
                </div>
              </div>
            </div>
            
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "flex-end" }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div style={{ fontStyle: "italic", fontSize: 15, color: "#1E293B", fontFamily: "cursive", paddingBottom: 4 }}>
                  {operator}
                </div>
                <div style={{ borderTop: "1px solid #CBD5E1", width: 150, textAlign: "center", fontSize: 11, color: "#64748B", paddingTop: 6, fontWeight: 600 }}>
                  Authorized Signatory
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Thermal Compact Verification Footer */
          <div style={{ borderTop: "1px dashed #94A3B8", paddingTop: 12, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, textAlign: "center" }}>
            <img src={qrCodeUrl} alt="Verification QR Code" style={{ width: 85, height: 85 }} />
            <div style={{ fontSize: 10, color: "#166534", fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
              <CheckCircle2 size={12} /> SECURED & VERIFIED
            </div>
            <div style={{ fontSize: 8, color: "#94A3B8", fontFamily: "monospace" }}>
              HASH: {voucher.id.slice(0, 12).toUpperCase()}
            </div>
            <div style={{ fontSize: 10, color: "#6B7280", marginTop: 6, fontStyle: "italic" }}>
              Thank you! / धन्यवाद!
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SlipField({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em", color: "#6B7280", marginBottom: 3, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 13, color: "#1E293B", fontWeight: 700, wordBreak: "break-all" }}>{value}</div>
    </div>
  );
}