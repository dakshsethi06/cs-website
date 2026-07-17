"use client";

import { useMemo, useState } from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  Save,
  RotateCcw,
  Search,
  Receipt,
  Calculator,
  Printer,
  X,
  CheckCircle,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import useFetch from "../hooks/useFetch";
import entityService from "../services/entityService";
import OtpVerificationDialog from "@/components/verification/OtpVerificationDialog";

const COMPANY_NAME = "Manjula Sheetgrah Pvt. Ltd.";
const APP_NAME = "Annsetu";

function formatCurrency(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function formatDateLabel(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatTimeLabel(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date()).toLowerCase();
  }

  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date).toLowerCase();
}

function roundAmount(value) {
  return Number(Number(value || 0).toFixed(2));
}

function deriveWeight(packets, manualWeight) {
  if (manualWeight !== "" && manualWeight !== null && manualWeight !== undefined) {
    return roundAmount(manualWeight);
  }

  return roundAmount((Number(packets || 0) || 0) * 0.5);
}

function createDraftItemId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildReceiptHtml(printContent, title) {
  return `
    <html>
      <head>
        <title>${title}</title>
        <style>
          body { font-family: Arial, sans-serif; background: #ffffff; padding: 20px; max-width: 520px; margin: 0 auto; }
          .receipt-shell { background: #ffffff; }
          .receipt-header { text-align: center; border-bottom: 2px solid #2D5A27; padding-bottom: 14px; }
          .receipt-header h1 { margin: 0; font-size: 18px; color: #1F5D2B; font-weight: 700; }
          .receipt-header .subtitle { margin: 6px 0 0; font-size: 14px; font-weight: 700; color: #2F3A45; }
          .receipt-header .app { margin: 4px 0 0; font-size: 11px; color: #8A8A8A; }
          .receipt-number { margin-top: 18px; background: #F2F2F2; border-radius: 8px; padding: 16px 14px; text-align: center; }
          .receipt-number .label { display: block; font-size: 11px; color: #666; }
          .receipt-number .value { display: block; margin-top: 4px; font-size: 22px; font-weight: 700; color: #1F5D2B; }
          .date-row { display: flex; justify-content: space-between; gap: 10px; margin-top: 16px; font-size: 12px; color: #4B5563; }
          .section { margin-top: 16px; }
          .section-title { font-size: 11px; color: #6B7280; text-transform: uppercase; border-bottom: 1px solid #E5E7EB; padding-bottom: 6px; margin-bottom: 8px; }
          .detail-row { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 6px; font-size: 13px; }
          .detail-row .label { color: #4B5563; }
          .detail-row .value { font-weight: 700; color: #111827; text-align: right; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th { text-align: left; padding: 8px 6px; font-size: 10px; text-transform: uppercase; color: #6B7280; border-bottom: 1px solid #E5E7EB; }
          td { padding: 8px 6px; font-size: 12px; color: #111827; border-bottom: 1px solid #F3F4F6; vertical-align: top; }
          .totals { background: #285F1F; color: white; border-radius: 10px; padding: 16px 18px; margin-top: 16px; }
          .totals .detail-row { margin-bottom: 10px; }
          .totals .label { color: rgba(255,255,255,0.82); }
          .totals .value { color: white; font-size: 17px; }
          .footer { text-align: center; margin-top: 18px; padding-top: 12px; border-top: 1px dashed #D1D5DB; font-size: 11px; color: #6B7280; }
          @media print { body { padding: 8px; } }
        </style>
      </head>
      <body>${printContent}</body>
    </html>
  `;
}

export default function AddSauda() {
  const router = useRouter();
  const t = useTranslations("AddSauda");
  const { data: farmers = [], loading: farmersLoading, error: farmersError } = useFetch(
    () => entityService.getFarmers(),
    []
  );
  const { data: vendors = [], loading: vendorsLoading, error: vendorsError } = useFetch(
    () => entityService.getVendors(),
    []
  );
  const { data: lots = [], loading: lotsLoading, error: lotsError } = useFetch(
    () => entityService.getAmadLots(),
    []
  );

  const [saudaDate, setSaudaDate] = useState(new Date().toISOString().slice(0, 10));
  const [vendorName, setVendorName] = useState("");
  const [destination, setDestination] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [noteEnglish, setNoteEnglish] = useState("");
  const [noteHindi, setNoteHindi] = useState("");
  const [farmerQuery, setFarmerQuery] = useState("");
  const [selectedFarmer, setSelectedFarmer] = useState(null);
  const [selectedLot, setSelectedLot] = useState(null);
  const [draftPackets, setDraftPackets] = useState("");
  const [draftWeightQtl, setDraftWeightQtl] = useState("");
  const [draftRatePerPacket, setDraftRatePerPacket] = useState("");
  const [draftAdvanceAmount, setDraftAdvanceAmount] = useState("");
  const [draftAdvanceSettledIn, setDraftAdvanceSettledIn] = useState("FARMER");
  const [saleItems, setSaleItems] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedSaudaData, setSavedSaudaData] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showVerificationDialog, setShowVerificationDialog] = useState(false);
  const [verificationSession, setVerificationSession] = useState(null);

  const vendorOptions = useMemo(
    () => vendors.filter((vendor) => (vendor.vendorSubtype || "").toLowerCase() !== "contractor"),
    [vendors]
  );

  const selectedVendor = useMemo(
    () => vendorOptions.find((vendor) => vendor.name === vendorName) || null,
    [vendorOptions, vendorName]
  );

  const farmerResults = useMemo(() => {
    const query = farmerQuery.trim().toLowerCase();
    if (!query) {
      return [];
    }

    return farmers
      .filter((farmer) => {
        return [farmer.name, farmer.phone, farmer.village]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));
      })
      .slice(0, 8);
  }, [farmers, farmerQuery]);

  const farmerLots = useMemo(() => {
    if (!selectedFarmer) {
      return [];
    }

    return lots
      .filter((lot) => lot.farmerId === selectedFarmer.id && lot.packetsAvailable > 0)
      .filter((lot) => !saleItems.some((item) => item.lotId === lot.lotId))
      .map((lot) => {
        const reservedInDraft = saleItems
          .filter((item) => item.lotId === lot.lotId)
          .reduce((sum, item) => sum + item.packets, 0);

        return {
          ...lot,
          packetsAvailable: Math.max(0, lot.packetsAvailable - reservedInDraft),
        };
      })
      .filter((lot) => lot.packetsAvailable > 0);
  }, [lots, saleItems, selectedFarmer]);

  const draftWeight = useMemo(
    () => deriveWeight(draftPackets, draftWeightQtl),
    [draftPackets, draftWeightQtl]
  );

  const draftGross = useMemo(() => {
    const packets = parseInt(draftPackets, 10) || 0;
    const rate = Number(draftRatePerPacket || 0);
    return roundAmount(packets * rate);
  }, [draftPackets, draftRatePerPacket]);

  const summary = useMemo(() => {
    const totalPackets = saleItems.reduce((sum, item) => sum + item.packets, 0);
    const totalWeight = roundAmount(saleItems.reduce((sum, item) => sum + item.weightQtl, 0));
    const gross = roundAmount(saleItems.reduce((sum, item) => sum + item.grossAmount, 0));
    const advance = roundAmount(saleItems.reduce((sum, item) => sum + (item.advanceAmount || 0), 0));
    const due = roundAmount(gross - advance);
    const farmerCount = new Set(saleItems.map((item) => item.farmerId)).size;

    return {
      farmerCount,
      itemCount: saleItems.length,
      totalPackets,
      totalWeight,
      gross,
      advance,
      due,
      status: due <= 0 && saleItems.length > 0 ? "settled" : advance > 0 ? "partial" : "open",
    };
  }, [advanceAmount, saleItems]);

  const draftValidationError = useMemo(() => {
    if (!selectedLot) {
      return null;
    }

    const packets = parseInt(draftPackets, 10) || 0;
    if (packets <= 0) {
      return t("valEnterPackets");
    }

    if (!Number(draftRatePerPacket || 0)) {
      return t("valEnterRate");
    }

    if (packets > selectedLot.packetsAvailable) {
      return t("valPacketsLimit", { count: selectedLot.packetsAvailable });
    }

    if (Number(draftAdvanceAmount || 0) > draftGross) {
      return t("valAdvanceExceed");
    }

    return null;
  }, [draftPackets, draftRatePerPacket, selectedLot]);

  const pageValidationError = useMemo(() => {
    if (summary.due < 0) {
      return t("valAdvanceExceed");
    }

    if (saleItems.length === 0) {
      return t("valAddLot");
    }

    return null;
  }, [saleItems.length, summary.due]);
  const approvalPhone = selectedVendor?.phone || "";
  const verifiedToken = verificationSession?.phone === approvalPhone ? verificationSession.verificationToken : "";

  const resetDraft = () => {
    setFarmerQuery("");
    setSelectedFarmer(null);
    setSelectedLot(null);
    setDraftPackets("");
    setDraftWeightQtl("");
    setDraftRatePerPacket("");
    setDraftAdvanceAmount("");
    setDraftAdvanceSettledIn("FARMER");
  };

  const handleFarmerSelect = (farmer) => {
    setSelectedFarmer(farmer);
    setFarmerQuery("");
    setSelectedLot(null);
    setDraftPackets("");
    setDraftWeightQtl("");
    setDraftRatePerPacket("");
    setDraftAdvanceAmount("");
    setDraftAdvanceSettledIn("FARMER");
  };

  const handleLotSelect = (lot) => {
    setSelectedLot(lot);
    setDraftPackets("");
    setDraftWeightQtl("");
    setDraftRatePerPacket("");
    setDraftAdvanceAmount("");
    setDraftAdvanceSettledIn("FARMER");
    if (!destination) {
      setDestination(lot.room || "");
    }
  };

  const handleAddLineItem = () => {
    if (!selectedFarmer) {
      alert(t("valSelectFarmerFirst"));
      return;
    }

    if (!selectedLot) {
      alert(t("valSelectAmadLot"));
      return;
    }

    if (draftValidationError) {
      alert(draftValidationError);
      return;
    }

    setSaleItems((current) => [
      ...current,
      {
        itemId: createDraftItemId(),
        farmerId: selectedFarmer.id,
        farmer: selectedFarmer,
        lotId: selectedLot.lotId,
        lot: selectedLot,
        packets: parseInt(draftPackets, 10) || 0,
        weightQtl: draftWeight,
        ratePerPacket: Number(draftRatePerPacket || 0),
        grossAmount: draftGross,
        advanceAmount: Number(draftAdvanceAmount || 0),
        advanceSettledIn: draftAdvanceSettledIn,
      },
    ]);

    resetDraft();
  };

  const handleRemoveLineItem = (itemId) => {
    setSaleItems((current) => current.filter((item) => item.itemId !== itemId));
  };

  const handleReset = () => {
    setSaudaDate(new Date().toISOString().slice(0, 10));
    setVendorName("");
    setDestination("");
    setAdvanceAmount("");
    setNoteEnglish("");
    setNoteHindi("");
    setSaleItems([]);
    setSaveError("");
    resetDraft();
  };

  const submitSauda = async (verificationToken) => {
    try {
      setIsSaving(true);
      setSaveError("");

      const created = await entityService.createSauda({
        saudaDate,
        vendorId: selectedVendor.id,
        advanceAmount: Number(advanceAmount || 0),
        destination,
        noteEnglish,
        noteHindi,
        verificationToken,
        items: saleItems.map((item) => ({
          lotId: item.lotId,
          farmerId: item.farmerId,
          packets: item.packets,
          weightQtl: item.weightQtl,
          ratePerPacket: item.ratePerPacket,
          advanceAmount: item.advanceAmount,
          advanceSettledIn: item.advanceSettledIn || "FARMER",
        })),
      });

      const createdEntries = Array.isArray(created.entries) ? created.entries : [created];
      const receiptSummary = created.summary || {
        totalGross: roundAmount(createdEntries.reduce((sum, item) => sum + Number(item.grossAmount || 0), 0)),
        totalAdvance: roundAmount(createdEntries.reduce((sum, item) => sum + Number(item.advanceAmount || 0), 0)),
        totalDue: roundAmount(createdEntries.reduce((sum, item) => sum + Number(item.dueAmount || 0), 0)),
        totalPackets: createdEntries.reduce((sum, item) => sum + Number(item.packets || 0), 0),
        totalWeightQtl: roundAmount(createdEntries.reduce((sum, item) => sum + Number(item.weightQtl || 0), 0)),
      };

      setSavedSaudaData({
        receiptNumber: created.receiptNumber || createdEntries[0]?.saudaNumber || "-",
        saudaDate,
        vendor: createdEntries[0]?.vendor || selectedVendor,
        destination: createdEntries[0]?.destination || destination,
        noteEnglish: createdEntries[0]?.noteEnglish || noteEnglish,
        noteHindi: createdEntries[0]?.noteHindi || noteHindi,
        items: createdEntries.map((item) => ({
          saudaNumber: item.saudaNumber,
          farmer: item.farmer,
          lot: item.lot,
          packets: Number(item.packets || 0),
          weightQtl: Number(item.weightQtl || 0),
          ratePerPacket: Number(item.ratePerQtl || 0),
          grossAmount: Number(item.grossAmount || 0),
          advanceAmount: Number(item.advanceAmount || 0),
          dueAmount: Number(item.dueAmount || 0),
        })),
        summary: {
          totalGross: Number(receiptSummary.totalGross || 0),
          totalAdvance: Number(receiptSummary.totalAdvance || 0),
          totalDue: Number(receiptSummary.totalDue || 0),
          totalPackets: Number(receiptSummary.totalPackets || 0),
          totalWeightQtl: Number(receiptSummary.totalWeightQtl || 0),
          farmerCount: new Set(createdEntries.map((item) => item.farmerId).filter(Boolean)).size,
        },
      });
      setVerificationSession(null);
      setShowReceiptModal(true);
      setSaleItems([]);
      resetDraft();
      setAdvanceAmount("");
    } catch (error) {
      setVerificationSession(null);
      setSaveError(error.message || t("errSaveSauda"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    if (!selectedVendor) {
      alert(t("valChooseVendor"));
      return;
    }

    if (pageValidationError) {
      alert(pageValidationError);
      return;
    }

    if (!approvalPhone) {
      setSaveError(t("valVendorMobile"));
      return;
    }

    if (!verifiedToken) {
      setShowVerificationDialog(true);
      return;
    }

    await submitSauda(verifiedToken);
  };

  const handlePrintReceipt = () => {
    const printContent = document.getElementById("sauda-receipt");
    const printWindow = window.open("", "_blank");
    printWindow.document.write(buildReceiptHtml(printContent.innerHTML, `Sauda Receipt - ${savedSaudaData?.receiptNumber}`));
    printWindow.document.close();
    printWindow.print();
  };

  const isPageLoading = farmersLoading || vendorsLoading || lotsLoading;
  const pageError = farmersError || vendorsError || lotsError;

  if (isPageLoading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: "22px 24px", height: 520 }} />
      </div>
    );
  }

  if (pageError) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "18px 20px" }}>
        {pageError}
      </div>
    );
  }

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {saveError ? (
          <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>
            {saveError}
          </div>
        ) : null}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/sauda")}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
              style={{ fontSize: 14 }}
            >
              <ArrowLeft className="w-4 h-4" /> Back to Sauda
            </button>
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Receipt className="w-4 h-4" /> Multi-farmer Sauda receipt
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <h2 style={{ fontSize: 18 }} className="font-semibold text-gray-900">New Sauda Receipt</h2>
            <p style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">
              One vendor can buy from multiple farmers in the same receipt.
            </p>
          </div>
          <div className="flex items-center bg-[#2D5A27]/5 border border-[#2D5A27]/15 rounded-lg" style={{ padding: "10px 20px", gap: 24 }}>
            <div className="text-center">
              <div style={{ fontSize: 11 }} className="text-gray-500 uppercase tracking-wider">Farmers</div>
              <div style={{ fontSize: 24 }} className="font-bold text-[#2D5A27]">{summary.farmerCount}</div>
            </div>
            <div style={{ width: 1, height: 36, backgroundColor: "#2D5A2730" }} />
            <div className="text-center">
              <div style={{ fontSize: 11 }} className="text-gray-500 uppercase tracking-wider">Lines</div>
              <div style={{ fontSize: 24 }} className="font-bold text-[#2D5A27]">{summary.itemCount}</div>
            </div>
            <div style={{ width: 1, height: 36, backgroundColor: "#2D5A2730" }} />
            <div className="text-center">
              <div style={{ fontSize: 11 }} className="text-gray-500 uppercase tracking-wider">Gross</div>
              <div style={{ fontSize: 24 }} className="font-bold text-[#2D5A27]">{formatCurrency(summary.gross)}</div>
            </div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.25fr) minmax(360px, 0.95fr)", gap: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 18 }}>
                <div>
                  <h3 style={{ fontSize: 17 }} className="font-semibold text-gray-900">Receipt Details</h3>
                  <p style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">
                    Buyer, payment and remarks apply to all Sauda lines in this receipt.
                  </p>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Sauda Date</span>
                  <input
                    type="date"
                    value={saudaDate}
                    onChange={(event) => setSaudaDate(event.target.value)}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Buyer / Vendor</span>
                  <select
                    value={vendorName}
                    onChange={(event) => setVendorName(event.target.value)}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px" }}
                  >
                    <option value="">Select vendor</option>
                    {vendorOptions.map((vendor) => (
                      <option key={vendor.id} value={vendor.name}>{vendor.name}</option>
                    ))}
                  </select>
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">{t("destination")}</span>
                  <input
                    type="text"
                    value={destination}
                    onChange={(event) => setDestination(event.target.value)}
                    placeholder={t("destinationPlaceholder")}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px" }}
                  />
                </label>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 18 }}>
                <div>
                  <h3 style={{ fontSize: 17 }} className="font-semibold text-gray-900">Add Farmer Lot</h3>
                  <p style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">
                    Search a farmer, pick one lot, enter packets and rate, then add it to the receipt.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <Users className="w-4 h-4" /> Multiple farmers supported
                </div>
              </div>

              <div>
                <span className="text-sm font-medium text-gray-700">Farmer Search</span>
                <div className="relative" style={{ marginTop: 8 }}>
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={farmerQuery}
                    onChange={(event) => setFarmerQuery(event.target.value)}
                    placeholder={t("farmerSearchPlaceholder")}
                    className="bg-white border border-gray-200 rounded-lg w-full"
                    style={{ paddingLeft: 40, paddingRight: 14, paddingTop: 10, paddingBottom: 10 }}
                  />
                </div>
                {farmerResults.length > 0 ? (
                  <div className="border border-gray-200 rounded-lg bg-white" style={{ marginTop: 8 }}>
                    {farmerResults.map((farmer) => (
                      <button
                        key={farmer.id}
                        type="button"
                        onClick={() => handleFarmerSelect(farmer)}
                        className="w-full text-left hover:bg-gray-50 transition-colors"
                        style={{ padding: "10px 12px", borderBottom: "1px solid #F3F4F6" }}
                      >
                        <div className="font-medium text-gray-900" style={{ fontSize: 14 }}>{farmer.name}</div>
                        <div className="text-gray-500" style={{ fontSize: 12 }}>{farmer.village} | {farmer.phone || "-"}</div>
                      </button>
                    ))}
                  </div>
                ) : null}
                {selectedFarmer ? (
                  <div className="rounded-lg border border-green-200 bg-green-50" style={{ marginTop: 10, padding: "10px 12px" }}>
                    <div className="flex items-center justify-between" style={{ gap: 12 }}>
                      <div>
                        <div className="font-medium text-green-900" style={{ fontSize: 14 }}>{selectedFarmer.name}</div>
                        <div className="text-green-700" style={{ fontSize: 12 }}>
                          {t("account")}: {selectedFarmer.accountNumber} | {t("village")}: {selectedFarmer.village}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFarmer(null);
                          setSelectedLot(null);
                        }}
                        className="text-green-700 hover:text-green-900 text-sm"
                      >
                        Change
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div style={{ marginTop: 18 }}>
                <span className="text-sm font-medium text-gray-700">Available Lots</span>
                <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
                  {farmerLots.length === 0 ? (
                    <div className="text-sm text-gray-500 border border-dashed border-gray-300 rounded-lg" style={{ padding: "12px 14px" }}>
                      Select a farmer to load available stock.
                    </div>
                  ) : farmerLots.map((lot) => (
                    <button
                      key={lot.lotId}
                      type="button"
                      onClick={() => handleLotSelect(lot)}
                      className="text-left rounded-lg border transition-colors"
                      style={{
                        padding: "12px 14px",
                        borderColor: selectedLot?.lotId === lot.lotId ? "#2D5A27" : "#E5E7EB",
                        backgroundColor: selectedLot?.lotId === lot.lotId ? "#F0FDF4" : "#FFFFFF",
                      }}
                    >
                      <div className="font-medium text-gray-900" style={{ fontSize: 14 }}>{lot.id} | {lot.commodity} | {lot.variety}</div>
                      <div className="text-gray-500" style={{ fontSize: 12, marginTop: 4 }}>
                        {t("room")} {lot.room} | {t("available")} {lot.packetsAvailable} {t("packets")} | {t("weight")} {lot.weight}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16, marginTop: 18 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Packets</span>
                  <input
                    type="number"
                    min="1"
                    value={draftPackets}
                    onChange={(event) => setDraftPackets(event.target.value)}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Weight (Qtl)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draftWeightQtl}
                    onChange={(event) => setDraftWeightQtl(event.target.value)}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Rate Per Packet</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draftRatePerPacket}
                    onChange={(event) => setDraftRatePerPacket(event.target.value)}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Advance Amount Received</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draftAdvanceAmount}
                    onChange={(event) => setDraftAdvanceAmount(event.target.value)}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Advance Settled In</span>
                  <select
                    value={draftAdvanceSettledIn}
                    onChange={(event) => setDraftAdvanceSettledIn(event.target.value)}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px" }}
                  >
                    <option value="FARMER">{t("settledInFarmer")}</option>
                    <option value="COLD_STORAGE">{t("settledInColdStorage")}</option>
                  </select>
                </label>
                <div className="rounded-lg border border-dashed border-[#2D5A27]/20 bg-[#F7FBF7]" style={{ padding: "12px 14px", gridColumn: "-2" }}>
                  <div className="text-sm text-gray-500">Draft Gross</div>
                  <div className="font-semibold text-[#2D5A27]" style={{ fontSize: 18, marginTop: 4 }}>{formatCurrency(draftGross)}</div>
                  <div style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">{t("weight")}: {draftWeight.toFixed(2)} Qtl</div>
                </div>
              </div>

              {draftValidationError && selectedLot ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800" style={{ marginTop: 16, padding: "10px 12px", fontSize: 13 }}>
                  {draftValidationError}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-3" style={{ marginTop: 18 }}>
                <button
                  type="button"
                  onClick={resetDraft}
                  className="flex items-center gap-2 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors"
                  style={{ padding: "10px 16px", fontSize: 14 }}
                >
                  <RotateCcw className="w-4 h-4" /> Clear Selection
                </button>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors"
                  style={{ padding: "10px 16px", fontSize: 14 }}
                >
                  <Plus className="w-4 h-4" /> Add To Receipt
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="flex items-center justify-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors disabled:opacity-60"
                  style={{ padding: "10px 16px", fontSize: 14 }}
                >
                  <Save className="w-4 h-4" /> {isSaving ? t("saving") : t("saveSauda")}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors"
                  style={{ padding: "10px 16px", fontSize: 14 }}
                >
                  <RotateCcw className="w-4 h-4" /> Reset Form
                </button>
              </div>
            </div>

          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 18 }}>
                <div>
                  <h3 style={{ fontSize: 17 }} className="font-semibold text-gray-900">Receipt Line Items</h3>
                  <p style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">
                    Review each farmer lot before saving the combined Sauda receipt.
                  </p>
                </div>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr className="border-b border-gray-200">
                      {["Farmer", "Amad", "Commodity", t("packets"), "Rate", "Advance", t("gross"), ""].map((heading) => (
                        <th key={heading} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 8px", fontSize: 11 }}>
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {saleItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center text-gray-500" style={{ padding: "22px 12px", fontSize: 14 }}>
                          Add a farmer lot to start building the Sauda receipt.
                        </td>
                      </tr>
                    ) : (
                      saleItems.map((item) => (
                        <tr key={item.itemId} className="border-b border-gray-100">
                          <td style={{ padding: "12px 8px" }}>
                            <div className="font-medium text-gray-900" style={{ fontSize: 13 }}>{item.farmer.name}</div>
                            <div className="text-gray-500" style={{ fontSize: 11 }}>{item.farmer.village}</div>
                          </td>
                          <td style={{ padding: "12px 8px", fontSize: 13 }} className="text-gray-700">{item.lot.id}</td>
                          <td style={{ padding: "12px 8px" }}>
                            <div className="text-gray-900" style={{ fontSize: 13 }}>{item.lot.commodity}</div>
                            <div className="text-gray-500" style={{ fontSize: 11 }}>{item.lot.variety}</div>
                          </td>
                          <td style={{ padding: "12px 8px", fontSize: 13 }} className="font-medium text-gray-900">{item.packets}</td>
                          <td style={{ padding: "12px 8px", fontSize: 13 }} className="text-blue-700">{formatCurrency(item.ratePerPacket)}</td>
                          <td style={{ padding: "12px 8px", fontSize: 13 }} className="text-amber-700">{formatCurrency(item.advanceAmount)}</td>
                          <td style={{ padding: "12px 8px", fontSize: 13 }} className="font-medium text-[#2D5A27]">{formatCurrency(item.grossAmount)}</td>
                          <td style={{ padding: "12px 8px" }}>
                            <button
                              type="button"
                              onClick={() => handleRemoveLineItem(item.itemId)}
                              className="text-red-600 hover:text-red-800 transition-colors"
                              title="Remove line item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 18 }}>
                <div>
                  <h3 style={{ fontSize: 17 }} className="font-semibold text-gray-900">Remarks</h3>
                  <p style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">
                    Optional notes that apply to the entire Sauda receipt.
                  </p>
                </div>
              </div>

              <div style={{ display: "grid", gap: 16 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Remarks (English)</span>
                  <textarea
                    value={noteEnglish}
                    onChange={(event) => setNoteEnglish(event.target.value)}
                    rows={2}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px", resize: "vertical" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="text-sm font-medium text-gray-700">Remarks (Hindi)</span>
                  <textarea
                    value={noteHindi}
                    onChange={(event) => setNoteHindi(event.target.value)}
                    rows={2}
                    className="bg-white border border-gray-200 rounded-lg"
                    style={{ padding: "10px 12px", resize: "vertical" }}
                  />
                </label>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
              <div className="flex items-center gap-2" style={{ marginBottom: 16 }}>
                <Calculator className="w-4 h-4 text-[#2D5A27]" />
                <h3 style={{ fontSize: 17 }} className="font-semibold text-gray-900">Receipt Summary</h3>
              </div>
              <div style={{ display: "grid", gap: 12 }}>
                {[
                  [t("summaryBuyer"), selectedVendor?.name || "-"],
                  [t("farmers"), summary.farmerCount || "-"],
                  [t("summaryLineItems"), summary.itemCount || "-"],
                  [t("packets"), summary.totalPackets],
                  [t("summaryWeight"), `${summary.totalWeight.toFixed(2)} Qtl`],
                  [t("summaryGross"), formatCurrency(summary.gross)],
                  [t("summaryAdvance"), formatCurrency(summary.advance)],
                  [t("summaryDue"), formatCurrency(summary.due)],
                  [t("summaryStatus"), summary.status],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between" style={{ fontSize: 14 }}>
                    <span className="text-gray-500">{label}</span>
                    <span className="font-medium text-gray-900">{value}</span>
                  </div>
                ))}
              </div>
              {pageValidationError ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800" style={{ marginTop: 16, padding: "10px 12px", fontSize: 13 }}>
                  {pageValidationError}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {showReceiptModal && savedSaudaData ? (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center" style={{ padding: 16 }}>
            <div className="bg-white rounded-2xl shadow-xl" style={{ width: "100%", maxWidth: 760, maxHeight: "90vh", overflowY: "auto" }}>
              <div className="flex items-center justify-between border-b border-gray-200" style={{ padding: "18px 20px" }}>
                <div className="flex items-center gap-2 text-[#2D5A27]">
                  <CheckCircle className="w-5 h-5" />
                  <div>
                    <div className="font-semibold text-gray-900">Sauda Saved</div>
                    <div className="text-sm text-gray-500">Receipt ready for print</div>
                  </div>
                </div>
                <button type="button" onClick={() => setShowReceiptModal(false)} className="text-gray-500 hover:text-gray-900">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div id="sauda-receipt" style={{ padding: "20px 22px" }}>
                <div className="receipt-shell">
                  <div className="receipt-header" style={{ textAlign: "center", borderBottom: "2px solid #2D5A27", paddingBottom: 14 }}>
                    <h1 style={{ margin: 0, fontSize: 18, color: "#1F5D2B", fontWeight: 700 }}>{COMPANY_NAME}</h1>
                    <div style={{ marginTop: 6, fontSize: 14, fontWeight: 700, color: "#2F3A45" }}>सौदा रसीद / Sauda Receipt</div>
                    <div style={{ marginTop: 4, fontSize: 11, color: "#8A8A8A" }}>{APP_NAME}</div>
                  </div>

                  <div className="receipt-number" style={{ marginTop: 18, background: "#F2F2F2", borderRadius: 8, padding: "16px 14px", textAlign: "center" }}>
                    <span style={{ display: "block", fontSize: 11, color: "#666" }}>सौदा नंबर / SAUDA NO.</span>
                    <span style={{ display: "block", marginTop: 4, fontSize: 22, fontWeight: 700, color: "#1F5D2B" }}>{savedSaudaData.receiptNumber}</span>
                  </div>

                  <div className="date-row" style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 16, fontSize: 12, color: "#4B5563" }}>
                    <span>Date / तारीख: <strong style={{ color: "#111827" }}>{formatDateLabel(savedSaudaData.saudaDate)}</strong></span>
                    <span>Time / समय: <strong style={{ color: "#111827" }}>{formatTimeLabel(savedSaudaData.items[0]?.createdAt)}</strong></span>
                  </div>

                  <div className="section" style={{ marginTop: 16 }}>
                    <div className="section-title" style={{ fontSize: 11, color: "#6B7280", textTransform: "uppercase", borderBottom: "1px solid #E5E7EB", paddingBottom: 6, marginBottom: 8 }}>क्रेता विवरण / Buyer Details</div>
                    {[
                      [t("buyerVendor"), savedSaudaData.vendor?.name || "-"],
                      ["Destination / गंतव्य", savedSaudaData.destination || "-"],
                      ["Farmers Covered", savedSaudaData.summary.farmerCount],
                    ].map(([label, value]) => (
                      <div key={label} className="detail-row" style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 6, fontSize: 13 }}>
                        <span className="label" style={{ color: "#4B5563" }}>{label}</span>
                        <span className="value" style={{ fontWeight: 700, color: "#111827", textAlign: "right" }}>{value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="section" style={{ marginTop: 16 }}>
                    <div className="section-title" style={{ fontSize: 11, color: "#6B7280", textTransform: "uppercase", borderBottom: "1px solid #E5E7EB", paddingBottom: 6, marginBottom: 8 }}>सौदा विवरण / Sauda Items</div>
                    <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}>
                      <thead>
                        <tr>
                          {['Sauda', 'Farmer', 'Amad', 'Packets', 'Rate', 'Gross', 'Adv. Received'].map((heading) => (
                            <th key={heading} style={{ textAlign: 'left', padding: '8px 6px', fontSize: 10, textTransform: 'uppercase', color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>{heading}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {savedSaudaData.items.map((item) => (
                          <tr key={item.saudaNumber}>
                            <td style={{ padding: '8px 6px', fontSize: 12, color: '#111827', borderBottom: '1px solid #F3F4F6' }}>{item.saudaNumber}</td>
                            <td>
                              <div style={{ padding: '8px 6px', fontSize: 12, color: '#111827' }}>{item.farmer?.name || "-"}</div>
                              <div style={{ color: "#6B7280", fontSize: 11, padding: '0 6px 8px' }}>{item.lot?.commodity || "-"} / {item.lot?.kism || item.lot?.variety || "-"}</div>
                            </td>
                            <td style={{ padding: '8px 6px', fontSize: 12, color: '#111827', borderBottom: '1px solid #F3F4F6' }}>{item.lot?.amadNumber || "-"}</td>
                            <td style={{ padding: '8px 6px', fontSize: 12, color: '#111827', borderBottom: '1px solid #F3F4F6' }}>{item.packets}</td>
                            <td style={{ padding: '8px 6px', fontSize: 12, color: '#111827', borderBottom: '1px solid #F3F4F6' }}>{formatCurrency(item.ratePerPacket)}</td>
                            <td style={{ padding: '8px 6px', fontSize: 12, color: '#111827', borderBottom: '1px solid #F3F4F6' }}>{formatCurrency(item.grossAmount)}</td>
                            <td style={{ padding: '8px 6px', fontSize: 12, color: '#D97706', borderBottom: '1px solid #F3F4F6' }}>{formatCurrency(item.advanceAmount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="section" style={{ marginTop: 16 }}>
                    <div className="section-title" style={{ fontSize: 11, color: "#6B7280", textTransform: "uppercase", borderBottom: "1px solid #E5E7EB", paddingBottom: 6, marginBottom: 8 }}>नोट्स / Notes</div>
                    {[
                      ["English", savedSaudaData.noteEnglish || "-"],
                      ["Hindi", savedSaudaData.noteHindi || "-"],
                    ].map(([label, value]) => (
                      <div key={label} className="detail-row" style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 6, fontSize: 13 }}>
                        <span className="label" style={{ color: "#4B5563" }}>{label}</span>
                        <span className="value" style={{ fontWeight: 700, color: "#111827", textAlign: "right" }}>{value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="totals" style={{ background: '#285F1F', color: 'white', borderRadius: 10, padding: '16px 18px', marginTop: 16 }}>
                    {[
                      ["कुल पैकेट / Total Packets", savedSaudaData.summary.totalPackets],
                      ["कुल वजन / Total Weight", `${savedSaudaData.summary.totalWeightQtl.toFixed(2)} Qtl`],
                      ["कुल राशि / Gross Amount", formatCurrency(savedSaudaData.summary.totalGross)],
                      ["एडवांस / Advance", formatCurrency(savedSaudaData.summary.totalAdvance)],
                      ["बकाया / Due", formatCurrency(savedSaudaData.summary.totalDue)],
                    ].map(([label, value]) => (
                      <div key={label} className="detail-row" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 10, fontSize: 13 }}>
                        <span className="label" style={{ color: 'rgba(255,255,255,0.82)' }}>{label}</span>
                        <span className="value" style={{ color: 'white', fontWeight: 700, fontSize: 17, textAlign: 'right' }}>{value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="footer" style={{ textAlign: 'center', marginTop: 18, paddingTop: 12, borderTop: '1px dashed #D1D5DB', fontSize: 11, color: '#6B7280' }}>
                    यह रसीद संभाल कर रखें / Keep this receipt safe for settlement and dispatch matching.
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-gray-200" style={{ padding: "16px 20px" }}>
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="flex items-center gap-2 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors"
                  style={{ padding: "10px 16px", fontSize: 14 }}
                >
                  <Printer className="w-4 h-4" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowReceiptModal(false);
                    router.push("/sauda");
                  }}
                  className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors"
                  style={{ padding: "10px 16px", fontSize: 14 }}
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <OtpVerificationDialog
        open={showVerificationDialog}
        phone={approvalPhone}
        purpose="SAUDA_APPROVAL"
        title={t("approveSauda")}
        description={t("approveSaudaDesc")}
        onClose={() => setShowVerificationDialog(false)}
        onVerified={async ({ verificationToken }) => {
          setVerificationSession({
            phone: approvalPhone,
            verificationToken,
          });
          setShowVerificationDialog(false);
          await submitSauda(verificationToken);
        }}
      />
    </>
  );
}
