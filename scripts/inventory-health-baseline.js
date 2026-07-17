/**
 * Inventory Health Report - Baseline Establishment
 *
 * Generates a comprehensive health report for all cold storage facilities.
 * Use this to establish baseline metrics before deploying reconciliation.
 *
 * Usage:
 *   node scripts/inventory-health-baseline.js --cold-storage-id <id> --output <file>
 *
 * Output: JSON file with mismatches, ledger issues, and recommendations
 */

import prisma from "../src/lib/prisma.js";
import { generateInventoryHealthReport } from "../src/lib/inventoryReconciliation.js";
import fs from "fs";
import path from "path";

/**
 * Generate baseline report for all cold storages or specific one
 */
async function generateBaseline(coldStorageId) {
  if (coldStorageId) {
    // Single cold storage
    return await generateSingleBaseline(coldStorageId);
  }

  // All cold storages
  const storages = await prisma.coldStorage.findMany({
    select: { id: true, name: true },
  });

  console.log(`\n📊 Generating baseline for ${storages.length} cold storages...\n`);

  const allReports = [];
  for (const storage of storages) {
    try {
      const report = await generateSingleBaseline(storage.id);
      allReports.push({
        ...report,
        storageName: storage.name,
      });
    } catch (err) {
      console.error(
        `❌ Failed to generate report for ${storage.id}:`,
        err instanceof Error ? err.message : err
      );
      allReports.push({
        storageId: storage.id,
        storageName: storage.name,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    timestamp: new Date(),
    totalStorages: storages.length,
    reports: allReports,
  };
}

/**
 * Generate report for a single cold storage
 */
async function generateSingleBaseline(coldStorageId) {
  console.log(`📋 Analyzing cold storage: ${coldStorageId}`);

  const report = await generateInventoryHealthReport(coldStorageId);

  // Calculate statistics
  const totalMismatches = report.roomsWithMismatches;
  const totalRooms = report.roomCount;
  const healthPercent = ((totalRooms - totalMismatches) / totalRooms) * 100;

  // Analyze patterns
  const averageSurplus =
    report.mismatchSummary.surplus > 0
      ? Math.round(
          report.totalPacketsStored /
            (report.mismatchSummary.surplus || 1)
        )
      : 0;
  const averageShortage =
    report.mismatchSummary.shortage > 0
      ? Math.round(
          report.totalPacketsStored /
            (report.mismatchSummary.shortage || 1)
        )
      : 0;

  // Build recommendations
  const recommendations = buildRecommendations(report, healthPercent);

  return {
    coldStorageId,
    timestamp: report.timestamp,
    health: {
      isHealthy: report.isHealthy,
      healthPercent: healthPercent.toFixed(2),
      roomsChecked: totalRooms,
      roomsWithMismatches: totalMismatches,
    },
    inventory: {
      totalPacketsStored: report.totalPacketsStored,
      ledgerPacketSum: report.ledgerPacketSum,
      variance: report.totalPacketsStored - report.ledgerPacketSum,
    },
    mismatches: {
      surplus: report.mismatchSummary.surplus,
      shortage: report.mismatchSummary.shortage,
      totalVariance: report.mismatchSummary.totalVariance,
    },
    ledgerIssues: {
      unlinkedTransactions: report.ledgerIssues.unlinkedTransactions,
      details: report.ledgerIssues.details.slice(0, 5), // Show first 5
    },
    recommendations,
  };
}

/**
 * Generate actionable recommendations based on report
 */
function buildRecommendations(report, healthPercent) {
  const recommendations = [];

  if (!report.isHealthy) {
    recommendations.push({
      priority: "HIGH",
      action: "Run reconciliation",
      reason: "Inventory counters are out of sync",
      command: `POST /api/maintenance/reconcile-inventory?coldStorageId=${report.coldStorageId}`,
    });
  }

  if (report.mismatchSummary.surplus > 0) {
    recommendations.push({
      priority: "MEDIUM",
      action: "Audit rooms with surplus",
      reason: `${report.mismatchSummary.surplus} rooms have more packets in store than ledger records`,
      affectedRoomCount: report.mismatchSummary.surplus,
    });
  }

  if (report.mismatchSummary.shortage > 0) {
    recommendations.push({
      priority: "MEDIUM",
      action: "Investigate shortages",
      reason: `${report.mismatchSummary.shortage} rooms have fewer packets in store than ledger records`,
      affectedRoomCount: report.mismatchSummary.shortage,
      possibleCauses: [
        "Failed transaction mid-update",
        "Manual inventory adjustment not recorded",
        "System crash during dispatch",
      ],
    });
  }

  if (report.ledgerIssues.unlinkedTransactions > 0) {
    recommendations.push({
      priority: "MEDIUM",
      action: "Verify ledger entries",
      reason: `${report.ledgerIssues.unlinkedTransactions} recent transactions are missing ledger records`,
      affectedTransactionCount: report.ledgerIssues.unlinkedTransactions,
    });
  }

  if (healthPercent < 95) {
    recommendations.push({
      priority: "HIGH",
      action: "Schedule maintenance window",
      reason: `Only ${healthPercent.toFixed(1)}% of rooms are in sync`,
      suggestedFrequency: "daily or every 8 hours",
    });
  }

  if (healthPercent === 100 && report.ledgerIssues.unlinkedTransactions === 0) {
    recommendations.push({
      priority: "LOW",
      action: "Continue monitoring",
      reason: "Inventory is healthy. Maintain current reconciliation schedule.",
    });
  }

  return recommendations;
}

/**
 * Export report to JSON file
 */
function saveReport(data, outputFile) {
  const directory = path.dirname(outputFile);

  // Ensure directory exists
  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, { recursive: true });
  }

  fs.writeFileSync(outputFile, JSON.stringify(data, null, 2));
  console.log(`\n✅ Report saved to: ${outputFile}`);
}

/**
 * Print report to console
 */
function printReport(data) {
  console.log(`\n${"=".repeat(70)}`);
  console.log(`Inventory Health Baseline Report`);
  console.log(`${"=".repeat(70)}`);

  if (Array.isArray(data.reports)) {
    // Multiple reports
    console.log(`\n📊 Summary: ${data.reports.length} cold storages`);
    console.log(`Generated: ${new Date(data.timestamp).toISOString()}`);

    let healthyCount = 0;
    let totalMismatches = 0;
    let totalRooms = 0;

    for (const report of data.reports) {
      if (report.error) {
        console.log(
          `  ❌ ${report.storageName || report.storageId}: ${report.error}`
        );
        continue;
      }

      const icon = report.health.isHealthy ? "✅" : "⚠️";
      console.log(
        `  ${icon} ${report.storageName || report.coldStorageId}: ` +
        `${report.health.healthPercent}% healthy (${report.health.roomsWithMismatches}/${report.health.roomsChecked} rooms out of sync)`
      );

      if (report.health.isHealthy) healthyCount++;
      totalMismatches += report.health.roomsWithMismatches;
      totalRooms += report.health.roomsChecked;
    }

    console.log(
      `\n📈 Aggregate: ${healthyCount}/${data.reports.length} cold storages healthy`
    );
    console.log(`   Total rooms: ${totalRooms}, Out of sync: ${totalMismatches}`);
  } else {
    // Single report
    const report = data;
    console.log(`\n📊 Cold Storage: ${report.coldStorageId}`);
    console.log(`   Health: ${report.health.healthPercent}%`);
    console.log(
      `   Rooms: ${report.health.roomsWithMismatches}/${report.health.roomsChecked} out of sync`
    );

    console.log(`\n📦 Inventory Status:`);
    console.log(`   Stored packets: ${report.inventory.totalPacketsStored}`);
    console.log(`   Ledger packets: ${report.inventory.ledgerPacketSum}`);
    console.log(`   Variance: ${report.inventory.variance}`);

    if (report.mismatches.surplus > 0) {
      console.log(
        `   Surplus (${report.mismatches.surplus} rooms): +${report.mismatches.totalVariance} packets`
      );
    }
    if (report.mismatches.shortage > 0) {
      console.log(
        `   Shortage (${report.mismatches.shortage} rooms): ${report.mismatches.totalVariance} packets`
      );
    }

    if (report.recommendations.length > 0) {
      console.log(`\n🎯 Recommendations:`);
      for (const rec of report.recommendations) {
        const priorityIcon = {
          HIGH: "🔴",
          MEDIUM: "🟡",
          LOW: "🟢",
        }[rec.priority];

        console.log(`   ${priorityIcon} [${rec.priority}] ${rec.action}`);
        console.log(`      ${rec.reason}`);
        if (rec.command) {
          console.log(`      Command: ${rec.command}`);
        }
      }
    }
  }

  console.log(`\n${"=".repeat(70)}\n`);
}

/**
 * Parse command-line arguments
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    coldStorageId: null,
    outputFile: `inventory-baseline-${Date.now()}.json`,
  };

  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const value = args[i + 1];

    if (flag === "--cold-storage-id" && value) {
      options.coldStorageId = value;
    } else if (flag === "--output" && value) {
      options.outputFile = value;
    } else if (flag === "--help") {
      console.log(`
Usage: node scripts/inventory-health-baseline.js [options]

Options:
  --cold-storage-id <id>   Only report for specific cold storage (optional)
  --output <file>          Output JSON file path (default: inventory-baseline-<timestamp>.json)
  --help                   Show this help message

Examples:
  node scripts/inventory-health-baseline.js
  node scripts/inventory-health-baseline.js --cold-storage-id storage-001
  node scripts/inventory-health-baseline.js --output ./reports/baseline.json
      `);
      process.exit(0);
    }
  }

  return options;
}

/**
 * Main entry point
 */
async function main() {
  const options = parseArgs();

  try {
    console.log("📡 Connecting to database...");
    const connection = await prisma.$queryRaw`SELECT 1 as connected`;
    console.log("✅ Connected\n");

    const report = await generateBaseline(options.coldStorageId);

    // Print to console
    printReport(report);

    // Save to file
    saveReport(report, options.outputFile);

    // Exit code based on health
    const isHealthy = Array.isArray(report.reports)
      ? report.reports.every((r) => r.health?.isHealthy !== false)
      : report.health?.isHealthy;

    await prisma.$disconnect();
    process.exit(isHealthy ? 0 : 1);
  } catch (err) {
    console.error(
      "\n❌ Baseline generation failed:",
      err instanceof Error ? err.message : err
    );
    await prisma.$disconnect();
    process.exit(1);
  }
}

main();
