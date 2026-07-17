"use client";

import { AlertCircle, Clock, AlertTriangle, IndianRupee } from "lucide-react";
import useFetch from "../../hooks/useFetch";
import dashboardService from "../../services/dashboardService";
import { useTranslations } from "next-intl";

const typeConfig = {
  overdue: {
    icon: AlertCircle,
    bgColor: "#FEE2E2",
    iconColor: "#DC2626",
    borderColor: "#FECACA",
  },
  pending: {
    icon: Clock,
    bgColor: "#FEF3C7",
    iconColor: "#D97706",
    borderColor: "#FDE68A",
  },
  reminder: {
    icon: AlertTriangle,
    bgColor: "#DBEAFE",
    iconColor: "#2563EB",
    borderColor: "#BFDBFE",
  },
};

export default function PaymentAlerts() {
  const { data, loading } = useFetch(() => dashboardService.getPaymentAlerts());
  const t = useTranslations("PaymentAlerts");

  if (loading || !data) {
    return (
      <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100 animate-pulse">
        <div className="h-4 bg-gray-200 rounded w-1/2 mb-4" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 bg-gray-100 rounded" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden h-full"
      style={{ padding: "22px 24px" }}
    >
      {/* Header */}
      <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
        <h3 style={{ fontSize: 15 }} className="font-semibold text-gray-900">
          {t("title")}
        </h3>
        <div className="flex items-center gap-1 text-red-600">
          <IndianRupee className="w-4 h-4" />
          <span style={{ fontSize: 15 }} className="font-bold">
            {data.totalOverdue}
          </span>
        </div>
      </div>

      {/* Summary Stats */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        style={{ marginBottom: 16 }}
      >
        <div
          className="rounded-lg p-3"
          style={{ backgroundColor: "#FEF2F2" }}
        >
          <div style={{ fontSize: 11 }} className="text-red-600 font-medium mb-1">
            {t("overdue")}
          </div>
          <div className="flex items-baseline gap-1">
            <span style={{ fontSize: 18 }} className="font-bold text-red-700">
              {data.stats.overdueCount}
            </span>
            <span style={{ fontSize: 11 }} className="text-red-600">
              {t("farmers")}
            </span>
          </div>
        </div>
        <div
          className="rounded-lg p-3"
          style={{ backgroundColor: "#FFFBEB" }}
        >
          <div style={{ fontSize: 11 }} className="text-amber-600 font-medium mb-1">
            {t("pending")}
          </div>
          <div className="flex items-baseline gap-1">
            <span style={{ fontSize: 18 }} className="font-bold text-amber-700">
              {data.stats.pendingCount}
            </span>
            <span style={{ fontSize: 11 }} className="text-amber-600">
              {t("farmers")}
            </span>
          </div>
        </div>
      </div>

      {/* Alert Items */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {data.alerts.map((alert) => {
          const config = typeConfig[alert.type] || typeConfig.pending;
          const Icon = config.icon;

          return (
            <div
              key={alert.id}
              className="flex items-start gap-3 rounded-lg p-3"
              style={{
                backgroundColor: config.bgColor,
                border: `1px solid ${config.borderColor}`,
              }}
            >
              <div
                className="flex-shrink-0 rounded-full p-1.5"
                style={{ backgroundColor: "rgba(255,255,255,0.7)" }}
              >
                <Icon className="w-4 h-4" style={{ color: config.iconColor }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span
                    style={{ fontSize: 13 }}
                    className="font-medium text-gray-900"
                  >
                    {alert.farmerName}
                  </span>
                  <span
                    style={{ fontSize: 12 }}
                    className="font-semibold text-gray-700"
                  >
                    ₹{alert.amount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div
                  style={{ fontSize: 12 }}
                  className="text-gray-600 mt-0.5"
                >
                  {alert.message}
                </div>
                <div
                  style={{ fontSize: 11 }}
                  className="text-gray-500 mt-1"
                >
                  {alert.daysInfo}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
