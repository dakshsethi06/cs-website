/*
  Smoke/load benchmark for protected endpoints.

  Required env:
  - BASE_URL (default: http://localhost:3000)
  - AUTH_COOKIE, OR BENCH_USER_IDENTIFIER + BENCH_USER_PASSWORD

  Optional env:
  - FARMER_ID, LOT_ID
  - HEALTH_CHECK_TOKEN
  - BENCH_REQUESTS (default: 60)
  - BENCH_CONCURRENCY (default: 8)
*/

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const BENCH_REQUESTS = Number(process.env.BENCH_REQUESTS || 60);
const BENCH_CONCURRENCY = Number(process.env.BENCH_CONCURRENCY || 8);

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

function summarizeDurations(name, durations, statusCounts) {
  return {
    endpoint: name,
    requests: durations.length,
    statusCounts,
    latencyMs: {
      p50: percentile(durations, 50),
      p95: percentile(durations, 95),
      p99: percentile(durations, 99),
      max: durations.length ? Math.max(...durations) : 0,
    },
  };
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

  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`);
  if (!csrfRes.ok) {
    throw new Error(`Failed to get CSRF token (${csrfRes.status})`);
  }

  const csrfJson = await csrfRes.json();
  const csrfToken = csrfJson?.csrfToken;
  if (!csrfToken) {
    throw new Error("CSRF token missing in /api/auth/csrf response");
  }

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

  return cookieHeader;
}

async function getJson(path, cookie) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      cookie,
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

async function inferIds(cookie) {
  let farmerId = process.env.FARMER_ID || "";
  let lotId = process.env.LOT_ID || "";

  if (!lotId) {
    const amad = await getJson("/api/amad?page=1&limit=1", cookie);
    if (amad.status === 200 && Array.isArray(amad.json) && amad.json.length > 0) {
      lotId = amad.json[0]?.id || "";
      farmerId = farmerId || amad.json[0]?.farmerId || amad.json[0]?.farmer?.id || "";
    }
  }

  if (!farmerId) {
    const farmers = await getJson("/api/farmers?page=1&limit=1", cookie);
    if (farmers.status === 200 && Array.isArray(farmers.json) && farmers.json.length > 0) {
      farmerId = farmers.json[0]?.id || "";
    }
  }

  return { farmerId, lotId };
}

async function benchmarkEndpoint(path, cookie) {
  const durations = [];
  const statusCounts = {};
  let index = 0;

  async function worker() {
    while (true) {
      const current = index;
      index += 1;
      if (current >= BENCH_REQUESTS) break;

      const started = Date.now();
      const res = await fetch(`${BASE_URL}${path}`, {
        headers: { cookie },
      });
      const elapsed = Date.now() - started;
      durations.push(elapsed);
      statusCounts[res.status] = (statusCounts[res.status] || 0) + 1;
      await res.arrayBuffer();
    }
  }

  const workers = [];
  const count = Math.max(1, BENCH_CONCURRENCY);
  for (let i = 0; i < count; i += 1) {
    workers.push(worker());
  }
  await Promise.all(workers);

  return summarizeDurations(path, durations, statusCounts);
}

async function resetPrismaMetrics(token) {
  const url = token
    ? `${BASE_URL}/api/health/prisma-metrics?token=${encodeURIComponent(token)}`
    : `${BASE_URL}/api/health/prisma-metrics`;

  const res = await fetch(url, { method: "POST" });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Failed to reset Prisma metrics: ${res.status} ${txt}`);
  }
}

async function fetchPrismaMetrics(token) {
  const url = token
    ? `${BASE_URL}/api/health/prisma-metrics?token=${encodeURIComponent(token)}`
    : `${BASE_URL}/api/health/prisma-metrics`;

  const res = await fetch(url);
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Failed to fetch Prisma metrics: ${res.status} ${txt}`);
  }
  return res.json();
}

async function run() {
  const cookie = await loginAndGetCookie();
  const { farmerId, lotId } = await inferIds(cookie);

  if (!farmerId || !lotId) {
    throw new Error(
      `Could not infer IDs. farmerId=${farmerId || "<missing>"}, lotId=${lotId || "<missing>"}. Set FARMER_ID and LOT_ID.`
    );
  }

  const healthToken = process.env.HEALTH_CHECK_TOKEN || "";

  const smokeTargets = [
    "/api/amad?page=1&limit=20",
    `/api/farmers/${farmerId}`,
    `/api/vouchers/lot-summary/${lotId}`,
  ];

  const smokeResults = [];
  for (const target of smokeTargets) {
    const started = Date.now();
    const { status } = await getJson(target, cookie);
    smokeResults.push({ target, status, latencyMs: Date.now() - started });
  }

  await resetPrismaMetrics(healthToken);

  const loadResults = [];
  for (const target of smokeTargets) {
    // eslint-disable-next-line no-console
    console.log(`Running load test for ${target} ...`);
    const result = await benchmarkEndpoint(target, cookie);
    loadResults.push(result);
  }

  const prismaMetrics = await fetchPrismaMetrics(healthToken);

  const output = {
    baseUrl: BASE_URL,
    config: {
      requestsPerEndpoint: BENCH_REQUESTS,
      concurrency: BENCH_CONCURRENCY,
    },
    ids: { farmerId, lotId },
    smokeResults,
    loadResults,
    prismaQueryMetrics: {
      totalQueries: prismaMetrics.totalQueries,
      slowQueriesOver500ms: prismaMetrics.slowQueriesOver500ms,
      latencyMs: prismaMetrics.latencyMs,
      topModelActions: (prismaMetrics.byModelAction || []).slice(0, 10),
    },
  };

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(output, null, 2));
}

run().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Benchmark failed:", error.message);
  process.exit(1);
});
