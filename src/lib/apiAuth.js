import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-config";
import { NextResponse } from "next/server";

/**
 * Protect an API route handler with session + optional role check + tenant enforcement.
 *
 * Usage inside a route.js:
 *   const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
 *   if (denied) return denied;
 *   // session.user is available
 *   // coldStorageId is the tenant ID (null only for COMPANY_ADMIN)
 *
 * Multi-tenancy rules:
 * - COMPANY_ADMIN: no coldStorageId required (they manage all tenants)
 * - All other roles: must have coldStorageId or get 403
 *
 * @param {Request} request - The incoming request
 * @param {string[]} allowedRoles - Array of allowed roles (empty = all authenticated users)
 * @param {object} options - Additional options
 * @param {boolean} options.requireTenant - If true, even COMPANY_ADMIN must have tenant (default: false)
 * @returns {Promise<{session: object|null, coldStorageId: string|null, denied: NextResponse|null}>}
 */
export async function withAuth(request, allowedRoles = [], options = {}) {
  const { requireTenant = false } = options;
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return {
      session: null,
      coldStorageId: null,
      denied: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  // Role check
  if (allowedRoles.length > 0 && !allowedRoles.includes(session.user.role)) {
    return {
      session,
      coldStorageId: null,
      denied: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  const isCompanyAdmin = session.user.role === "COMPANY_ADMIN";
  const coldStorageId = session.user.coldStorageId || null;

  // Multi-tenancy enforcement:
  // Non-COMPANY_ADMIN users MUST have a coldStorageId
  // COMPANY_ADMIN users don't need one (unless requireTenant is true)
  if (!isCompanyAdmin && !coldStorageId) {
    console.error(`User ${session.user.id} (${session.user.role}) has no coldStorageId`);
    return {
      session,
      coldStorageId: null,
      denied: NextResponse.json(
        { error: "Account not linked to any cold storage" },
        { status: 403 }
      ),
    };
  }

  if (requireTenant && !coldStorageId) {
    return {
      session,
      coldStorageId: null,
      denied: NextResponse.json(
        { error: "Tenant context required for this operation" },
        { status: 403 }
      ),
    };
  }

  return { session, coldStorageId, denied: null };
}
