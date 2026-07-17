import { NextResponse } from "next/server";
import { getPrismaQueryMetrics, resetPrismaQueryMetrics } from "@/lib/prismaMetrics";

function authorize(request) {
  const healthToken = process.env.HEALTH_CHECK_TOKEN;
  if (!healthToken) return true;

  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token") || request.headers.get("x-health-token");
  return token === healthToken;
}

export async function GET(request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  }

  if (!authorize(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(getPrismaQueryMetrics());
}

export async function POST(request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  }

  if (!authorize(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  resetPrismaQueryMetrics();
  return NextResponse.json({ ok: true, resetAt: new Date().toISOString() });
}
