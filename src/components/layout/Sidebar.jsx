"use client";

import { Link, usePathname } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Users,
  Warehouse,
  PackagePlus,
  Truck,
  CreditCard,
  BarChart3,
  Settings,
  Leaf,
  Package,
  ShieldCheck,
  IndianRupee,
  Receipt,
  X,
} from "lucide-react";
import { coldStorageSidebarMenuItems, companySidebarMenuItems } from "../../data/navigation";
import { useAuth } from "@/context/AuthContext";
import { useShell } from "@/components/layout/ShellContext";

const iconMap = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  warehouse: Warehouse,
  "package-plus": PackagePlus,
  truck: Truck,
  "credit-card": CreditCard,
  "bar-chart-3": BarChart3,
  settings: Settings,
  leaf: Leaf,
  package: Package,
  "shield-check": ShieldCheck,
  "indian-rupee": IndianRupee,
  receipt: Receipt,
};

export default function Sidebar() {
  const pathname = usePathname();
  const t = useTranslations("Sidebar");
  const { user } = useAuth();
  const { isMobile, isSidebarCollapsed, isSidebarOpen, closeSidebar, toggleSidebarCollapsed, sidebarWidth } = useShell();
  const normalizedRole = user?.role?.toLowerCase().replace(/_/g, "-");
  const isCompanyConsole = pathname.startsWith("/company-admin") || normalizedRole === "company-admin";
  const menuItems = isCompanyConsole ? companySidebarMenuItems : coldStorageSidebarMenuItems;
  const visibleItems = menuItems.filter((item) => {
    if (!item.roles || item.roles.length === 0) {
      return true;
    }
    return item.roles.includes(normalizedRole);
  });

  return (
    <>
      {isMobile && isSidebarOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={closeSidebar}
          className="fixed inset-0 z-40 bg-black/35"
        />
      ) : null}

      <aside
        className="fixed left-0 top-0 h-screen bg-[#054D1D] flex flex-col z-50 transition-transform duration-200"
        style={{
          width: isMobile ? 280 : sidebarWidth,
          transform: isMobile ? (isSidebarOpen ? "translateX(0)" : "translateX(-100%)") : "translateX(0)",
          boxShadow: isMobile ? "0 30px 60px rgba(15, 23, 42, 0.25)" : "none",
        }}
      >
      {/* Logo */}
      <div
        style={{
          padding: isSidebarCollapsed && !isMobile ? "20px 12px" : "28px 24px",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
        }}
        className={`flex ${isSidebarCollapsed && !isMobile ? "flex-col items-center" : "items-center justify-between"} gap-3`}
      >
        <div
          className="flex items-center gap-3"
          style={{
            minWidth: 0,
            justifyContent: isSidebarCollapsed && !isMobile ? "center" : "flex-start",
            width: isSidebarCollapsed && !isMobile ? "100%" : "auto",
          }}
        >
          <div
            className="rounded-full flex items-center justify-center p-2"
            style={{ width: 44, height: 44, backgroundColor: "rgba(255,255,255,0.0)" }}
          >
            <img src="/ann-setu-logo.svg" alt="Logo" className="w-full h-full object-contain" />
          </div>
          {(!isSidebarCollapsed || isMobile) ? (
            <span className="text-white font-bold text-lg tracking-tight">
              Annsetu
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {!isMobile ? (
            <button
              type="button"
              aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={toggleSidebarCollapsed}
              className="app-focus-ring rounded-xl flex items-center justify-center"
              style={{ width: 34, height: 34, backgroundColor: "rgba(255,255,255,0.1)", color: "#FFFFFF" }}
            >
              {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          ) : (
            <button
              type="button"
              aria-label="Close sidebar"
              onClick={closeSidebar}
              className="app-focus-ring rounded-xl flex items-center justify-center"
              style={{ width: 34, height: 34, backgroundColor: "rgba(255,255,255,0.1)", color: "#FFFFFF" }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav
        className="flex-1 overflow-y-auto"
        style={{ padding: "32px 20px" }}
      >
        <ul style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {visibleItems.map((item) => {
            const Icon = iconMap[item.icon] || LayoutDashboard;
            const isActive =
              pathname === item.path ||
              (item.path !== "/" && pathname.startsWith(item.path)) ||
              (item.id === "voucher" && pathname.startsWith("/billing"));
            const isDashboardActive =
              item.path === "/" && pathname === "/";
            const active = isActive || isDashboardActive;

            return (
              <li key={item.id}>
                <Link
                  href={item.path}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    justifyContent: isSidebarCollapsed && !isMobile ? "center" : "flex-start",
                    padding: isSidebarCollapsed && !isMobile ? "10px 12px" : "10px 16px",
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 500,
                    textDecoration: "none",
                    transition: "all 0.2s",
                    backgroundColor: active ? "rgba(255,255,255,0.15)" : "transparent",
                    color: active ? "#fff" : "rgba(255,255,255,0.7)",
                  }}
                  aria-label={isSidebarCollapsed && !isMobile ? t(item.id) : undefined}
                  title={isSidebarCollapsed && !isMobile ? t(item.id) : undefined}
                  onMouseEnter={(e) => {
                    if (!active) {
                      e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)";
                      e.currentTarget.style.color = "#fff";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!active) {
                      e.currentTarget.style.backgroundColor = "transparent";
                      e.currentTarget.style.color = "rgba(255,255,255,0.7)";
                    }
                  }}
                >
                  <Icon style={{ width: 18, height: 18, flexShrink: 0 }} />
                  {(!isSidebarCollapsed || isMobile) ? <span>{t(item.id)}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      </aside>
    </>
  );
}
