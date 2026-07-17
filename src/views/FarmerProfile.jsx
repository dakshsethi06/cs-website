"use client";

import { useMemo, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Building2,
  CalendarDays,
  Edit3,
  FileText,
  IndianRupee,
  MapPin,
  Package,
  Phone,
  Receipt,
  Save,
  Tractor,
  TrendingUp,
  Truck,
  User,
  Wallet,
  Warehouse,
  X,
} from "lucide-react";
import entityService from "../services/entityService";
import useFetch from "../hooks/useFetch";
import { DataTableCard, EmptyState, InlinePagination, MetricCard, PageHero, PageTabs, SurfaceCard } from "@/components/ui/primitives";

const tabs = [
  { id: "overview", label: "Overview", icon: User },
  { id: "inventory", label: "Inventory", icon: Package },
  { id: "transactions", label: "Transactions", icon: Truck },
  { id: "billing", label: "Billing", icon: Receipt },
];

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

function formatDate(dateStr) {
  if (!dateStr || dateStr === "-") {
    return "-";
  }

  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusPill(status) {
  if (status === "paid") return { bg: "#DCFCE7", color: "#166534", label: "Paid" };
  if (status === "partial" || status === "pending") return { bg: "#FEF3C7", color: "#B45309", label: "Pending" };
  if (status === "overdue") return { bg: "#FEE2E2", color: "#B91C1C", label: "Overdue" };
  return { bg: "#E5E7EB", color: "#4B5563", label: String(status || "-") };
}

export default function FarmerProfile() {
  const params = useParams();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("overview");
  const [tablePages, setTablePages] = useState({ inventory: 1, transactions: 1, billing: 1 });
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [complianceError, setComplianceError] = useState(null);
  const [complianceSuccess, setComplianceSuccess] = useState(null);
  const [showErasureConfirm, setShowErasureConfirm] = useState(false);
  const [isComplianceRunning, setIsComplianceRunning] = useState(false);
  const farmerId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const { data, loading, error, refetch } = useFetch(() => entityService.getFarmerDetail(farmerId), [farmerId]);
  
  const tD = useTranslations("DPDP");

  const handleDownloadSummary = async () => {
    setIsComplianceRunning(true);
    setComplianceError(null);
    setComplianceSuccess(null);
    try {
      const res = await fetch(`/api/farmers/${farmerId}/compliance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DOWNLOAD" }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to download summary");
      }
      const summaryData = await res.json();
      
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(summaryData, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `farmer-${farmer.accountNumber}-data-summary.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      setComplianceSuccess(tD("downloadSuccess") || "Data summary downloaded successfully.");
    } catch (err) {
      setComplianceError(err.message || "Failed to export data summary");
    } finally {
      setIsComplianceRunning(false);
    }
  };

  const handleEraseData = async () => {
    setIsComplianceRunning(true);
    setComplianceError(null);
    setComplianceSuccess(null);
    try {
      const res = await fetch(`/api/farmers/${farmerId}/compliance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ERASE" }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to erase data");
      }
      setComplianceSuccess(tD("withdrawSuccess") || "Personal data erased successfully.");
      setShowErasureConfirm(false);
      await refetch();
    } catch (err) {
      setComplianceError(err.message || "Failed to erase personal data");
    } finally {
      setIsComplianceRunning(false);
    }
  };

  const farmer = data?.farmer;
  const inventory = data?.inventory || [];
  const loadingEntries = data?.loading || [];
  const dispatchEntries = data?.dispatch || [];
  const salesEntries = data?.sales || [];
  const billingEntries = data?.billing || [];
  const payments = data?.payments || [];
  const rowsPerPage = 8;

  const startEditing = useCallback(() => {
    if (!farmer) return;
    const bd = farmer.bankDetails || {};
    setEditForm({
      name: farmer.name || "",
      fatherName: farmer.fatherName === "-" ? "" : farmer.fatherName || "",
      gender: farmer.gender === "-" ? "" : farmer.gender || "",
      phone: farmer.phone === "-" ? "" : farmer.phone || "",
      altPhone: farmer.altPhone === "-" ? "" : farmer.altPhone || "",
      aadhaarNumber: farmer.aadhaar === "-" ? "" : farmer.aadhaar || "",
      panNumber: farmer.pan === "-" ? "" : farmer.pan || "",
      village: farmer.village === "-" ? "" : farmer.village || "",
      tehsil: farmer.tehsil === "-" ? "" : farmer.tehsil || "",
      district: farmer.district === "-" ? "" : farmer.district || "",
      state: farmer.state === "-" ? "" : farmer.state || "",
      pinCode: farmer.pinCode === "-" ? "" : farmer.pinCode || "",
      address: farmer.fullAddress === "-" ? "" : farmer.fullAddress || "",
      farmerCategory: farmer.farmerCategory === "-" ? "" : farmer.farmerCategory || "",
      primaryCrop: farmer.primaryCrop === "-" ? "" : farmer.primaryCrop || "",
      totalLandAcres: farmer.totalLand === "-" ? null : parseFloat(farmer.totalLand) || null,
      isLocalFarmer: farmer.isLocalFarmer ?? true,
      creditLimit: farmer.creditLimit ?? 0,
      interestRate: farmer.interestRate ?? 0,
      paymentDueDays: farmer.paymentDueDays ?? null,
      notes: farmer.notes || "",
      banks: [{
        bankName: bd.bankName === "-" ? "" : bd.bankName || "",
        branch: bd.branch === "-" ? "" : bd.branch || "",
        accountNumber: bd.accountNumber === "-" ? "" : bd.accountNumber || "",
        ifsc: bd.ifsc === "-" ? "" : bd.ifsc || "",
        upi: bd.upi === "-" ? "" : bd.upi || "",
        isPrimary: true,
      }],
    });
    setSaveError(null);
    setIsEditing(true);
    setActiveTab("overview");
  }, [farmer]);

  const cancelEditing = () => {
    setIsEditing(false);
    setSaveError(null);
  };

  const updateField = (field, value) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateBankField = (field, value) => {
    setEditForm((prev) => ({
      ...prev,
      banks: [{ ...prev.banks[0], [field]: value }],
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await entityService.updateFarmer(farmerId, editForm);
      await refetch();
      setIsEditing(false);
    } catch (err) {
      setSaveError(err.message || "Failed to update farmer profile");
    } finally {
      setSaving(false);
    }
  };

  const transactionRows = useMemo(
    () => [
      ...loadingEntries.map((entry) => ({
        id: `load-${entry.id}`,
        type: "Amad",
        date: entry.date,
        commodity: entry.commodity,
        packets: entry.packets,
        weight: entry.weight,
        counterpart: `${entry.room} / ${entry.rack}`,
        status: entry.status,
      })),
      ...dispatchEntries.map((entry) => ({
        id: `dispatch-${entry.id}`,
        type: "Nikasi",
        date: entry.date,
        commodity: entry.commodity,
        packets: entry.packets,
        weight: entry.weight,
        counterpart: entry.buyer,
        status: entry.status,
      })),
      ...salesEntries.map((entry) => ({
        id: `sale-${entry.id}`,
        type: "Sauda",
        date: entry.date,
        commodity: entry.commodity,
        packets: entry.packets,
        weight: "-",
        counterpart: entry.vendor,
        status: entry.status,
      })),
    ].sort((left, right) => new Date(right.date) - new Date(left.date)),
    [dispatchEntries, loadingEntries, salesEntries]
  );

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="rounded-xl border border-gray-200 animate-pulse bg-white" style={{ padding: 28, height: 540 }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "16px 18px" }}>
        {error}
      </div>
    );
  }

  if (!farmer) {
    return (
      <EmptyState icon={Tractor} title="Farmer not found" actionLabel="Back to Party" onAction={() => router.push("/party")} />
    );
  }

  const paginatedRows = (rows, key) => {
    const page = tablePages[key] || 1;
    const start = (page - 1) * rowsPerPage;
    return rows.slice(start, start + rowsPerPage);
  };

  const totalPages = (rows) => Math.max(1, Math.ceil(rows.length / rowsPerPage));

  const setTablePage = (key, page) => {
    setTablePages((current) => ({ ...current, [key]: page }));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <ProfileHero
        title={farmer.name}
        subtitle={`Account ${farmer.accountNumber} • ${farmer.fatherName ? `S/o ${farmer.fatherName}` : "Farmer Profile"}`}
        status={farmer.status === "active" ? "Active" : "Inactive"}
        chips={[
          { icon: Phone, label: farmer.phone },
          { icon: MapPin, label: [farmer.village, farmer.district, farmer.state].filter((value) => value && value !== "-").join(", ") || "Location pending" },
          { icon: CalendarDays, label: `Joined ${formatDate(farmer.joinDate)}` },
        ]}
        onBack={() => router.push("/party")}
      />

      {!isEditing && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button onClick={startEditing} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: "#166534" }}>
            <Edit3 size={15} /> Edit Profile
          </button>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        <MetricCard icon={Package} accent="#DBEAFE" iconColor="#1D4ED8" label="Live Stock" value={farmer.totalStock} hint="Packets currently available" />
        <MetricCard icon={Warehouse} accent="#EDE9FE" iconColor="#6D28D9" label="Storage Rooms" value={farmer.rooms} hint="Rooms actively holding this farmer's lots" />
        <MetricCard icon={IndianRupee} accent="#FEE2E2" iconColor="#B91C1C" label="Pending Rent" value={formatCurrency(farmer.pendingRent)} hint="Outstanding billed amount" />
        <MetricCard icon={Wallet} accent="#DCFCE7" iconColor="#166534" label="Account Balance" value={formatCurrency(farmer.accountBalance)} hint="Opening balance adjusted with rent and credits" />
      </div>

      <PageTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} tone="green" />

      <div className="rounded-xl border bg-white shadow-sm" style={{ borderColor: "#E5E7EB", boxShadow: "0 18px 40px rgba(15, 23, 42, 0.05)", padding: 24 }}>
          {activeTab === "overview" ? (
            isEditing ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {saveError && (
                  <div className="bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm" style={{ padding: "10px 14px" }}>{saveError}</div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1.35fr 0.95fr", gap: 20 }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <ProfileSection title="Personal Information" icon={User}>
                      <EditGrid fields={[
                        ["name", "Full Name", editForm.name],
                        ["fatherName", "Father's Name", editForm.fatherName],
                        ["gender", "Gender", editForm.gender, "select", [["", "Select"], ["Male", "Male"], ["Female", "Female"], ["Other", "Other"]]],
                        ["phone", "Phone", editForm.phone],
                        ["altPhone", "Alt. Phone", editForm.altPhone],
                        ["aadhaarNumber", "Aadhaar", editForm.aadhaarNumber],
                        ["panNumber", "PAN", editForm.panNumber],
                        ["farmerCategory", "Farmer Category", editForm.farmerCategory],
                      ]} onChange={updateField} />
                    </ProfileSection>

                    <ProfileSection title="Address & Farm Base" icon={MapPin}>
                      <EditGrid fields={[
                        ["address", "Full Address", editForm.address, "textarea"],
                        ["village", "Village", editForm.village],
                        ["tehsil", "Tehsil", editForm.tehsil],
                        ["district", "District", editForm.district],
                        ["state", "State", editForm.state],
                        ["pinCode", "Pin Code", editForm.pinCode],
                        ["isLocalFarmer", "Farmer Type", editForm.isLocalFarmer, "select", [["true", "Local Farmer"], ["false", "Outside Farmer"]]],
                      ]} onChange={(field, value) => {
                        if (field === "isLocalFarmer") updateField(field, value === "true");
                        else updateField(field, value);
                      }} />
                    </ProfileSection>

                    <ProfileSection title="Notes" icon={FileText}>
                      <EditGrid fields={[
                        ["notes", "Internal note", editForm.notes, "textarea"],
                      ]} onChange={updateField} />
                    </ProfileSection>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <ProfileSection title="Commercial Snapshot" icon={TrendingUp}>
                      <EditGrid fields={[
                        ["primaryCrop", "Primary Crop", editForm.primaryCrop],
                        ["creditLimit", "Credit Limit", editForm.creditLimit, "number"],
                        ["interestRate", "Interest Rate (%)", editForm.interestRate, "number"],
                        ["paymentDueDays", "Payment Due Days", editForm.paymentDueDays, "number"],
                      ]} onChange={(field, value) => {
                        if (["creditLimit", "interestRate", "paymentDueDays"].includes(field)) {
                          updateField(field, value === "" ? null : Number(value));
                        } else {
                          updateField(field, value);
                        }
                      }} />
                    </ProfileSection>

                    <ProfileSection title="Banking Details" icon={Building2}>
                      <EditGrid fields={[
                        ["bankName", "Bank Name", editForm.banks?.[0]?.bankName],
                        ["branch", "Branch", editForm.banks?.[0]?.branch],
                        ["accountNumber", "Account Number", editForm.banks?.[0]?.accountNumber],
                        ["ifsc", "IFSC", editForm.banks?.[0]?.ifsc],
                        ["upi", "UPI", editForm.banks?.[0]?.upi],
                      ]} onChange={(field, value) => updateBankField(field, value)} />
                    </ProfileSection>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
                  <button onClick={cancelEditing} disabled={saving} className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border" style={{ borderColor: "#D1D5DB", color: "#374151" }}>
                    <X size={15} /> Cancel
                  </button>
                  <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: saving ? "#9CA3AF" : "#166534" }}>
                    <Save size={15} /> {saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1.35fr 0.95fr", gap: 20 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <ProfileSection title="Personal Information" icon={User}>
                  <DetailGrid items={[["Full Name", farmer.name], ["Father's Name", farmer.fatherName || "-"], ["Gender", farmer.gender], ["Phone", farmer.phone], ["Alt. Phone", farmer.altPhone], ["Aadhaar", farmer.aadhaar], ["PAN", farmer.pan], ["Join Date", formatDate(farmer.joinDate)], ["Farmer Category", farmer.farmerCategory]]} />
                </ProfileSection>

                <ProfileSection title="Address & Farm Base" icon={MapPin}>
                  <HighlightPanel title="Full Address" value={farmer.fullAddress} />
                  <DetailGrid items={[["Village", farmer.village], ["Tehsil", farmer.tehsil], ["District", farmer.district], ["State", farmer.state], ["Pin Code", farmer.pinCode], ["Farmer Type", farmer.isLocalFarmer ? "Local Farmer" : "Outside Farmer"]]} />
                </ProfileSection>

                <ProfileSection title="Activity Notes" icon={FileText}>
                  <HighlightPanel title="Internal note" value={farmer.notes || "No notes added for this farmer yet."} />
                  <DetailGrid items={[["Ledger Entries", `${billingEntries.length} invoices`], ["Payments", `${payments.length} movements`]]} />
                </ProfileSection>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <ProfileSection title="Commercial Snapshot" icon={TrendingUp}>
                  <DetailGrid items={[["Total Land", farmer.totalLand], ["Primary Crop", farmer.primaryCrop], ["Credit Limit", formatCurrency(farmer.creditLimit)], ["Interest Rate", `${farmer.interestRate}% per month`], ["Opening Balance", formatCurrency(farmer.openingBalance)], ["Sale Credits", formatCurrency(farmer.saleCredits)], ["Payment Due", farmer.paymentDueDays ? `${farmer.paymentDueDays} days` : "-"]]} />
                </ProfileSection>

                <ProfileSection title="Banking Details" icon={Building2}>
                  <DetailGrid items={[["Bank Name", farmer.bankDetails.bankName], ["Branch", farmer.bankDetails.branch], ["Account Number", farmer.bankDetails.accountNumber], ["IFSC", farmer.bankDetails.ifsc], ["UPI", farmer.bankDetails.upi]]} />
                </ProfileSection>

                <ProfileSection title="DPDP Compliance & Data Rights" icon={FileText}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <p style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.5 }}>
                      Under the DPDP Act 2023, the data principal has the right to access a summary of their personal data or withdraw consent and request data erasure.
                    </p>
                    {complianceError && (
                      <div className="text-red-700 text-xs bg-red-50 border border-red-200 rounded-lg p-2.5">
                        {complianceError}
                      </div>
                    )}
                    {complianceSuccess && (
                      <div className="text-green-700 text-xs bg-green-50 border border-green-200 rounded-lg p-2.5">
                        {complianceSuccess}
                      </div>
                    )}
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <button
                        onClick={handleDownloadSummary}
                        disabled={isComplianceRunning}
                        className="w-full text-xs font-semibold py-2 px-3 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
                      >
                        {tD("downloadBtn")}
                      </button>
                      {farmer.status === "active" && (
                        <button
                          onClick={() => setShowErasureConfirm(true)}
                          disabled={isComplianceRunning}
                          className="w-full text-xs font-semibold py-2 px-3 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition-colors disabled:opacity-50"
                        >
                          {tD("withdrawBtn")}
                        </button>
                      )}
                    </div>
                  </div>
                </ProfileSection>
              </div>
            </div>
            )
          ) : null}

          {activeTab === "inventory" ? (
            <DataTableCard
              title={`Current Inventory (${inventory.length} lots)`}
              description="Live stock visibility across room and rack locations."
              emptyLabel="No inventory items found for this farmer"
              icon={Package}
              rows={inventory}
              countLabel={`${inventory.length} rows`}
              toolbar={
                <InlinePagination
                  page={tablePages.inventory}
                  totalPages={totalPages(inventory)}
                  onPrevious={() => setTablePage("inventory", Math.max(1, tablePages.inventory - 1))}
                  onNext={() => setTablePage("inventory", Math.min(totalPages(inventory), tablePages.inventory + 1))}
                />
              }
              headers={["Lot#", "Commodity", "Room", "Quantity", "Entry Date", "Days Stored"]}
            >
              {paginatedRows(inventory, "inventory").map((item) => (
                <tr key={item.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 font-medium text-gray-900">{item.lotNumber}</td>
                  <td className="py-3 px-4">{item.commodity}</td>
                  <td className="py-3 px-4">{item.room} / {item.rack}</td>
                  <td className="py-3 px-4">{item.quantity}</td>
                  <td className="py-3 px-4">{formatDate(item.entryDate)}</td>
                  <td className="py-3 px-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: item.daysStored > 90 ? "#FEE2E2" : item.daysStored > 60 ? "#FEF3C7" : "#DCFCE7", color: item.daysStored > 90 ? "#B91C1C" : item.daysStored > 60 ? "#B45309" : "#166534" }}>
                      {item.daysStored} days
                    </span>
                  </td>
                </tr>
              ))}
            </DataTableCard>
          ) : null}

          {activeTab === "transactions" ? (
            <DataTableCard
              title={`Transactions (${transactionRows.length})`}
              description="Combined loading, dispatch, and sale activity ordered by latest date."
              emptyLabel="No loading, dispatch, or sauda records found"
              icon={Truck}
              rows={transactionRows}
              tableWrapperClassName="rounded-lg"
              countLabel={`${transactionRows.length} rows`}
              toolbar={
                <InlinePagination
                  page={tablePages.transactions}
                  totalPages={totalPages(transactionRows)}
                  onPrevious={() => setTablePage("transactions", Math.max(1, tablePages.transactions - 1))}
                  onNext={() => setTablePage("transactions", Math.min(totalPages(transactionRows), tablePages.transactions + 1))}
                />
              }
              headers={["Type", "Date", "Commodity", "Packets", "Weight", "Counterparty", "Status"]}
            >
              {paginatedRows(transactionRows, "transactions").map((row) => (
                <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 font-medium text-gray-900">{row.type}</td>
                  <td className="py-3 px-4">{formatDate(row.date)}</td>
                  <td className="py-3 px-4">{row.commodity}</td>
                  <td className="py-3 px-4">{row.packets}</td>
                  <td className="py-3 px-4">{row.weight === "-" ? "-" : `${row.weight} Qtl`}</td>
                  <td className="py-3 px-4">{row.counterpart}</td>
                  <td className="py-3 px-4">{String(row.status).replaceAll("_", " ")}</td>
                </tr>
              ))}
            </DataTableCard>
          ) : null}

          {activeTab === "billing" ? (
            <DataTableCard
              title={`Billing History (${billingEntries.length})`}
              description="Invoices raised against storage, handling, and related farmer charges."
              emptyLabel="No billing entries found for this farmer"
              icon={Receipt}
              rows={billingEntries}
              countLabel={`${billingEntries.length} rows`}
              toolbar={
                <InlinePagination
                  page={tablePages.billing}
                  totalPages={totalPages(billingEntries)}
                  onPrevious={() => setTablePage("billing", Math.max(1, tablePages.billing - 1))}
                  onNext={() => setTablePage("billing", Math.min(totalPages(billingEntries), tablePages.billing + 1))}
                />
              }
              headers={["Invoice", "Date", "Type", "Period", "Amount", "Paid", "Balance", "Status"]}
            >
              {paginatedRows(billingEntries, "billing").map((bill) => {
                const pill = statusPill(bill.status);
                return (
                  <tr key={bill.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 font-medium text-gray-900">{bill.invoiceNumber}</td>
                    <td className="py-3 px-4">{formatDate(bill.date)}</td>
                    <td className="py-3 px-4">{bill.type}</td>
                    <td className="py-3 px-4">{bill.period}</td>
                    <td className="py-3 px-4">{formatCurrency(bill.amount)}</td>
                    <td className="py-3 px-4 text-green-700">{formatCurrency(bill.paid)}</td>
                    <td className="py-3 px-4 text-red-700">{formatCurrency(bill.balance)}</td>
                    <td className="py-3 px-4"><span className="px-3 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: pill.bg, color: pill.color }}>{pill.label}</span></td>
                  </tr>
                );
              })}
            </DataTableCard>
          ) : null}
      </div>

      {showErasureConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" style={{ padding: 20 }}>
          <div className="bg-white rounded-xl shadow-2xl p-6" style={{ width: "100%", maxWidth: 440 }}>
            <h3 className="text-lg font-bold text-red-600 mb-2">{tD("noticeTitle")}</h3>
            <p className="text-sm text-gray-600 mb-6" style={{ lineHeight: 1.6 }}>
              {tD("withdrawConfirm")}
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowErasureConfirm(false)}
                disabled={isComplianceRunning}
                className="px-4 py-2 border rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleEraseData}
                disabled={isComplianceRunning}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700"
              >
                {isComplianceRunning ? "Erasing..." : "Erase Data"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileHero({ title, subtitle, status, chips, onBack }) {
  return <PageHero title={title} description={subtitle} badge="Profile Workspace" tone="green" backAction={{ onClick: onBack, label: "Back to party" }} meta={chips} aside={{ label: "Profile Status", value: status, description: "Structured summary of commercial exposure, identity details, and related transaction history." }} />;
}

function ProfileSection({ title, icon: Icon, children }) {
  return <SurfaceCard title={title} icon={Icon}>{children}</SurfaceCard>;
}

function DetailGrid({ items }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
      {items.map(([label, value]) => (
        <div key={label} className="rounded-2xl" style={{ padding: 14, backgroundColor: "#F8FAFC", border: "1px solid #EEF2F7" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>{label}</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", lineHeight: 1.5 }}>{value || "-"}</div>
        </div>
      ))}
    </div>
  );
}

function HighlightPanel({ title, value }) {
  return (
    <div className="rounded-2xl" style={{ padding: 16, background: "linear-gradient(180deg, #F8FAFC 0%, #F1F5F9 100%)", border: "1px solid #E2E8F0" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>{title}</div>
      <div style={{ fontSize: 14, color: "#111827", lineHeight: 1.6 }}>{value || "-"}</div>
    </div>
  );
}

function EditGrid({ fields, onChange }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
      {fields.map(([key, label, value, type, options]) => (
        <div key={key} className="rounded-2xl" style={{ padding: 14, backgroundColor: "#F8FAFC", border: "1px solid #EEF2F7" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>{label}</div>
          {type === "textarea" ? (
            <textarea
              value={value || ""}
              onChange={(e) => onChange(key, e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              style={{ resize: "vertical" }}
            />
          ) : type === "select" ? (
            <select
              value={String(value ?? "")}
              onChange={(e) => onChange(key, e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            >
              {options.map(([val, lbl]) => (
                <option key={val} value={val}>{lbl}</option>
              ))}
            </select>
          ) : (
            <input
              type={type === "number" ? "number" : "text"}
              value={value ?? ""}
              onChange={(e) => onChange(key, type === "number" ? e.target.value : e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            />
          )}
        </div>
      ))}
    </div>
  );
}

