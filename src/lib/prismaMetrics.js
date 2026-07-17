const globalForPrismaMetrics = globalThis;

if (!globalForPrismaMetrics.__prismaQueryMetrics) {
  globalForPrismaMetrics.__prismaQueryMetrics = {
    enabled: process.env.NODE_ENV !== "production",
    startedAt: new Date().toISOString(),
    totalQueries: 0,
    slowQueriesOver500ms: 0,
    durationsMs: [],
    byModelAction: {},
  };
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

function trimDurations(max = 10000) {
  const metrics = globalForPrismaMetrics.__prismaQueryMetrics;
  if (metrics.durationsMs.length > max) {
    metrics.durationsMs = metrics.durationsMs.slice(-max);
  }
}

export function recordPrismaQueryMetric(event) {
  const metrics = globalForPrismaMetrics.__prismaQueryMetrics;
  if (!metrics.enabled) return;

  const duration = Number(event.duration || 0);
  metrics.totalQueries += 1;
  metrics.durationsMs.push(duration);
  if (duration > 500) metrics.slowQueriesOver500ms += 1;

  const key = `${event.model || "unknown"}.${event.action || "query"}`;
  const group = metrics.byModelAction[key] || {
    count: 0,
    durationsMs: [],
  };
  group.count += 1;
  group.durationsMs.push(duration);
  if (group.durationsMs.length > 5000) {
    group.durationsMs = group.durationsMs.slice(-5000);
  }
  metrics.byModelAction[key] = group;

  trimDurations();
}

export function getPrismaQueryMetrics() {
  const metrics = globalForPrismaMetrics.__prismaQueryMetrics;
  const p50 = percentile(metrics.durationsMs, 50);
  const p95 = percentile(metrics.durationsMs, 95);
  const p99 = percentile(metrics.durationsMs, 99);

  const byModelAction = Object.entries(metrics.byModelAction)
    .map(([name, value]) => ({
      name,
      count: value.count,
      p95Ms: percentile(value.durationsMs, 95),
      p99Ms: percentile(value.durationsMs, 99),
      maxMs: value.durationsMs.length ? Math.max(...value.durationsMs) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 30);

  return {
    enabled: metrics.enabled,
    startedAt: metrics.startedAt,
    totalQueries: metrics.totalQueries,
    slowQueriesOver500ms: metrics.slowQueriesOver500ms,
    latencyMs: {
      p50,
      p95,
      p99,
      max: metrics.durationsMs.length ? Math.max(...metrics.durationsMs) : 0,
    },
    byModelAction,
  };
}

export function resetPrismaQueryMetrics() {
  const metrics = globalForPrismaMetrics.__prismaQueryMetrics;
  metrics.startedAt = new Date().toISOString();
  metrics.totalQueries = 0;
  metrics.slowQueriesOver500ms = 0;
  metrics.durationsMs = [];
  metrics.byModelAction = {};
}
