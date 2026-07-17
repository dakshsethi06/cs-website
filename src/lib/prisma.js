import { PrismaClient } from "@prisma/client";
import { recordPrismaQueryMetric } from "@/lib/prismaMetrics";

const globalForPrisma = globalThis;

function resolveDatabaseUrl() {
  // Prefer pooled URLs for serverless runtimes when available.
  // Fall back to DATABASE_URL / direct URL only if pooled options are missing.
  const candidates = [
    process.env.POSTGRES_PRISMA_URL,
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.SUPABASE_DATABASE_URL,
    process.env.DIRECT_URL,
  ];

  const databaseUrl = candidates.find((value) => String(value || "").trim()) || "";

  if (!databaseUrl) {
    throw new Error(
      "Missing database connection string. Set POSTGRES_PRISMA_URL or DATABASE_URL."
    );
  }

  return databaseUrl;
}

function createPrismaClient() {
  const databaseUrl = resolveDatabaseUrl();

  // Ensure the connection pool is large enough for parallel queries.
  // Supabase pooler URLs often default to connection_limit=1, which causes
  // P2024 timeouts when the dashboard fires 9+ queries in Promise.all.
  const url = new URL(databaseUrl);
  const currentLimit = parseInt(url.searchParams.get("connection_limit") || "0", 10);
  if (currentLimit < 5) {
    url.searchParams.set("connection_limit", "10");
  }
  const poolTimeout = parseInt(url.searchParams.get("pool_timeout") || "0", 10);
  if (poolTimeout < 20) {
    url.searchParams.set("pool_timeout", "20");
  }
  const resolvedUrl = url.toString();

  const client = new PrismaClient({
    log:
      process.env.NODE_ENV === "production"
        ? ["error"]
        : [{ emit: "event", level: "query" }, "warn", "error"],
    datasources: {
      db: {
        url: resolvedUrl,
      },
    },
  });

  if (process.env.NODE_ENV !== "production") {
    client.$on("query", (event) => {
      recordPrismaQueryMetric(event);
    });
  }

  return client;
}

// In development, reuse the client to prevent too many connections during hot-reload
// In production, create a new client for each serverless invocation
export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
