#!/usr/bin/env node
/**
 * API Route Validator
 *
 * This script validates that all API routes are properly configured and responding
 * after the core fixes have been applied.
 *
 * Usage:
 *   node scripts/validate-api-routes.js
 *
 * Environment Variables Required:
 *   - BASE_URL (default: http://localhost:3000)
 *   - AUTH_COOKIE or (BENCH_USER_IDENTIFIER + BENCH_USER_PASSWORD)
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  gray: "\x1b[90m",
};

function log(color, ...args) {
  console.log(color, ...args, colors.reset);
}

function parseSetCookieToHeader(setCookieValues) {
  return (setCookieValues || [])
    .map((c) => c.split(";")[0])
    .filter(Boolean)
    .join("; ");
}

async function loginAndGetCookie() {
  if (process.env.AUTH_COOKIE) return process.env.AUTH_COOKIE;

  const identifier = process.env.BENCH_USER_IDENTIFIER;
  const password = process.env.BENCH_USER_PASSWORD;

  if (!identifier || !password) {
    throw new Error(
      "Missing auth. Set AUTH_COOKIE or BENCH_USER_IDENTIFIER + BENCH_USER_PASSWORD"
    );
  }

  log(colors.blue, "\n🔐 Logging in...");

  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`);
  if (!csrfRes.ok) {
    throw new Error(`Failed to get CSRF token (${csrfRes.status})`);
  }

  const csrfJson = await csrfRes.json();
  const csrfToken = csrfJson?.csrfToken;

  const csrfCookies = csrfRes.headers.getSetCookie
    ? csrfRes.headers.getSetCookie()
    : [];

  const body = new URLSearchParams({
    csrfToken,
    identifier,
    password,
    callbackUrl: `${BASE_URL}/`,
    json: "true",
  });

  const loginRes = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie: parseSetCookieToHeader(csrfCookies),
    },
    body: body.toString(),
    redirect: "manual",
  });

  const loginCookies = loginRes.headers.getSetCookie
    ? loginRes.headers.getSetCookie()
    : [];

  const cookieHeader = parseSetCookieToHeader([...csrfCookies, ...loginCookies]);
  if (!cookieHeader) {
    throw new Error("Login did not return auth cookies. Check credentials.");
  }

  log(colors.green, "✅ Login successful");
  return cookieHeader;
}

async function testEndpoint(name, path, cookie, options = {}) {
  const method = options.method || "GET";
  const expectedStatus = options.expectedStatus || 200;
  const minFields = options.minFields || [];

  try {
    const startTime = Date.now();
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: cookie ? { cookie } : {},
    });
    const duration = Date.now() - startTime;

    let data = null;
    const contentType = res.headers.get("content-type");
    if (contentType?.includes("application/json")) {
      const text = await res.text();
      try {
        data = text ? JSON.parse(text) : null;
      } catch (e) {
        data = { _raw: text };
      }
    } else {
      await res.arrayBuffer(); // consume response
    }

    const status = res.status;
    const isSuccess = status === expectedStatus;

    if (isSuccess) {
      // Validate expected fields if specified
      let fieldsValid = true;
      if (minFields.length > 0 && data) {
        if (Array.isArray(data)) {
          fieldsValid = data.length > 0 || minFields.length === 0;
        } else {
          fieldsValid = minFields.every(field => field in data);
        }
      }

      if (fieldsValid) {
        log(colors.green, `✅ ${name.padEnd(40)} ${duration}ms`);
        return { success: true, duration, status };
      } else {
        log(colors.yellow, `⚠️  ${name.padEnd(40)} ${duration}ms (missing fields: ${minFields.join(", ")})`);
        return { success: false, duration, status, error: "Missing expected fields" };
      }
    } else {
      const errorMsg = data?.error || data?.message || "No error message";
      log(colors.red, `❌ ${name.padEnd(40)} ${status} - ${errorMsg}`);
      return { success: false, duration, status, error: errorMsg };
    }
  } catch (error) {
    log(colors.red, `❌ ${name.padEnd(40)} ERROR - ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function inferIds(cookie) {
  let farmerId = process.env.FARMER_ID || "";
  let lotId = process.env.LOT_ID || "";

  if (!lotId) {
    const res = await fetch(`${BASE_URL}/api/amad?page=1&limit=1`, {
      headers: { cookie },
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        lotId = data[0]?.id || "";
        farmerId = farmerId || data[0]?.farmerId || data[0]?.farmer?.id || "";
      }
    }
  }

  if (!farmerId) {
    const res = await fetch(`${BASE_URL}/api/farmers?page=1&limit=1`, {
      headers: { cookie },
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        farmerId = data[0]?.id || "";
      }
    }
  }

  return { farmerId, lotId };
}

async function run() {
  log(colors.blue, "\n╔══════════════════════════════════════════════════════╗");
  log(colors.blue, "║          Annsetu API Route Validator v1.0            ║");
  log(colors.blue, "╚══════════════════════════════════════════════════════╝\n");

  log(colors.gray, `Testing against: ${BASE_URL}\n`);

  // Test public endpoints first
  log(colors.blue, "📝 Testing Public Endpoints...");
  const publicResults = [];

  publicResults.push(
    await testEndpoint(
      "Health Check",
      "/api/health",
      null,
      { minFields: ["ok", "service", "database"] }
    )
  );

  // Login and get authentication
  const cookie = await loginAndGetCookie();

  // Get necessary IDs for testing
  const { farmerId, lotId } = await inferIds(cookie);
  log(colors.gray, `\nUsing: farmerId=${farmerId?.slice(0, 8)}..., lotId=${lotId?.slice(0, 8)}...\n`);

  // Test protected endpoints
  log(colors.blue, "📝 Testing Protected Endpoints...");
  const protectedResults = [];

  // Amad (Storage Entry) endpoints
  log(colors.gray, "\n  Amad (Storage) Routes:");
  protectedResults.push(
    await testEndpoint("GET /api/amad (list)", "/api/amad?page=1&limit=5", cookie)
  );

  // Billing endpoints
  log(colors.gray, "\n  Billing Routes:");
  protectedResults.push(
    await testEndpoint(
      "GET /api/billing",
      "/api/billing?page=1&limit=5",
      cookie,
      { minFields: ["summary", "invoices", "payments"] }
    )
  );

  // Farmer endpoints
  if (farmerId) {
    log(colors.gray, "\n  Farmer Routes:");
    protectedResults.push(
      await testEndpoint(
        "GET /api/farmers/[id]",
        `/api/farmers/${farmerId}`,
        cookie,
        { minFields: ["farmer", "inventory"] }
      )
    );
  }

  // Inventory endpoints
  log(colors.gray, "\n  Inventory Routes:");
  protectedResults.push(
    await testEndpoint("GET /api/inventory", "/api/inventory?page=1&limit=5", cookie)
  );

  // Nikasi (Dispatch) endpoints
  log(colors.gray, "\n  Nikasi (Dispatch) Routes:");
  protectedResults.push(
    await testEndpoint("GET /api/nikasi", "/api/nikasi?page=1&limit=5", cookie)
  );

  // Sauda (Sale) endpoints
  log(colors.gray, "\n  Sauda (Sale) Routes:");
  protectedResults.push(
    await testEndpoint("GET /api/sauda", "/api/sauda?page=1&limit=5", cookie)
  );

  // Reports endpoints
  log(colors.gray, "\n  Reports Routes:");
  protectedResults.push(
    await testEndpoint(
      "GET /api/reports",
      "/api/reports",
      cookie,
      { minFields: ["monthlyRevenue", "occupancyTrend"] }
    )
  );

  // Voucher endpoints
  if (lotId) {
    log(colors.gray, "\n  Voucher Routes:");
    protectedResults.push(
      await testEndpoint(
        "GET /api/vouchers/lot-summary/[lotId]",
        `/api/vouchers/lot-summary/${lotId}`,
        cookie,
        { minFields: ["lot", "farmerSettlement", "storageEarnings"] }
      )
    );
  }

  // Development-only endpoints
  if (process.env.NODE_ENV !== "production") {
    log(colors.gray, "\n  Development Monitoring Routes:");
    protectedResults.push(
      await testEndpoint(
        "GET /api/health/prisma-metrics",
        "/api/health/prisma-metrics",
        null,
        { minFields: ["totalQueries", "latencyMs"] }
      )
    );
  }

  // Calculate statistics
  const allResults = [...publicResults, ...protectedResults];
  const successful = allResults.filter(r => r.success).length;
  const failed = allResults.filter(r => !r.success).length;
  const totalTime = allResults.reduce((sum, r) => sum + (r.duration || 0), 0);
  const avgTime = totalTime / allResults.length;

  // Print summary
  log(colors.blue, "\n╔══════════════════════════════════════════════════════╗");
  log(colors.blue, "║                    Test Summary                       ║");
  log(colors.blue, "╚══════════════════════════════════════════════════════╝\n");

  log(colors.gray, `Total Tests:     ${allResults.length}`);
  log(successful > 0 ? colors.green : colors.gray, `Passed:          ${successful}`);
  log(failed > 0 ? colors.red : colors.gray, `Failed:          ${failed}`);
  log(colors.gray, `Average Time:    ${Math.round(avgTime)}ms`);
  log(colors.gray, `Total Time:      ${Math.round(totalTime)}ms\n`);

  if (failed === 0) {
    log(colors.green, "🎉 All API routes are working correctly!\n");
    process.exit(0);
  } else {
    log(colors.red, `⚠️  ${failed} route(s) failed validation\n`);
    log(colors.yellow, "💡 Check the errors above and verify:");
    log(colors.yellow, "   1. Database is running and accessible");
    log(colors.yellow, "   2. Prisma schema is up to date (run: npx prisma generate)");
    log(colors.yellow, "   3. Environment variables are set correctly");
    log(colors.yellow, "   4. Database has test data\n");
    process.exit(1);
  }
}

run().catch((error) => {
  log(colors.red, "\n❌ Validation failed:", error.message);
  process.exit(1);
});
