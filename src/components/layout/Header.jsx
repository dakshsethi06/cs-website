"use client";

import { Bell, Users, Search, X, User, Store, Package, ShieldCheck, LogOut, Menu, HelpCircle, AlertTriangle, Info, CheckCircle, Clock, Globe } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { usePathname, useRouter } from "@/i18n/routing";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import entityService from "../../services/entityService";
import { useShell } from "@/components/layout/ShellContext";

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("Header");
  const locale = useLocale();
  const { logout, user } = useAuth();
  const { isMobile, openSidebar } = useShell();
  const [isLangOpen, setIsLangOpen] = useState(false);
  const langMenuRef = useRef(null);
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isNotificationMenuOpen, setIsNotificationMenuOpen] = useState(false);
  const [activeResultIndex, setActiveResultIndex] = useState(-1);
  const [searchData, setSearchData] = useState({ farmers: [], vendors: [], inventory: [] });
  const [results, setResults] = useState({ farmers: [], vendors: [], inventory: [] });
  const [facilityBranding, setFacilityBranding] = useState({ name: "", address: "" });
  const [notifications, setNotifications] = useState([]);
  const searchRef = useRef(null);
  const profileMenuRef = useRef(null);
  const notificationMenuRef = useRef(null);
  const isCompanyConsole = pathname.startsWith("/company-admin");
  const profileInitial = (
    isCompanyConsole
      ? "A"
      : user?.name?.trim()?.charAt(0) || facilityBranding.name?.trim()?.charAt(0) || "M"
  ).toUpperCase();

  useEffect(() => {
    let cancelled = false;

    if (isCompanyConsole) {
      setFacilityBranding({ name: "", address: "" });
      setSearchData({ farmers: [], vendors: [], inventory: [] });
      return () => {
        cancelled = true;
      };
    }

    Promise.all([
      entityService.getSettings(),
      entityService.getFarmers(),
      entityService.getVendors(),
      entityService.getAmadLots(),
    ])
      .then(([settingsPayload, farmersPayload, vendorsPayload, inventoryPayload]) => {
        if (cancelled) {
          return;
        }

        setFacilityBranding({
          name: settingsPayload?.facility?.name || "",
          address: settingsPayload?.facility?.location || [settingsPayload?.facility?.district, settingsPayload?.facility?.state].filter(Boolean).join(", "),
        });

        setSearchData({
          farmers: farmersPayload || [],
          vendors: vendorsPayload || [],
          inventory: inventoryPayload || [],
        });
      })
      .catch(() => {
        if (!cancelled) {
          setFacilityBranding({ name: "", address: "" });
          setSearchData({ farmers: [], vendors: [], inventory: [] });
        }
      });

    // Fetch notifications from backend
    fetch("/api/notifications")
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => {
        if (!cancelled && Array.isArray(data.notifications)) {
          setNotifications(
            data.notifications.map((n) => ({
              ...n,
              createdAt: new Date(n.createdAt),
            }))
          );
        }
      })
      .catch(() => {
        if (!cancelled) setNotifications([]);
      });

    return () => {
      cancelled = true;
    };
  }, [isCompanyConsole]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setIsOpen(false);
      }

      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setIsProfileMenuOpen(false);
      }

      if (notificationMenuRef.current && !notificationMenuRef.current.contains(e.target)) {
        setIsNotificationMenuOpen(false);
      }

      if (langMenuRef.current && !langMenuRef.current.contains(e.target)) {
        setIsLangOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isCompanyConsole) {
      setResults({ farmers: [], vendors: [], inventory: [] });
      setIsOpen(false);
      return;
    }

    if (query.trim().length < 2) {
      setResults({ farmers: [], vendors: [], inventory: [] });
      setIsOpen(false);
      return;
    }

    const q = query.toLowerCase();

    const farmers = searchData.farmers
      .filter((farmer) =>
        [farmer.name, farmer.village]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q))
      )
      .slice(0, 3);

    const vendors = searchData.vendors
      .filter((vendor) =>
        [vendor.name, vendor.address]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q))
      )
      .slice(0, 3);

    const inventory = searchData.inventory
      .filter((item) =>
        [item.commodity, item.farmer, item.variety, item.room, item.weight]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q))
      )
      .slice(0, 3);

    setResults({ farmers, vendors, inventory });
    setIsOpen(farmers.length > 0 || vendors.length > 0 || inventory.length > 0);
  }, [isCompanyConsole, query, searchData]);

  const handleSelect = (type) => {
    setQuery("");
    setIsOpen(false);
    setActiveResultIndex(-1);
    if (type === "farmer" || type === "vendor") {
      router.push("/party");
    } else if (type === "inventory") {
      router.push("/inventory");
    }
  };

  const flattenedResults = [
    ...results.farmers.map((item) => ({ kind: "farmer", item })),
    ...results.vendors.map((item) => ({ kind: "vendor", item })),
    ...results.inventory.map((item) => ({ kind: "inventory", item })),
  ];

  const handleSearchKeyDown = (event) => {
    if (!isOpen || flattenedResults.length === 0) {
      if (event.key === "ArrowDown" && totalResults > 0) {
        setIsOpen(true);
        setActiveResultIndex(0);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveResultIndex((current) => (current + 1) % flattenedResults.length);
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveResultIndex((current) => (current <= 0 ? flattenedResults.length - 1 : current - 1));
    }

    if (event.key === "Enter" && activeResultIndex >= 0) {
      event.preventDefault();
      handleSelect(flattenedResults[activeResultIndex].kind);
    }

    if (event.key === "Escape") {
      setIsOpen(false);
      setActiveResultIndex(-1);
    }
  };

  const totalResults = results.farmers.length + results.vendors.length + results.inventory.length;
  const shellStyle = isCompanyConsole
    ? {
      background: "linear-gradient(135deg, #0F172A 0%, #10243B 48%, #17415D 100%)",
      color: "#F8FAFC",
      muted: "rgba(248,250,252,0.7)",
      accent: "rgba(255,255,255,0.12)",
    }
    : {
      background: "#FFFFFF",
      color: "#111827",
      muted: "rgba(17,24,39,0.6)",
      accent: "rgba(0,0,0,0.08)",
    };
  const facilityName = facilityBranding.name || "Manjula Sheetgrah Pvt. Ltd.";
  const facilityAddress = facilityBranding.address || "Agra";

  return (
    <header className="sticky top-0 z-30 pt-4">
      <div className="page-shell">
        <div className="h-auto min-h-16 rounded-2xl shadow-sm flex items-center justify-between" style={{ background: shellStyle.background, padding: isMobile ? "14px 16px" : "14px 20px" }}>
          <div className="flex items-center gap-3" style={{ minWidth: isMobile ? 0 : 160 }}>
            {isMobile ? (
              <button
                type="button"
                aria-label="Open sidebar"
                onClick={openSidebar}
                className="app-focus-ring rounded-xl flex items-center justify-center"
                style={{ width: 38, height: 38, backgroundColor: shellStyle.accent, color: shellStyle.color }}
              >
                <Menu className="w-5 h-5" />
              </button>
            ) : null}
            {isCompanyConsole ? (
              <div className="inline-flex items-center rounded-full" style={{ gap: 8, padding: "7px 12px", backgroundColor: "rgba(255,255,255,0.12)", color: shellStyle.color, fontSize: 12, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase" }}>
                <ShieldCheck className="w-3.5 h-3.5" />
                Company Console
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-3" style={{ minWidth: 0, flex: isMobile ? "1 1 auto" : "0 1 auto" }}>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: shellStyle.accent }}>
              <span className="font-bold text-sm" style={{ color: shellStyle.color }}>
                {profileInitial}
              </span>
            </div>
            <div>
              <h1 className="font-bold text-sm leading-tight" style={{ color: shellStyle.color }}>
                {isCompanyConsole ? "Ann Setu Network" : facilityName}
              </h1>
              <p className="text-[11px] tracking-wide" style={{ color: shellStyle.muted, display: isMobile ? "none" : "block" }}>
                {isCompanyConsole ? "Company Console • Cold Storage Onboarding" : facilityAddress}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3" style={{ minWidth: 0, flex: "1 1 auto" }}>
            <div className="relative" ref={searchRef} style={{ marginLeft: "auto" }}>
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 z-10" style={{ color: shellStyle.muted }} />
              <input
                type="text"
                placeholder={isCompanyConsole ? t("searchPlaceholderCompany") : t("searchPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => query.length >= 2 && totalResults > 0 && setIsOpen(true)}
                onKeyDown={handleSearchKeyDown}
                aria-expanded={isOpen}
                aria-controls="header-search-results"
                aria-autocomplete="list"
                className={`app-focus-ring border-none rounded-lg text-sm transition-colors ${isCompanyConsole ? "bg-white/10 text-white placeholder:text-white/50" : "bg-black/5 text-black placeholder:text-black/40"}`}
                style={{ paddingLeft: 36, paddingRight: query ? 32 : 12, paddingTop: 8, paddingBottom: 8 }}
              />
              {query && (
                <button
                  onClick={() => {
                    setQuery("");
                    setIsOpen(false);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded"
                  style={{ color: shellStyle.muted }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {isOpen && (
                <div
                  id="header-search-results"
                  role="listbox"
                  className="absolute top-full right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden z-50"
                  style={{ maxHeight: 400, overflowY: "auto", width: isMobile ? "min(88vw, 320px)" : 320 }}
                >
                  {results.farmers.length > 0 && (
                    <div>
                      <div className="px-3 py-2 bg-gray-50 border-b border-gray-100">
                        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Farmers</span>
                      </div>
                      {results.farmers.map((farmer) => (
                        <button
                          key={`farmer-${farmer.id}`}
                          onClick={() => handleSelect("farmer")}
                          className="app-focus-ring w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 transition-colors text-left"
                          role="option"
                          aria-selected={flattenedResults[activeResultIndex]?.item?.id === farmer.id}
                          style={{ backgroundColor: flattenedResults[activeResultIndex]?.item?.id === farmer.id ? "#F8FAFC" : "transparent" }}
                        >
                          <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
                            <User className="w-4 h-4 text-green-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{farmer.name}</p>
                            <p className="text-xs text-gray-500">{farmer.village} • {farmer.totalStock}</p>
                          </div>
                          {farmer.pendingRent > 0 ? (
                            <span className="text-xs font-medium text-red-600">₹{farmer.pendingRent.toLocaleString()}</span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  )}

                  {results.vendors.length > 0 && (
                    <div>
                      <div className="px-3 py-2 bg-gray-50 border-b border-gray-100">
                        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Vendors</span>
                      </div>
                      {results.vendors.map((vendor) => (
                        <button
                          key={`vendor-${vendor.id}`}
                          onClick={() => handleSelect("vendor")}
                          className="app-focus-ring w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 transition-colors text-left"
                          role="option"
                          aria-selected={flattenedResults[activeResultIndex]?.item?.id === vendor.id}
                          style={{ backgroundColor: flattenedResults[activeResultIndex]?.item?.id === vendor.id ? "#F8FAFC" : "transparent" }}
                        >
                          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                            <Store className="w-4 h-4 text-blue-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{vendor.name}</p>
                            <p className="text-xs text-gray-500">{vendor.address}</p>
                          </div>
                          {vendor.pendingPayment > 0 ? (
                            <span className="text-xs font-medium text-amber-600">₹{vendor.pendingPayment.toLocaleString()}</span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  )}

                  {results.inventory.length > 0 && (
                    <div>
                      <div className="px-3 py-2 bg-gray-50 border-b border-gray-100">
                        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Inventory</span>
                      </div>
                      {results.inventory.map((item) => (
                        <button
                          key={`inv-${item.id}`}
                          onClick={() => handleSelect("inventory")}
                          className="app-focus-ring w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 transition-colors text-left"
                          role="option"
                          aria-selected={flattenedResults[activeResultIndex]?.item?.id === item.id}
                          style={{ backgroundColor: flattenedResults[activeResultIndex]?.item?.id === item.id ? "#F8FAFC" : "transparent" }}
                        >
                          <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center">
                            <Package className="w-4 h-4 text-amber-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{item.commodity} - {item.variety}</p>
                            <p className="text-xs text-gray-500">{item.farmer} • {item.room}</p>
                          </div>
                          <span className="text-xs font-medium text-gray-600">{item.weight}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {totalResults > 0 && (
                    <div className="px-3 py-2 bg-gray-50 border-t border-gray-100 text-center">
                      <span className="text-xs text-gray-500">{totalResults} result{totalResults > 1 ? "s" : ""} found</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button className="app-focus-ring relative p-2 rounded-lg transition-colors" style={{ color: shellStyle.muted, display: isMobile ? "none" : "inline-flex" }} aria-label="Users">
              <Users className="w-5 h-5" />
            </button>

            <div className="relative" ref={notificationMenuRef}>
              <button
                type="button"
                onClick={() => setIsNotificationMenuOpen((current) => !current)}
                className="app-focus-ring relative p-2 rounded-lg transition-colors"
                style={{ color: shellStyle.muted }}
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {notifications.filter((n) => !n.isRead).length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {notifications.filter((n) => !n.isRead).length}
                  </span>
                )}
              </button>

              {isNotificationMenuOpen ? (
                <div
                  className="absolute right-0 top-full mt-2 rounded-2xl border bg-white shadow-xl overflow-hidden z-50"
                  style={{ width: isMobile ? "min(92vw, 360px)" : 380, borderColor: "#E5E7EB" }}
                >
                  <div style={{ padding: "14px 16px 10px 16px", borderBottom: "1px solid #F3F4F6" }} className="flex items-center justify-between">
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Notifications</span>
                    {notifications.some((n) => !n.isRead) && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                          fetch("/api/notifications", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ all: true }),
                          }).catch(() => {});
                        }}
                        style={{ fontSize: 12, color: "#6366F1", fontWeight: 600, background: "none", border: "none", cursor: "pointer", padding: 0 }}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div style={{ maxHeight: 360, overflowY: "auto" }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: "32px 16px", textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>
                        No notifications yet
                      </div>
                    ) : (
                      notifications.map((notif) => {
                        const iconMap = {
                          alert: <AlertTriangle className="w-4 h-4" style={{ color: "#F59E0B" }} />,
                          info: <Info className="w-4 h-4" style={{ color: "#3B82F6" }} />,
                          success: <CheckCircle className="w-4 h-4" style={{ color: "#10B981" }} />,
                        };
                        const bgMap = {
                          alert: "#FEF3C7",
                          info: "#DBEAFE",
                          success: "#D1FAE5",
                        };
                        const timeAgo = (date) => {
                          const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
                          if (seconds < 60) return "just now";
                          const minutes = Math.floor(seconds / 60);
                          if (minutes < 60) return `${minutes}m ago`;
                          const hours = Math.floor(minutes / 60);
                          if (hours < 24) return `${hours}h ago`;
                          return `${Math.floor(hours / 24)}d ago`;
                        };

                        return (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={() => {
                              setNotifications((prev) =>
                                prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
                              );
                              if (!notif.isRead) {
                                fetch("/api/notifications", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ ids: [notif.id] }),
                                }).catch(() => {});
                              }
                              setIsNotificationMenuOpen(false);
                              if (notif.actionUrl) {
                                router.push(notif.actionUrl);
                              }
                            }}
                            className="w-full flex items-start gap-3 text-left transition-colors hover:bg-gray-50"
                            style={{
                              padding: "12px 16px",
                              borderBottom: "1px solid #F3F4F6",
                              backgroundColor: notif.isRead ? "transparent" : "#F8FAFF",
                              cursor: "pointer",
                            }}
                          >
                            <div
                              className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center"
                              style={{ backgroundColor: bgMap[notif.icon] || "#F3F4F6", marginTop: 2 }}
                            >
                              {iconMap[notif.icon] || <Bell className="w-4 h-4" style={{ color: "#6B7280" }} />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span style={{ fontSize: 13, fontWeight: notif.isRead ? 500 : 700, color: "#111827" }} className="truncate">
                                  {notif.title}
                                </span>
                                {!notif.isRead && (
                                  <span className="flex-shrink-0 w-2 h-2 rounded-full bg-blue-500" />
                                )}
                              </div>
                              <p style={{ fontSize: 12, color: "#6B7280", marginTop: 2, lineHeight: 1.4 }} className="line-clamp-2">
                                {notif.message}
                              </p>
                              <div className="flex items-center gap-1" style={{ marginTop: 4 }}>
                                <Clock className="w-3 h-3" style={{ color: "#9CA3AF" }} />
                                <span style={{ fontSize: 11, color: "#9CA3AF" }}>{timeAgo(notif.createdAt)}</span>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Language Switcher */}
            <div className="relative" ref={langMenuRef}>
              <button
                type="button"
                onClick={() => setIsLangOpen((current) => !current)}
                className="app-focus-ring flex items-center gap-1.5 p-2 rounded-lg transition-colors cursor-pointer"
                style={{ color: shellStyle.muted }}
                aria-label="Language Selector"
              >
                <Globe className="w-5 h-5" />
                <span className="text-xs font-semibold uppercase">{locale}</span>
              </button>

              {isLangOpen && (
                <div
                  className="absolute right-0 top-full mt-2 rounded-lg border bg-white shadow-xl overflow-hidden"
                  style={{ minWidth: 120, borderColor: "#E5E7EB", padding: 4, zIndex: 50 }}
                >
                  {[
                    { code: "en", label: "English" },
                    { code: "hi", label: "हिन्दी" },
                    { code: "hinglish", label: "Hinglish" },
                  ].map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        setIsLangOpen(false);
                        // With localePrefix:"never", locale is stored in a cookie.
                        // Setting NEXT_LOCALE and reloading applies the new locale server-side.
                        document.cookie = `NEXT_LOCALE=${lang.code}; path=/; max-age=31536000; SameSite=Lax`;
                        window.location.reload();
                      }}
                      className="w-full flex items-center px-3 py-2 rounded-md text-left text-xs font-medium transition-colors hover:bg-gray-50 text-gray-700"
                      style={{
                        backgroundColor: locale === lang.code ? "rgba(5, 77, 29, 0.08)" : "transparent",
                        color: locale === lang.code ? "#054D1D" : "#374151",
                      }}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen((current) => !current)}
                className="app-focus-ring w-9 h-9 rounded-full font-bold text-sm flex items-center justify-center cursor-pointer transition-colors"
                style={{ backgroundColor: shellStyle.accent, color: shellStyle.color }}
              >
                {profileInitial}
              </button>

              {isProfileMenuOpen ? (
                <div
                  className="absolute right-0 top-full mt-2 rounded-2xl border bg-white shadow-xl"
                  style={{ minWidth: 220, borderColor: "#E5E7EB", padding: 10 }}
                >
                  <div style={{ padding: "8px 10px 12px 10px", borderBottom: "1px solid #F3F4F6", marginBottom: 8 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{user?.name || "Current User"}</div>
                    <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>{user?.email || "No email available"}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      router.push("/support");
                    }}
                    className="w-full flex items-center gap-2 rounded-xl text-left transition-colors hover:bg-gray-100"
                    style={{ padding: "10px 12px", color: "#374151", marginBottom: 4 }}
                  >
                    <HelpCircle className="w-4 h-4" />
                    Support
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="w-full flex items-center gap-2 rounded-xl text-left transition-colors"
                    style={{ padding: "10px 12px", color: "#B42318", backgroundColor: "#FFF5F5" }}
                  >
                    <LogOut className="w-4 h-4" />
                    {t("logout")}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
