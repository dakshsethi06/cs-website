"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

const DESKTOP_BREAKPOINT = 1024;

const ShellContext = createContext(null);

export function ShellProvider({ children }) {
  const [isMobile, setIsMobile] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const handleResize = () => {
      const mobile = window.innerWidth < DESKTOP_BREAKPOINT;
      setIsMobile(mobile);
      setIsSidebarOpen(!mobile);
      if (mobile) {
        setIsSidebarCollapsed(false);
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const value = useMemo(
    () => ({
      isMobile,
      isSidebarCollapsed,
      isSidebarOpen,
      openSidebar: () => setIsSidebarOpen(true),
      closeSidebar: () => setIsSidebarOpen(false),
      toggleSidebar: () => setIsSidebarOpen((current) => !current),
      toggleSidebarCollapsed: () => setIsSidebarCollapsed((current) => !current),
      sidebarWidth: isMobile ? 0 : (isSidebarCollapsed ? 92 : 220),
    }),
    [isMobile, isSidebarCollapsed, isSidebarOpen]
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell() {
  const value = useContext(ShellContext);

  if (!value) {
    throw new Error("useShell must be used inside ShellProvider");
  }

  return value;
}