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
  Phone,
  Receipt,
  Save,
  ShoppingBag,
  Store,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import entityService from "../services/entityService";
import useFetch from "../hooks/useFetch";
import { DataTableCard, EmptyState, InlinePagination, MetricCard, PageHero, PageTabs, SurfaceCard } from "@/components/ui/primitives";

const tabs = [
  { id: "overview", label: "Overview", icon: Store },
  { id: "purchases", label: "Purchases", icon: Truck },
  { id: "deals", label: "Sauda", icon: ShoppingBag },
  { id: "billing", label: "Billing", icon: Receipt },
  { id: "payments", label: "Ledger", icon: Wallet },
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
  if (status === "paid" || status === "completed") return { bg: "#DCFCE7", color: "#166534", label: "Completed" };
  if (status === "partial" || status === "pending") return { bg: "#FEF3C7", color: "#B45309", label: "Pending" };
  if (status === "overdue") return { bg: "#FEE2E2", color: "#B91C1C", label: "Overdue" };
  return { bg: "#E5E7EB", color: "#4B5563", label: String(status || "-") };
}

export default function VendorProfile() {
  const params = useParams();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("overview");
  const [tablePages, setTablePages] = useState({ purchases: 1, deals: 1, billing: 1, payments: 1 });
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [complianceError, setComplianceError] = useState(null);
  const [complianceSuccess, setComplianceSuccess] = useState(null);
  const [showErasureConfirm, setShowErasureConfirm] = useState(false);
  const [isComplianceRunning, setIsComplianceRunning] = useState(false);
  const vendorId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const { data, loading, error, refetch } = useFetch(() => entityService.getVendorDetail(vendorId), [vendorId]);

  const tD = useTranslations("DPDP");

  const handleDownloadSummary = async () => {
    setIsComplianceRunning(true);
    setComplianceError(null);
    setComplianceSuccess(null);
    try {
      const res = await fetch(`/api/vendors/${vendorId}/compliance`, {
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
      downloadAnchor.setAttribute("download", `vendor-${vendor?.vendorCode || "summary"}-data-summary.json`);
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
      const res = await fetch(`/api/vendors/${vendorId}/compliance`, {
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

  const vendor = data?.vendor;
  const purchases = data?.purchases || [];
  const deals = data?.deals || [];
  const billingEntries = data?.billing || [];
  const payments = data?.payments || [];
  const rowsPerPage = 8;

  const startEditing = useCallback(() => {
    if (!vendor) return;
    const bd = vendor.bankDetails || {};
    setEditForm({
      name: vendor.name || "",
      gender: vendor.gender === "-" ? "" : vendor.gender || "",
      contactPerson: vendor.contactPerson === "-" ? "" : vendor.contactPerson || "",
      phone: vendor.phone === "-" ? "" : vendor.phone || "",
      altPhone: vendor.altPhone === "-" ? "" : vendor.altPhone || "",
      email: vendor.email === "-" ? "" : vendor.email || "",
      gstNumber: vendor.gstNumber === "-" ? "" : vendor.gstNumber || "",
      panNumber: vendor.panNumber === "-" ? "" : vendor.panNumber || "",
      city: vendor.city === "-" ? "" : vendor.city || "",
      district: vendor.district === "-" ? "" : vendor.district || "",
      state: vendor.state === "-" ? "" : vendor.state || "",
      pinCode: vendor.pinCode === "-" ? "" : vendor.pinCode || "",
      address: vendor.fullAddress === "-" ? "" : vendor.fullAddress || "",
      vendorType: vendor.vendorType === "-" ? "" : vendor.vendorType || "",
      vendorSubtype: vendor.vendorSubtype === "-" ? "" : vendor.vendorSubtype || "",
      contractorService: vendor.contractorService === "-" ? "" : vendor.contractorService || "",
      serviceChargePerPacket: vendor.serviceChargePerPacket ?? null,
      primaryCommodity: vendor.primaryCommodity === "-" ? "" : vendor.primaryCommodity || "",
      creditLimit: vendor.creditLimit ?? 0,
      paymentTerms: vendor.paymentTerms === "-" ? "" : vendor.paymentTerms || "",
      notes: vendor.notes || "",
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
  }, [vendor]);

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
      await entityService.updateVendor(vendorId, editForm);
      await refetch();
      setIsEditing(false);
    } catch (err) {
      setSaveError(err.message || "Failed to update vendor profile");
    } finally {
      setSaving(false);
    }
  };

  const purchaseRows = useMemo(
    () => [...purchases].sort((left, right) => new Date(right.date) - new Date(left.date)),
    [purchases]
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

  if (!vendor) {
    return (
      <EmptyState icon={Store} title="Vendor not found" actionLabel="Back to Party" onAction={() => router.push("/party")} />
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
        title={vendor.name}
        subtitle={`${vendor.vendorType} • ${vendor.vendorSubtype} • Vendor Code ${vendor.vendorCode}`}
        status={vendor.status === "active" ? "Active" : "Inactive"}
        chips={[
          { icon: Phone, label: vendor.phone },
          { icon: MapPin, label: [vendor.city, vendor.district, vendor.state].filter((value) => value && value !== "-").join(", ") || "Location pending" },
          { icon: CalendarDays, label: `Credit Limit ${formatCurrency(vendor.creditLimit)}` },
        ]}
        onBack={() => router.push("/party")}
      />

      {!isEditing && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button onClick={startEditing} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: "#1D4ED8" }}>
            <Edit3 size={15} /> Edit Profile
          </button>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        <MetricCard icon={Truck} accent="#DBEAFE" iconColor="#1D4ED8" label="Purchase Volume" value={`${vendor.totalPurchases} Qtl`} hint="Total inbound purchase weight" />
        <MetricCard icon={IndianRupee} accent="#FEF3C7" iconColor="#B45309" label="Pending Payment" value={formatCurrency(vendor.pendingPayment)} hint="Unpaid vendor ledger balance" />
        <MetricCard icon={Wallet} accent="#DCFCE7" iconColor="#166534" label="Sale Liability" value={formatCurrency(vendor.saleLiability)} hint="Inbound payment exposure" />
        <MetricCard icon={Receipt} accent="#EDE9FE" iconColor="#6D28D9" label="Credit Limit" value={formatCurrency(vendor.creditLimit)} hint="Commercial threshold configured for this vendor" />
      </div>

      <PageTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} tone="ocean" />

      <div className="rounded-xl border bg-white shadow-sm" style={{ borderColor: "#E5E7EB", boxShadow: "0 18px 40px rgba(15, 23, 42, 0.05)", padding: 24 }}>
          {activeTab === "overview" ? (
            isEditing ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {saveError && (
                  <div className="bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm" style={{ padding: "10px 14px" }}>{saveError}</div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1.35fr 0.95fr", gap: 20 }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <ProfileSection title="Basic Information" icon={Store}>
                      <EditGrid fields={[
                        ["name", "Name", editForm.name],
                        ["gender", "Gender", editForm.gender, "select", [["", "Select"], ["Male", "Male"], ["Female", "Female"], ["Other", "Other"]]],
                        ["contactPerson", "Contact Person", editForm.contactPerson],
                        ["phone", "Phone", editForm.phone],
                        ["altPhone", "Alt. Phone", editForm.altPhone],
                        ["email", "Email", editForm.email],
                        ["paymentTerms", "Payment Terms", editForm.paymentTerms],
                      ]} onChange={updateField} />
                    </ProfileSection>

                    <ProfileSection title="Location & Address" icon={MapPin}>
                      <EditGrid fields={[
                        ["address", "Full Address", editForm.address, "textarea"],
                        ["city", "City", editForm.city],
                        ["district", "District", editForm.district],
                        ["state", "State", editForm.state],
                        ["pinCode", "Pin Code", editForm.pinCode],
                      ]} onChange={updateField} />
                    </ProfileSection>

                    <ProfileSection title="Notes" icon={FileText}>
                      <EditGrid fields={[
                        ["notes", "Internal note", editForm.notes, "textarea"],
                      ]} onChange={updateField} />
                    </ProfileSection>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <ProfileSection title="Business Details" icon={TrendingUp}>
                      <EditGrid fields={[
                        ["vendorType", "Vendor Type", editForm.vendorType],
                        ["vendorSubtype", "Vendor Subtype", editForm.vendorSubtype],
                        ["primaryCommodity", "Primary Commodity", editForm.primaryCommodity],
                        ["gstNumber", "GST No.", editForm.gstNumber],
                        ["panNumber", "PAN No.", editForm.panNumber],
                        ["contractorService", "Contractor Service", editForm.contractorService],
                        ["serviceChargePerPacket", "Service Charge/Packet", editForm.serviceChargePerPacket, "number"],
                        ["creditLimit", "Credit Limit", editForm.creditLimit, "number"],
                      ]} onChange={(field, value) => {
                        if (["serviceChargePerPacket", "creditLimit"].includes(field)) {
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
                  <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: saving ? "#9CA3AF" : "#1D4ED8" }}>
                    <Save size={15} /> {saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1.35fr 0.95fr", gap: 20 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <ProfileSection title="Basic Information" icon={Store}>
                  <DetailGrid items={[["Vendor Code", vendor.vendorCode], ["Name", vendor.name], ["Gender", vendor.gender], ["Contact Person", vendor.contactPerson], ["Phone", vendor.phone], ["Alt. Phone", vendor.altPhone], ["Email", vendor.email], ["Payment Terms", vendor.paymentTerms]]} />
                </ProfileSection>

                <ProfileSection title="Location & Address" icon={MapPin}>
                  <HighlightPanel title="Full Address" value={vendor.fullAddress} />
                  <DetailGrid items={[["City", vendor.city], ["District", vendor.district], ["State", vendor.state], ["Pin Code", vendor.pinCode]]} />
                </ProfileSection>

                <ProfileSection title="Commercial Notes" icon={FileText}>
                  <HighlightPanel title="Internal note" value={vendor.notes || "No notes added for this vendor yet."} />
                  <DetailGrid items={[["Billing Entries", `${billingEntries.length} invoices`], ["Ledger Movements", `${payments.length} records`]]} />
                </ProfileSection>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <ProfileSection title="Business Details" icon={TrendingUp}>
                  <DetailGrid items={[["Vendor Type", vendor.vendorType], ["Vendor Subtype", vendor.vendorSubtype], ["Primary Commodity", vendor.primaryCommodity], ["GST No.", vendor.gstNumber], ["PAN No.", vendor.panNumber], ["Contractor Service", vendor.contractorService]]} />
                </ProfileSection>

                <ProfileSection title="Banking Details" icon={Building2}>
                  <DetailGrid items={[["Bank Name", vendor.bankDetails.bankName], ["Branch", vendor.bankDetails.branch], ["Account Number", vendor.bankDetails.accountNumber], ["IFSC", vendor.bankDetails.ifsc], ["UPI", vendor.bankDetails.upi]]} />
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
                      {vendor.status === "active" && (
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

          {activeTab === "purchases" ? (
            <DataTableCard
              title={`Purchase Dispatches (${purchaseRows.length})`}
              description="All nikasi movement records routed to this vendor."
              emptyLabel="No vendor dispatch records found"
              icon={Truck}
              rows={purchaseRows}
              countLabel={`${purchaseRows.length} rows`}
              toolbar={
                <InlinePagination
                  page={tablePages.purchases}
                  totalPages={totalPages(purchaseRows)}
                  onPrevious={() => setTablePage("purchases", Math.max(1, tablePages.purchases - 1))}
                  onNext={() => setTablePage("purchases", Math.min(totalPages(purchaseRows), tablePages.purchases + 1))}
                />
              }
              headers={["Nikasi", "Date", "Farmer", "Commodity", "Packets", "Weight", "Status"]}
            >
              {paginatedRows(purchaseRows, "purchases").map((row) => (
                <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 font-medium text-gray-900">{row.nikasiNumber}</td>
                  <td className="py-3 px-4">{formatDate(row.date)}</td>
                  <td className="py-3 px-4">{row.farmer}</td>
                  <td className="py-3 px-4">{row.commodity} / {row.variety}</td>
                  <td className="py-3 px-4">{row.packets}</td>
                  <td className="py-3 px-4">{row.weight} Qtl</td>
                  <td className="py-3 px-4">{String(row.status).replaceAll("_", " ")}</td>
                </tr>
              ))}
            </DataTableCard>
          ) : null}

          {activeTab === "deals" ? (
            <DataTableCard
              title={`Sauda Deals (${deals.length})`}
              description="Committed deal activity and current dispatch progress."
              emptyLabel="No sauda deals found for this vendor"
              icon={ShoppingBag}
              rows={deals}
              countLabel={`${deals.length} rows`}
              toolbar={
                <InlinePagination
                  page={tablePages.deals}
                  totalPages={totalPages(deals)}
                  onPrevious={() => setTablePage("deals", Math.max(1, tablePages.deals - 1))}
                  onNext={() => setTablePage("deals", Math.min(totalPages(deals), tablePages.deals + 1))}
                />
              }
              headers={["Sauda", "Date", "Farmer", "Commodity", "Packets", "Dispatched", "Gross", "Status"]}
            >
              {paginatedRows(deals, "deals").map((row) => (
                <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 font-medium text-gray-900">{row.saudaNumber}</td>
                  <td className="py-3 px-4">{formatDate(row.date)}</td>
                  <td className="py-3 px-4">{row.farmer}</td>
                  <td className="py-3 px-4">{row.commodity}</td>
                  <td className="py-3 px-4">{row.packets}</td>
                  <td className="py-3 px-4">{row.dispatchedPackets}</td>
                  <td className="py-3 px-4">{formatCurrency(row.grossAmount)}</td>
                  <td className="py-3 px-4">{row.status}</td>
                </tr>
              ))}
            </DataTableCard>
          ) : null}

          {activeTab === "billing" ? (
            <DataTableCard
              title={`Billing History (${billingEntries.length})`}
              description="Payables and charge entries linked to this vendor."
              emptyLabel="No billing entries found for this vendor"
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
              headers={["Invoice", "Date", "Type", "Description", "Amount", "Paid", "Balance", "Status"]}
            >
              {paginatedRows(billingEntries, "billing").map((bill) => {
                const pill = statusPill(bill.status);
                return (
                  <tr key={bill.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 font-medium text-gray-900">{bill.invoiceNumber}</td>
                    <td className="py-3 px-4">{formatDate(bill.date)}</td>
                    <td className="py-3 px-4">{bill.type}</td>
                    <td className="py-3 px-4">{bill.description}</td>
                    <td className="py-3 px-4">{formatCurrency(bill.amount)}</td>
                    <td className="py-3 px-4 text-green-700">{formatCurrency(bill.paid)}</td>
                    <td className="py-3 px-4 text-red-700">{formatCurrency(bill.balance)}</td>
                    <td className="py-3 px-4"><span className="px-3 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: pill.bg, color: pill.color }}>{pill.label}</span></td>
                  </tr>
                );
              })}
            </DataTableCard>
          ) : null}

          {activeTab === "payments" ? (
            <DataTableCard
              title={`Ledger Movements (${payments.length})`}
              description="Inbound and outbound payment movement linked to this vendor ledger."
              emptyLabel="No payment or ledger movements found"
              icon={Wallet}
              rows={payments}
              countLabel={`${payments.length} rows`}
              toolbar={
                <InlinePagination
                  page={tablePages.payments}
                  totalPages={totalPages(payments)}
                  onPrevious={() => setTablePage("payments", Math.max(1, tablePages.payments - 1))}
                  onNext={() => setTablePage("payments", Math.min(totalPages(payments), tablePages.payments + 1))}
                />
              }
              headers={["Date", "Direction", "Amount", "Mode", "Reference", "Note"]}
            >
              {paginatedRows(payments, "payments").map((row) => (
                <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4">{formatDate(row.date)}</td>
                  <td className="py-3 px-4">{row.direction}</td>
                  <td className="py-3 px-4">{formatCurrency(row.amount)}</td>
                  <td className="py-3 px-4">{row.mode}</td>
                  <td className="py-3 px-4">{row.reference}</td>
                  <td className="py-3 px-4">{row.note}</td>
                </tr>
              ))}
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
  return <PageHero title={title} description={subtitle} badge="Profile Workspace" tone="green" backAction={{ onClick: onBack, label: "Back to party" }} meta={chips} aside={{ label: "Profile Status", value: status, description: "Focused commercial view of purchases, sauda commitments, billing exposure, and ledger activity." }} />;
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
    <div className="rounded-2xl" style={{ padding: 16, background: "linear-gradient(180deg, #F8FAFC 0%, #EFF6FF 100%)", border: "1px solid #DBEAFE" }}>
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
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              style={{ resize: "vertical" }}
            />
          ) : type === "select" ? (
            <select
              value={String(value ?? "")}
              onChange={(e) => onChange(key, e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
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
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          )}
        </div>
      ))}
    </div>
  );
}

