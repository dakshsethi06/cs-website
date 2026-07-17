"use client";

import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import AuthGuard from "@/components/AuthGuard";
import ErrorBoundary from "@/components/ErrorBoundary";
import { ShellProvider, useShell } from "@/components/layout/ShellContext";

function DashboardShell({ children }) {
    const { isMobile, sidebarWidth } = useShell();

    return (
        <div className="min-h-screen bg-[#fffaf0]">
            <Sidebar />
            <div
                className="min-h-screen flex flex-col transition-[margin] duration-200"
                style={{ marginLeft: isMobile ? 0 : sidebarWidth }}
            >
                <Header />
                <main className="flex-1 overflow-x-hidden overflow-y-auto">
                    <ErrorBoundary>
                    <div className="page-shell" style={{ padding: isMobile ? "16px 16px 28px" : "24px 24px 32px" }}>
                        {children}
                    </div>
                    </ErrorBoundary>
                </main>
            </div>
        </div>
    );
}

export default function DashboardLayout({ children }) {
    return (
        <AuthGuard>
            <ShellProvider>
                <DashboardShell>{children}</DashboardShell>
            </ShellProvider>
        </AuthGuard>
    );
}
