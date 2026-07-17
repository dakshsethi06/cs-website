import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/**
 * Global Next.js Proxy for authentication, route protection, and localization.
 *
 * This file is the IMPLEMENTATION. src/middleware.js re-exports from here
 * because Next.js only picks up files named `middleware.js`.
 */

// next-intl handles locale detection & prefixing for page routes ONLY.
// API routes are excluded via the matcher so they are NEVER locale-prefixed.
const intlMiddleware = createIntlMiddleware(routing);

// Routes that don't require authentication (matched against stripped path)
const publicRoutes = [
  "/login",
  "/register",
  "/forgot-password",
  "/privacy-policy",
  "/terms-and-conditions",
  "/api/auth",
  "/api/health",
  "/api/verification",
  ...(process.env.NODE_ENV !== "production" ? ["/api/maintenance"] : []),
];

// API routes that allow specific methods without auth
const publicApiMethods = {
  "/api/company/cold-storages": ["POST"], // Allow public cold storage registration
};

const locales = ["en", "hi", "hinglish"];

/**
 * Strip locale prefix from a path so we can do route matching.
 * "/hinglish/dashboard" → "/dashboard"
 * "/en" → "/"
 */
function stripLocale(pathname) {
  for (const loc of locales) {
    if (pathname.startsWith(`/${loc}/`)) {
      return pathname.slice(loc.length + 1);
    }
    if (pathname === `/${loc}`) {
      return "/";
    }
  }
  return pathname;
}

/**
 * Extract the active locale from the pathname (falls back to defaultLocale).
 */
function extractLocale(pathname) {
  for (const loc of locales) {
    if (pathname.startsWith(`/${loc}/`) || pathname === `/${loc}`) {
      return loc;
    }
  }
  return routing.defaultLocale;
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const method = request.method;

  // Skip static files and Next.js internals
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  // With localePrefix:"never", the path never contains a locale segment.
  // Use the path directly for route matching.
  const cleanPath = pathname;

  // ──────────────────────────────────────────────────────────────────────────
  // API ROUTES — never locale-prefixed, handled separately
  // ──────────────────────────────────────────────────────────────────────────
  if (cleanPath.startsWith("/api/")) {
    // Public API routes — no token required
    const isPublicApi = publicRoutes.some((r) => cleanPath.startsWith(r));
    const allowedMethods = publicApiMethods[cleanPath];
    if (isPublicApi || (allowedMethods && allowedMethods.includes(method))) {
      return NextResponse.next();
    }

    // Protected API — validate token
    const token = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
    });

    if (!token || token.invalidated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Inject user context headers for downstream route handlers
    const headers = new Headers(request.headers);
    headers.set("x-user-id", token.id || "");
    headers.set("x-user-role", token.role || "");
    headers.set("x-cold-storage-id", token.coldStorageId || "");
    return NextResponse.next({ request: { headers } });
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PAGE ROUTES — locale-aware via next-intl (cookie-based, no URL prefix)
  // ──────────────────────────────────────────────────────────────────────────

  // Public pages — let next-intl validate locale from cookie and proceed
  const isPublicPage = publicRoutes.some(
    (r) => cleanPath.startsWith(r) || cleanPath === r
  );
  if (isPublicPage) {
    return intlMiddleware(request);
  }

  // Protected pages — validate token first
  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    // Redirect to /login — no locale prefix since localePrefix is "never"
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (token.invalidated) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  // Authenticated — run intl middleware then inject user headers into response
  const intlResponse = intlMiddleware(request);
  intlResponse.headers.set("x-user-id", token.id || "");
  intlResponse.headers.set("x-user-role", token.role || "");
  intlResponse.headers.set("x-cold-storage-id", token.coldStorageId || "");

  return intlResponse;
}


// Configure which routes the middleware runs on.
// CRITICAL: Exclude /api/* — API routes must NEVER go through next-intl.
export const config = {
  matcher: [
    /*
     * Match all request paths EXCEPT:
     * - /api/* (auth + data APIs — not locale-prefixed)
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico
     * - public folder files
     */
    "/((?!api|_next/static|_next/image|favicon.ico|public/).*)",
  ],
};
