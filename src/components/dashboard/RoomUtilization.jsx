"use client";

import { MoreHorizontal, TrendingUp, Warehouse } from "lucide-react";
import useFetch from "../../hooks/useFetch";
import dashboardService from "../../services/dashboardService";
import { useTranslations } from "next-intl";

export default function RoomUtilization() {
  const { data, loading } = useFetch(() => dashboardService.getRoomUtilization());
  const t = useTranslations("RoomUtilization");

  if (loading || !data) {
    return (
      <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100 animate-pulse">
        <div className="h-4 bg-gray-200 rounded w-1/2 mb-4" />
        <div className="h-48 bg-gray-100 rounded" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden h-full" style={{ padding: "22px 24px" }}>
      {/* Header */}
      <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#E8F5E9] rounded-lg">
            <Warehouse className="w-4 h-4 text-[#2D5A27]" />
          </div>
          <div>
            <h3 style={{ fontSize: 15 }} className="font-semibold text-gray-900">{t("title")}</h3>
            <p style={{ fontSize: 12 }} className="text-gray-500">{t("overallOccupied", { value: data.overall })}</p>
          </div>
        </div>
        <button className="p-1 rounded hover:bg-gray-100 transition-colors">
          <MoreHorizontal className="w-4 h-4 text-gray-400" />
        </button>
      </div>

      {/* Room Bars */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {data.rooms.map((room, idx) => (
          <div key={idx}>
            <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm"
                  style={{ backgroundColor: room.color }}
                />
                <span style={{ fontSize: 13 }} className="font-medium text-gray-700">{room.name}</span>
              </div>
              <span style={{ fontSize: 13 }} className="font-semibold text-gray-900">
                {room.utilization}%
              </span>
            </div>
            {/* Progress Bar */}
            <div 
              className="w-full rounded-full overflow-hidden"
              style={{ height: 10, backgroundColor: "#F3F4F6" }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ 
                  width: `${room.utilization}%`,
                  backgroundColor: room.color,
                }}
              />
            </div>
            <div className="flex items-center justify-between" style={{ marginTop: 4 }}>
              <span style={{ fontSize: 11 }} className="text-gray-400">0%</span>
              <span style={{ fontSize: 11 }} className="text-gray-400">100%</span>
            </div>
          </div>
        ))}
      </div>

      {/* Change indicator */}
      <div className="flex items-center border-t border-gray-100" style={{ gap: 6, marginTop: 16, paddingTop: 12 }}>
        <TrendingUp className="w-3.5 h-3.5 text-green-600" />
        <span style={{ fontSize: 12 }} className="font-medium text-green-600">
          +{data.change}% {data.changeLabel}
        </span>
      </div>
    </div>
  );
}
