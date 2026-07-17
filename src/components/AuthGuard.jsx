"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

const roleRouteRules = [
    {
        matches: (pathname) => pathname === "/settings" || pathname.startsWith("/settings/"),
        roles: ["ADMIN", "MANAGER"],
    },
    {
        matches: (pathname) => pathname === "/voucher" || pathname.startsWith("/voucher/") || pathname.startsWith("/billing"),
        roles: ["ADMIN", "MANAGER", "ACCOUNTANT"],
    },
    {
        matches: (pathname) => pathname === "/reports" || pathname.startsWith("/reports/"),
        roles: ["ADMIN", "MANAGER", "ACCOUNTANT"],
    },
];

/**
 * Wrap any page/layout that requires authentication.
 * While checking, shows a simple loading spinner.
 * If the user has no valid token, redirects to /login.
 */
export default function AuthGuard({ children }) {
    const { user, loading } = useAuth();
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        if (!loading && !user) {
            router.replace("/login");
            return;
        }

        if (!loading && user) {
            const isCompanyAdmin = user.role === "COMPANY_ADMIN";
            const isCompanyRoute = pathname.startsWith("/company-admin");

            if (isCompanyAdmin && !isCompanyRoute) {
                router.replace("/company-admin");
                return;
            }

            if (!isCompanyAdmin && isCompanyRoute) {
                router.replace("/");
                return;
            }

            const matchedRule = roleRouteRules.find((rule) => rule.matches(pathname));

            if (matchedRule && !matchedRule.roles.includes(user.role)) {
                router.replace("/");
            }
        }
    }, [loading, pathname, router, user]);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#F0F2F5]">
                <div className="flex flex-col items-center gap-3">
                    <div className="w-10 h-10 border-4 border-[#33cc33] border-t-transparent rounded-full animate-spin" />
                    <p className="text-sm text-gray-500 font-medium">Loading…</p>
                </div>
            </div>
        );
    }

    if (!user) return null; // will redirect above

    return children;
}
