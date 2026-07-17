"use client";

import { useEffect } from "react";
import { SessionProvider } from "next-auth/react";
import { AuthProvider } from "@/context/AuthContext";

export function AuthProviderWrapper({ children }) {
    useEffect(() => {
        const handleWheel = (e) => {
            if (document.activeElement?.type === "number") {
                document.activeElement.blur();
            }
        };
        document.addEventListener("wheel", handleWheel, { passive: false });
        return () => document.removeEventListener("wheel", handleWheel);
    }, []);

    return (
        <SessionProvider>
            <AuthProvider>{children}</AuthProvider>
        </SessionProvider>
    );
}
