import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(request) {
  // In production, only allow health checks with a valid token or from internal sources
  const healthToken = process.env.HEALTH_CHECK_TOKEN;
  if (healthToken) {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token") || request.headers.get("x-health-token");
    if (token !== healthToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    await prisma.$queryRaw`SELECT 1`;

    return NextResponse.json({
      ok: true,
      service: "annsetu-api",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check failed:", error.message);
    return NextResponse.json(
      {
        ok: false,
        service: "annsetu-api",
        database: "disconnected",
      },
      { status: 500 }
    );
  }
}
