#!/usr/bin/env node

/**
 * Inventory Reconciliation Script
 *
 * Performs periodic inventory reconciliation to detect and fix mismatches between
 * Room/Rack currentPackets counters and the authoritative inventoryLedger.
 *
 * Usage:
 *   node scripts/reconcile-inventory.js --coldStorageId <id> [--dryRun] [--output <file>]
 *   node scripts/reconcile-inventory.js --all [--dryRun]
 *
 * Examples:
 *   # Dry-run reconciliation for one cold storage
 *   node scripts/reconcile-inventory.js --coldStorageId storage-001 --dryRun
 *
 *   # Perform actual reconciliation with report
 *   node scripts/reconcile-inventory.js --coldStorageId storage-001 --output reconcile-report.json
 *
 *   # Reconcile all cold storages (use with --dryRun for testing)
 *   node scripts/reconcile-inventory.js --all --dryRun
 */

import fs from "fs";
import path from "path";

// Parse command-line arguments
const args = process.argv.slice(2);
const options = {};

for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith("--")) {
    const key = args[i].substring(2);
    const nextArg = args[i + 1];
    if (nextArg && !nextArg.startsWith("--")) {
      options[key] = nextArg;
      i++;
    } else {
      options[key] = true;
    }
  }
}

const dryRun = options.dryRun === true || options.dryRun === "true";
const coldStorageId = options.coldStorageId;
const allStorages = options.all === true || options.all === "true";
const outputFile = options.output;

// Validate arguments
if (!coldStorageId && !allStorages) {
  console.error("Error: Provide --coldStorageId <id> or --all");
  process.exit(1);
}

if (coldStorageId && allStorages) {
  console.error("Error: Cannot use both --coldStorageId and --all");
  process.exit(1);
}

// Import Prisma after validating arguments
const prisma = require("../src/lib/prisma.js").default;
const {
  generateInventoryHealthReport,
  detectInventoryMismatches,
  reconcileInventoryCounters,
} = require("../src/lib/inventoryReconciliation.js");

/**
 * Run reconciliation for a single cold storage
 */
async function reconcileSingleStorage(csId) {
  console.log(`\n📊 [${new Date().toISOString()}] Starting inventory reconciliation for ${csId}...`);

  try {
    // Generate health report (includes mismatches)
    const report = await generateInventoryHealthReport(csId);

    console.log(`   Rooms checked: ${report.roomCount}`);
    console.log(`   Mismatches detected: ${report.roomsWithMismatches}`);
    console.log(`   - Surplus: ${report.mismatchSummary.surplus}`);
    console.log(`   - Shortage: ${report.mismatchSummary.shortage}`);
    console.log(`   - Total variance: ${report.mismatchSummary.totalVariance} packets`);
    console.log(`   Ledger issues: ${report.ledgerIssues.unlinkedTransactions}`);
    console.log(`   Health: ${report.isHealthy ? "✅ HEALTHY" : "⚠️  ISSUES DETECTED"}`);

    if (dryRun) {
      console.log(`   [DRY RUN] No changes applied.`);
      return { coldStorageId: csId, dryRun: true, report };
    }

    if (report.roomsWithMismatches === 0 && report.ledgerIssues.unlinkedTransactions === 0) {
      console.log(`   ✅ No reconciliation needed.`);
      return { coldStorageId: csId, dryRun: false, report, reconciliationResult: null };
    }

    // Perform actual reconciliation
    console.log(`   🔄 Reconciling...`);
    const result = await reconcileInventoryCounters(csId);

    console.log(`   ✅ Reconciliation complete:`);
    console.log(`      - Rooms reconciled: ${result.reconciled.length}`);
    console.log(`      - Total packet variance fixed: ${result.reconciled.reduce((sum, m) => sum + Math.abs(m.difference), 0)}`);
    if (result.errors.length > 0) {
      console.log(`      - Errors: ${result.errors.length}`);
      result.errors.forEach((err) => console.log(`        - ${err}`));
    }

    return { coldStorageId: csId, dryRun: false, report, reconciliationResult: result };
  } catch (error) {
    console.error(
      `   ❌ Error during reconciliation:`,
      error instanceof Error ? error.message : error
    );
    return {
      coldStorageId: csId,
      dryRun,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Run reconciliation for all cold storages
 */
async function reconcileAllStorages() {
  console.log(`\n🌐 [${new Date().toISOString()}] Starting inventory reconciliation for ALL storages (dryRun=${dryRun})...`);

  try {
    // Fetch all cold storages
    const storages = await prisma.coldStorage.findMany({
      select: { id: true, name: true },
    });

    if (storages.length === 0) {
      console.log("   ℹ️  No cold storages found.");
      return [];
    }

    console.log(`   Found ${storages.length} cold storage(s).`);

    const results = [];

    // Reconcile each storage with throttling to avoid overload
    for (let i = 0; i < storages.length; i++) {
      const storage = storages[i];
      console.log(`   \n   [${i + 1}/${storages.length}] Processing: ${storage.name} (${storage.id})`);

      const result = await reconcileSingleStorage(storage.id);
      results.push(result);

      // Add slight delay between storages to avoid resource contention
      if (i < storages.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }

    return results;
  } catch (error) {
    console.error(
      `❌ Error fetching storages:`,
      error instanceof Error ? error.message : error
    );
    process.exit(1);
  }
}

/**
 * Main execution
 */
(async () => {
  try {
    let results;

    if (allStorages) {
      results = await reconcileAllStorages();
    } else {
      results = [await reconcileSingleStorage(coldStorageId)];
    }

    // Summary
    console.log(`\n${"=".repeat(60)}`);
    console.log(`📋 Reconciliation Summary`);
    console.log(`${"=".repeat(60)}`);
    console.log(`Timestamp: ${new Date().toISOString()}`);
    console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}`);
    console.log(`Storages processed: ${results.length}`);

    const errorResults = results.filter((r) => r.error);
    if (errorResults.length > 0) {
      console.log(`⚠️  Errors: ${errorResults.length}`);
      errorResults.forEach((r) => console.log(`   - ${r.coldStorageId}: ${r.error}`));
    }

    // Write output file if requested
    if (outputFile) {
      const outputPath = path.resolve(outputFile);
      fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), "utf-8");
      console.log(`\n✅ Report saved to: ${outputPath}`);
    }

    console.log(`${"=".repeat(60)}\n`);

    // Exit with success
    process.exit(0);
  } catch (error) {
    console.error("Fatal error:", error instanceof Error ? error.message : error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
})();
