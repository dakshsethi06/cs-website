/**
 * Monitoring Dashboard Endpoint
 * 
 * Provides real-time visibility into:
 * - P2002 error frequency and patterns
 * - Inventory reconciliation health
 * - System operation statistics
 * 
 * Usage:
 * GET /api/admin/monitoring/status
 * GET /api/admin/monitoring/p2002-report
 * GET /api/admin/monitoring/inventory-baseline?coldStorageId=<id>
 */

import { NextResponse } from "next/server";
import { withAuth } from "@/lib/apiAuth";
import { getAlertStatus, P2002_METRICS } from "@/lib/p2002Monitor";
import { generateInventoryHealthReport } from "@/lib/inventoryReconciliation";
import prisma from "@/lib/prisma";

/**
 * GET /api/admin/monitoring/status
 * 
 * Returns current system health status
 */
export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN"]);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const endpoint = searchParams.get("endpoint");

    if (endpoint === "p2002-report") {
      // P2002 error report
      const report = P2002_METRICS.getReport();
      return NextResponse.json({
        timestamp: new Date(),
        totalErrors: report.totalErrors,
        alertLevel: report.alertLevel,
        byContext: report.byContext,
        byTable: report.byTable,
        recentErrors: report.recentErrors.slice(-20),
      });
    }

    if (endpoint === "inventory-baseline") {
      // Inventory health for specific cold storage
      const targetColdStorageId = searchParams.get("coldStorageId") || coldStorageId;
      const report = await generateInventoryHealthReport(targetColdStorageId);

      return NextResponse.json({
        coldStorageId: targetColdStorageId,
        timestamp: report.timestamp,
        health: {
          isHealthy: report.isHealthy,
          roomsWithMismatches: report.roomsWithMismatches,
          roomCount: report.roomCount,
        },
        mismatchSummary: report.mismatchSummary,
        ledgerIssues: report.ledgerIssues,
      });
    }

    // Default: overall health status
    const p2002Status = getAlertStatus();
    const uptime = process.uptime();

    return NextResponse.json({
      timestamp: new Date(),
      uptime: `${(uptime / 3600).toFixed(1)} hours`,
      p2002: p2002Status,
      nodeEnv: process.env.NODE_ENV,
      monitoring: {
        enabled: process.env.MONITORING_ENABLED === "true",
        endpoint: process.env.MONITORING_ENDPOINT ? "configured" : "not configured",
      },
    });
  } catch (error) {
    console.error("[Monitoring] Error:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Failed to retrieve monitoring data" },
      { status: 500 }
    );
  }
}

/**
 * Detailed metrics export (for integration with monitoring systems)
 */
export async function POST(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN"]);
  if (denied) return denied;

  try {
    const body = await request.json();
    const { action, coldStorageIds } = body;

    if (action === "get-all-health-reports") {
      // Generate health reports for all or specific cold storages
      const targetIds =
        coldStorageIds && Array.isArray(coldStorageIds)
          ? coldStorageIds
          : [coldStorageId];

      const reports = [];
      for (const id of targetIds) {
        try {
          const report = await generateInventoryHealthReport(id);
          reports.push({
            coldStorageId: id,
            isHealthy: report.isHealthy,
            mismatchCount: report.roomsWithMismatches,
            roomCount: report.roomCount,
            variance: report.totalPacketsStored - report.ledgerPacketSum,
          });
        } catch (err) {
          reports.push({
            coldStorageId: id,
            error: err instanceof Error ? err.message : "Unknown error",
          });
        }
      }

      return NextResponse.json({
        timestamp: new Date(),
        reports,
      });
    }

    return NextResponse.json(
      { error: "Unknown action" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[Monitoring POST] Error:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Failed to process request" },
      { status: 500 }
    );
  }
}
