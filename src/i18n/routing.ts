import { defineRouting } from "next-intl/routing";
import { createNavigation } from "next-intl/navigation";

export const routing = defineRouting({
  // A list of all locales that are supported
  locales: ["en", "hi", "hinglish"],

  // Used when no locale matches
  defaultLocale: "hinglish",

  // Never show the locale in the URL.
  // The active locale is stored in the NEXT_LOCALE cookie instead.
  localePrefix: "never",
});


// Lightweight wrappers around Next.js' navigation APIs
// that will automatically consider the routing which is defined above
export const { Link, redirect, usePathname, useRouter } = createNavigation(routing);
