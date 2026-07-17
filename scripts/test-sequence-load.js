/**
 * Load Test: Sequence Generation Under Concurrent Load
 *
 * Tests that sequence generation is atomic and race-condition safe
 * by generating IDs concurrently and verifying no duplicates.
 *
 * Usage:
 *   node scripts/test-sequence-load.js --count 1000 --concurrency 50
 *
 * Requirements:
 *   - Environment variables: DATABASE_URL (or SUPABASE_URL + SUPABASE_KEY)
 *   - Supabase/PostgreSQL accessible
 */

import prisma from "../src/lib/prisma.js";
import {
  generateSaudaNumber,
  generateNikasiNumber,
  generateVoucherNumber,
  generateInvoiceNumber,
  generateBardanaNumber,
} from "../src/lib/identifiers.js";

// Test configuration
const DEFAULT_CONCURRENCY = 50;
const DEFAULT_COUNT = 1000;
const TEST_COLD_STORAGE_ID = process.env.TEST_COLD_STORAGE_ID || "test-load-001";

/**
 * Sleep for a given number of milliseconds
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run a single test: generate N IDs concurrently, verify no duplicates
 */
async function testConcurrentGeneration(
  generatorFn,
  idType,
  count,
  concurrency
) {
  console.log(
    `\n📊 Testing ${idType}: ${count} IDs with ${concurrency} concurrent tasks`
  );

  const startTime = Date.now();
  const ids = [];
  const errors = [];
  let tasksInFlight = 0;
  let tasksCompleted = 0;

  // Batch execution: launch `concurrency` tasks at a time
  for (let i = 0; i < count; i += concurrency) {
    const batchSize = Math.min(concurrency, count - i);
    const batch = [];

    for (let j = 0; j < batchSize; j++) {
      const promise = (async () => {
        try {
          tasksInFlight++;
          const id = await generatorFn(TEST_COLD_STORAGE_ID);
          ids.push(id);
          tasksCompleted++;
          tasksInFlight--;
          return { success: true, id };
        } catch (err) {
          tasksInFlight--;
          errors.push({
            index: i + j,
            error: err instanceof Error ? err.message : String(err),
          });
          return { success: false, error: err };
        }
      })();

      batch.push(promise);
    }

    // Wait for batch to complete before launching next batch
    await Promise.allSettled(batch);

    // Progress indicator every 200 completed tasks
    if (tasksCompleted % 200 === 0) {
      const elapsed = (Date.now() - startTime) / 1000;
      const rate = (tasksCompleted / elapsed).toFixed(1);
      console.log(`  ✓ ${tasksCompleted}/${count} (${rate} IDs/sec)`);
    }
  }

  const elapsed = (Date.now() - startTime) / 1000;
  const rate = (count / elapsed).toFixed(1);

  // Analysis
  const uniqueIds = new Set(ids);
  const duplicates = count - uniqueIds.size;
  const duplicateIds = ids.filter(
    (id, idx) => ids.indexOf(id) !== idx && ids.lastIndexOf(id) === idx
  );

  // Results
  const results = {
    idType,
    generatedCount: count,
    uniqueCount: uniqueIds.size,
    duplicates,
    errors: errors.length,
    elapsedSeconds: elapsed.toFixed(2),
    rate: `${rate} IDs/sec`,
    passed: duplicates === 0 && errors.length === 0,
  };

  // Print results
  if (results.passed) {
    console.log(`  ✅ PASS: All ${count} IDs unique, no errors`);
  } else {
    console.log(`  ❌ FAIL:`);
    if (duplicates > 0) {
      console.log(`     - ${duplicates} duplicate IDs detected`);
      if (duplicateIds.length > 0 && duplicateIds.length <= 5) {
        console.log(`     - Examples: ${duplicateIds.slice(0, 5).join(", ")}`);
      }
    }
    if (errors.length > 0) {
      console.log(`     - ${errors.length} generation errors`);
      if (errors.length <= 3) {
        errors.forEach((e) => {
          console.log(`       [${e.index}] ${e.error}`);
        });
      }
    }
  }

  console.log(`  Time: ${results.elapsedSeconds}s, Rate: ${results.rate}`);

  return results;
}

/**
 * Main test suite
 */
async function runAllTests(count, concurrency) {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`Sequence Generation Load Test`);
  console.log(`${"=".repeat(60)}`);
  console.log(`Date: ${new Date().toISOString()}`);
  console.log(`Cold Storage ID: ${TEST_COLD_STORAGE_ID}`);
  console.log(`Total IDs per type: ${count}`);
  console.log(`Concurrency: ${concurrency} tasks`);

  const testCases = [
    { fn: generateSaudaNumber, name: "Sauda Number" },
    { fn: generateNikasiNumber, name: "Nikasi Number" },
    { fn: generateVoucherNumber, name: "Voucher Number" },
    { fn: generateInvoiceNumber, name: "Invoice Number" },
    { fn: generateBardanaNumber, name: "Bardana Number" },
  ];

  const allResults = [];

  for (const testCase of testCases) {
    try {
      const result = await testConcurrentGeneration(
        testCase.fn,
        testCase.name,
        count,
        concurrency
      );
      allResults.push(result);
    } catch (err) {
      console.error(
        `\n❌ Test ${testCase.name} crashed:`,
        err instanceof Error ? err.message : err
      );
      allResults.push({
        idType: testCase.name,
        passed: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Small delay between tests
    await sleep(500);
  }

  // Summary
  console.log(`\n${"=".repeat(60)}`);
  console.log(`Summary`);
  console.log(`${"=".repeat(60)}`);

  const passed = allResults.filter((r) => r.passed).length;
  const failed = allResults.filter((r) => !r.passed).length;

  for (const result of allResults) {
    const status = result.passed ? "✅" : "❌";
    console.log(
      `${status} ${result.idType}: ${result.duplicates ? result.duplicates + " duplicates" : "OK"}`
    );
  }

  console.log(`\nTotal: ${passed} passed, ${failed} failed`);
  console.log(`${failed === 0 ? "✅ All tests passed!" : "❌ Some tests failed"}`);
  console.log(`${"=".repeat(60)}\n`);

  return failed === 0;
}

/**
 * Parse command-line arguments
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    count: DEFAULT_COUNT,
    concurrency: DEFAULT_CONCURRENCY,
  };

  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const value = args[i + 1];

    if (flag === "--count" && value) {
      options.count = Math.max(1, parseInt(value, 10));
    } else if (flag === "--concurrency" && value) {
      options.concurrency = Math.max(1, parseInt(value, 10));
    }
  }

  return options;
}

/**
 * Entry point
 */
async function main() {
  const options = parseArgs();

  try {
    // Test connectivity first
    console.log("📡 Testing database connectivity...");
    const testConnection = await prisma.$queryRaw`SELECT 1 as connected`;
    console.log("✅ Database connected\n");

    const success = await runAllTests(options.count, options.concurrency);

    // Cleanup
    await prisma.$disconnect();

    process.exit(success ? 0 : 1);
  } catch (err) {
    console.error(
      "\n❌ Test suite failed:",
      err instanceof Error ? err.message : err
    );
    await prisma.$disconnect();
    process.exit(1);
  }
}

main();
