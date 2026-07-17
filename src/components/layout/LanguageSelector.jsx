"use client";

import { Globe } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useLocale } from "next-intl";

export default function LanguageSelector() {
  const locale = useLocale();
  const [isLangOpen, setIsLangOpen] = useState(false);
  const langMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target)) {
        setIsLangOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={langMenuRef}>
      <button
        type="button"
        onClick={() => setIsLangOpen((current) => !current)}
        className="flex items-center gap-1.5 p-2 rounded-lg transition-colors cursor-pointer hover:bg-black/5 text-gray-700 bg-white/80 backdrop-blur-sm border border-gray-200 shadow-sm"
        style={{ padding: "8px 12px" }}
        aria-label="Language Selector"
      >
        <Globe className="w-4 h-4 text-gray-500" />
        <span className="text-xs font-semibold uppercase text-gray-700">{locale}</span>
      </button>

      {isLangOpen && (
        <div
          className="absolute right-0 top-full mt-2 rounded-lg border bg-white shadow-xl overflow-hidden"
          style={{ minWidth: 120, borderColor: "#E5E7EB", padding: 4, zIndex: 100 }}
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
  );
}
