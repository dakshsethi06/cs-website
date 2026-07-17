"use client";

import { Search, Plus, Phone, MapPin, ChevronRight, Users, Store, IndianRupee } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import useFetch from "../hooks/useFetch";
import dashboardService from "../services/dashboardService";
import { useTranslations } from "next-intl";

export default function Party() {
  const router = useRouter();
  const t = useTranslations("Party");
  const { data: farmersData, loading: farmersLoading } = useFetch(() => dashboardService.getFarmers());
  const { data: vendorsData, loading: vendorsLoading } = useFetch(() => dashboardService.getVendors());
  const [activeTab, setActiveTab] = useState(null); // null = overview, "farmers" or "vendors"
  const [search, setSearch] = useState("");

  const loading = farmersLoading || vendorsLoading;

  if (loading || !farmersData || !vendorsData) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: "22px 24px", height: 400 }} />
      </div>
    );
  }

  // Calculate stats
  const totalFarmers = farmersData.length;
  const totalVendors = vendorsData.length;
  const pendingRentFromFarmers = farmersData.reduce((s, f) => s + f.pendingRent, 0);
  const pendingPaymentFromVendors = vendorsData.reduce((s, v) => s + v.pendingPayment, 0);

  // Filter data based on search
  const filteredFarmers = farmersData.filter(
    (f) =>
      f.name.toLowerCase().includes(search.toLowerCase()) ||
      f.village.toLowerCase().includes(search.toLowerCase())
  );

  const filteredVendors = vendorsData.filter(
    (v) =>
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      v.address.toLowerCase().includes(search.toLowerCase())
  );

  // Overview page with stats and two options
  if (activeTab === null) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Stats Row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
          {[
            { label: t("totalFarmers"), value: totalFarmers, icon: Users, color: "#2D5A27" },
            { label: t("totalVendors"), value: totalVendors, icon: Store, color: "#2563EB" },
            { label: t("pendingRent"), value: `₹${pendingRentFromFarmers.toLocaleString("en-IN")}`, icon: IndianRupee, color: "#DC2626" },
            { label: t("pendingFromVendors"), value: `₹${pendingPaymentFromVendors.toLocaleString("en-IN")}`, icon: IndianRupee, color: "#D97706" },
          ].map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
                <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
                  <p style={{ fontSize: 11 }} className="font-semibold text-gray-400 uppercase tracking-wider">{s.label}</p>
                  <div className="rounded-lg p-2" style={{ backgroundColor: `${s.color}15` }}>
                    <Icon className="w-4 h-4" style={{ color: s.color }} />
                  </div>
                </div>
                <span style={{ fontSize: 28 }} className="font-bold text-gray-900">{s.value}</span>
              </div>
            );
          })}
        </div>

        {/* Two Options: Farmers & Vendors */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          {/* Farmers Card */}
          <div
            onClick={() => setActiveTab("farmers")}
            className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-[#2D5A27] transition-all cursor-pointer"
            style={{ padding: "32px 28px" }}
          >
            <div className="flex items-center gap-4" style={{ marginBottom: 20 }}>
              <div className="rounded-xl p-4" style={{ backgroundColor: "#E8F5E9" }}>
                <Users className="w-8 h-8" style={{ color: "#2D5A27" }} />
              </div>
              <div>
                <h3 style={{ fontSize: 20 }} className="font-bold text-gray-900">{t("farmers")}</h3>
                <p style={{ fontSize: 13 }} className="text-gray-500">{t("farmersDesc")}</p>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p style={{ fontSize: 12 }} className="text-gray-400 mb-1">{t("activeFarmers")}</p>
                <span style={{ fontSize: 24 }} className="font-bold text-[#2D5A27]">
                  {farmersData.filter(f => f.status === "active").length}
                </span>
              </div>
              <div>
                <p style={{ fontSize: 12 }} className="text-gray-400 mb-1">{t("pendingRent")}</p>
                <span style={{ fontSize: 18 }} className="font-semibold text-red-600">
                  ₹{pendingRentFromFarmers.toLocaleString("en-IN")}
                </span>
              </div>
              <ChevronRight className="w-6 h-6 text-gray-400" />
            </div>
          </div>

          {/* Vendors Card */}
          <div
            onClick={() => setActiveTab("vendors")}
            className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-[#2563EB] transition-all cursor-pointer"
            style={{ padding: "32px 28px" }}
          >
            <div className="flex items-center gap-4" style={{ marginBottom: 20 }}>
              <div className="rounded-xl p-4" style={{ backgroundColor: "#DBEAFE" }}>
                <Store className="w-8 h-8" style={{ color: "#2563EB" }} />
              </div>
              <div>
                <h3 style={{ fontSize: 20 }} className="font-bold text-gray-900">{t("vendors")}</h3>
                <p style={{ fontSize: 13 }} className="text-gray-500">{t("vendorsDesc")}</p>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p style={{ fontSize: 12 }} className="text-gray-400 mb-1">{t("activeVendors")}</p>
                <span style={{ fontSize: 24 }} className="font-bold text-[#2563EB]">
                  {vendorsData.filter(v => v.status === "active").length}
                </span>
              </div>
              <div>
                <p style={{ fontSize: 12 }} className="text-gray-400 mb-1">{t("pendingPayment")}</p>
                <span style={{ fontSize: 18 }} className="font-semibold text-amber-600">
                  ₹{pendingPaymentFromVendors.toLocaleString("en-IN")}
                </span>
              </div>
              <ChevronRight className="w-6 h-6 text-gray-400" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Farmers Tab
  if (activeTab === "farmers") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Back & Stats Row */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => setActiveTab(null)}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
            style={{ fontSize: 14 }}
          >
            <ChevronRight className="w-4 h-4 rotate-180" />
            Back to Party
          </button>
        </div>

        {/* Stats Row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          {[
            { label: t("totalFarmers"), value: totalFarmers },
            { label: t("activeFarmers"), value: farmersData.filter(f => f.status === "active").length },
            { label: t("pendingRent"), value: `₹${pendingRentFromFarmers.toLocaleString("en-IN")}` },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
              <p style={{ fontSize: 11, marginBottom: 8 }} className="font-semibold text-gray-400 uppercase tracking-wider">{s.label}</p>
              <span style={{ fontSize: 28 }} className="font-bold text-gray-900">{s.value}</span>
            </div>
          ))}
        </div>

        {/* Search + Add */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
            <h2 style={{ fontSize: 17 }} className="font-semibold text-gray-900">{t("allFarmers")}</h2>
            <div className="flex items-center" style={{ gap: 12 }}>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t("searchFarmers")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20"
                  style={{ paddingLeft: 40, paddingRight: 16, paddingTop: 9, paddingBottom: 9, width: 260 }}
                />
              </div>
              <button onClick={() => router.push("/party/addfarmer")} className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors" style={{ padding: "9px 18px", fontSize: 14 }}>
                <Plus className="w-4 h-4" /> {t("addFarmer")}
              </button>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr className="border-b border-gray-200">
                  {[t("name"), t("village"), t("phone"), t("stock"), t("rooms"), t("pendingRent"), t("status"), ""].map((h) => (
                    <th key={h} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredFarmers.map((farmer) => (
                  <tr key={farmer.id} onClick={() => router.push(`/party/farmer/${farmer.id}`)} className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer">
                    <td style={{ padding: "14px 12px" }}>
                      <span style={{ fontSize: 14 }} className="font-medium text-gray-900">{farmer.name}</span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-gray-400" />
                        <span style={{ fontSize: 13 }} className="text-gray-600">{farmer.village}</span>
                      </div>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-gray-400" />
                        <span style={{ fontSize: 13 }} className="text-gray-600">{farmer.phone}</span>
                      </div>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <span style={{ fontSize: 14 }} className="font-semibold text-gray-900">{farmer.totalStock}</span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <span style={{ fontSize: 13 }} className="text-gray-600">{farmer.rooms}</span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <span style={{ fontSize: 14 }} className={`font-semibold ${farmer.pendingRent > 0 ? "text-red-600" : "text-green-600"}`}>
                        {farmer.pendingRent > 0 ? `₹${farmer.pendingRent.toLocaleString("en-IN")}` : "Nil"}
                      </span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <span
                        className="rounded-full font-medium"
                        style={{
                          fontSize: 12,
                          padding: "4px 12px",
                          backgroundColor: farmer.status === "active" ? "#E8F5E9" : "#FFF3E0",
                          color: farmer.status === "active" ? "#2D5A27" : "#E65100",
                        }}
                      >
                        {farmer.status}
                      </span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Vendors Tab
  if (activeTab === "vendors") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Back & Stats Row */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => setActiveTab(null)}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
            style={{ fontSize: 14 }}
          >
            <ChevronRight className="w-4 h-4 rotate-180" />
            Back to Party
          </button>
        </div>

        {/* Stats Row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          {[
            { label: t("totalVendors"), value: totalVendors },
            { label: t("activeVendors"), value: vendorsData.filter(v => v.status === "active").length },
            { label: t("pendingPayment"), value: `₹${pendingPaymentFromVendors.toLocaleString("en-IN")}` },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 22px" }}>
              <p style={{ fontSize: 11, marginBottom: 8 }} className="font-semibold text-gray-400 uppercase tracking-wider">{s.label}</p>
              <span style={{ fontSize: 28 }} className="font-bold text-gray-900">{s.value}</span>
            </div>
          ))}
        </div>

        {/* Search + Add */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
            <h2 style={{ fontSize: 17 }} className="font-semibold text-gray-900">{t("allVendors")}</h2>
            <div className="flex items-center" style={{ gap: 12 }}>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t("searchVendors")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  style={{ paddingLeft: 40, paddingRight: 16, paddingTop: 9, paddingBottom: 9, width: 260 }}
                />
              </div>
              <button onClick={() => router.push("/party/addvendor")} className="flex items-center gap-2 bg-[#2563EB] text-white rounded-lg font-medium hover:bg-[#1d4ed8] transition-colors" style={{ padding: "9px 18px", fontSize: 14 }}>
                <Plus className="w-4 h-4" /> {t("addVendor")}
              </button>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr className="border-b border-gray-200">
                  {[t("name"), t("address"), t("phone"), t("totalPurchases"), t("pendingPayment"), t("lastTransaction"), t("status"), ""].map((h) => (
                    <th key={h} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 12px", fontSize: 11 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredVendors.map((vendor) => (
                  <tr
                    key={vendor.id}
                    onClick={() => router.push(`/party/vendor/${vendor.id}`)}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer"
                  >
                    <td style={{ padding: "14px 12px" }}>
                      <span style={{ fontSize: 14 }} className="font-medium text-gray-900">{vendor.name}</span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-gray-400" />
                        <span style={{ fontSize: 13 }} className="text-gray-600">{vendor.address}</span>
                      </div>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-gray-400" />
                        <span style={{ fontSize: 13 }} className="text-gray-600">{vendor.phone}</span>
                      </div>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <span style={{ fontSize: 14 }} className="font-semibold text-gray-900">{vendor.totalPurchases}</span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <span style={{ fontSize: 14 }} className={`font-semibold ${vendor.pendingPayment > 0 ? "text-amber-600" : "text-green-600"}`}>
                        {vendor.pendingPayment > 0 ? `₹${vendor.pendingPayment.toLocaleString("en-IN")}` : "Nil"}
                      </span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <span style={{ fontSize: 13 }} className="text-gray-600">{vendor.lastTransaction}</span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <span
                        className="rounded-full font-medium"
                        style={{
                          fontSize: 12,
                          padding: "4px 12px",
                          backgroundColor: vendor.status === "active" ? "#DBEAFE" : "#FFF3E0",
                          color: vendor.status === "active" ? "#2563EB" : "#E65100",
                        }}
                      >
                        {vendor.status}
                      </span>
                    </td>
                    <td style={{ padding: "14px 12px" }}>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
