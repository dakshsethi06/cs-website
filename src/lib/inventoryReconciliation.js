/**
 * Inventory Reconciliation Utility
 *
 * The inventory system tracks current packet counts on Room and Rack records.
 * These derived counters can get out of sync due to:
 * - Transaction failures mid-update
 * - Concurrent updates racing
 * - Manual data corrections or rollbacks
 *
 * This module provides utilities to:
 * 1. Detect mismatches between Room/Rack.currentPackets and the inventoryLedger
 * 2. Rebuild currentPackets from authoritative ledger source
 * 3. Log discrepancies for audit
 *
 * Usage:
 * ```javascript
 * // Find all rooms with mismatched packet counts
 * const mismatches = await detectInventoryMismatches(coldStorageId);
 *
 * // Rebuild all room/rack packet counts from ledger
 * const reconciliationResult = await reconcileInventoryCounters(coldStorageId);
 * ```
 *
 * Future enhancement: Automate this as a periodic maintenance job.
 */

import prisma from "@/lib/prisma";

/**
 * @typedef {Object} InventoryMismatch
 * @property {string} roomId
 * @property {string} roomCode
 * @property {number} expected - From ledger sum
 * @property {number} actual - From room.currentPackets
 * @property {number} difference
 * @property {"OK"|"SURPLUS"|"SHORTAGE"} status
 */

/**
 * @typedef {Object} ReconciliationResult
 * @property {string} coldStorageId
 * @property {Date} timestamp
 * @property {number} roomsChecked
 * @property {number} mismatches
 * @property {InventoryMismatch[]} reconciled
 * @property {string[]} errors
 */

/**
 * Calculate expected packet count for a room from the inventory ledger.
 *
 * @param {string} roomId - Room ID
 * @param {any} [prismaClient=prisma]
 * @returns {Promise<number>} Sum of all packetsChange entries for this room
 */
async function getExpectedPacketsFromLedger(roomId, prismaClient = prisma) {
  const result = await prismaClient.inventoryLedger.aggregate({
    where: { roomId },
    _sum: { packetsChange: true },
  });

  return Number(result._sum.packetsChange || 0);
}

/**
 * Reconcile a single room's currentPackets to match ledger sum.
 * If `prismaClient` (transaction client) is provided, the operation runs inside it.
 * Returns the mismatch object if a change was applied, otherwise null.
 * @param {string} roomId
 * @param {any} [prismaClient=prisma]
 * @returns {Promise<InventoryMismatch|null>}
 */
export async function reconcileRoomCounter(roomId, prismaClient = prisma) {
  const expected = await getExpectedPacketsFromLedger(roomId, prismaClient);

  const room = await prismaClient.room.findUnique({ where: { id: roomId }, select: { id: true, code: true, currentPackets: true } });
  if (!room) return null;

  const actual = Number(room.currentPackets || 0);
  if (actual === expected) return null;

  const difference = actual - expected;
  const mismatch = {
    roomId: room.id,
    roomCode: room.code,
    expected,
    actual,
    difference,
    status: difference > 0 ? "SURPLUS" : difference < 0 ? "SHORTAGE" : "OK",
  };

  // Update room currentPackets to ledger value
  await prismaClient.room.update({ where: { id: roomId }, data: { currentPackets: expected } });

  console.log(
    `[ReconcileRoom] Room ${room.code}: currentPackets ${actual} → ${expected} (${difference > 0 ? "+" : ""}${difference})`
  );

  return mismatch;
}

/**
 * Detect mismatches between stored currentPackets and ledger-derived counts.
 *
 * @param {string} coldStorageId - Tenant ID
 * @returns {Promise<InventoryMismatch[]>} Array of mismatches with details
 */
export async function detectInventoryMismatches(coldStorageId) {
  const rooms = await prisma.room.findMany({
    where: { coldStorageId },
    select: {
      id: true,
      code: true,
      currentPackets: true,
    },
  });

  const mismatches = [];

  for (const room of rooms) {
    const expectedFromLedger = await getExpectedPacketsFromLedger(room.id);
    const actual = Number(room.currentPackets || 0);

    if (expectedFromLedger !== actual) {
      const difference = actual - expectedFromLedger;
      mismatches.push({
        roomId: room.id,
        roomCode: room.code,
        expected: expectedFromLedger,
        actual,
        difference,
        status:
          difference > 0
            ? "SURPLUS"
            : difference < 0
              ? "SHORTAGE"
              : "OK",
      });
    }
  }

  return mismatches;
}

/**
 * Reconcile all inventory counters for a cold storage by rebuilding from ledger.
 * IMPORTANT: Run in off-peak hours or disable dispatches/intake during reconciliation.
 *
 * @param {string} coldStorageId - Tenant ID
 * @returns {Promise<ReconciliationResult>} Reconciliation result with details of changes made
 */
export async function reconcileInventoryCounters(coldStorageId) {
  const errors = [];
  const reconciled = [];

  try {
    const mismatches = await detectInventoryMismatches(coldStorageId);
    let successful = 0;

    for (const mismatch of mismatches) {
      try {
        // Update room.currentPackets to match ledger
        await prisma.room.update({
          where: { id: mismatch.roomId },
          data: {
            currentPackets: mismatch.expected,
          },
        });

        reconciled.push(mismatch);
        successful += 1;

        // Log the reconciliation
        console.log(
          `[Reconciliation] Room ${mismatch.roomCode}: ` +
          `currentPackets ${mismatch.actual} → ${mismatch.expected} ` +
          `(${mismatch.difference > 0 ? "+" : ""}${mismatch.difference})`
        );
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "Unknown error";
        errors.push(
          `Failed to reconcile room ${mismatch.roomCode}: ${errorMsg}`
        );
      }
    }

    return {
      coldStorageId,
      timestamp: new Date(),
      roomsChecked: mismatches.length + successful,
      mismatches: mismatches.length,
      reconciled,
      errors,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Unknown error";
    throw new Error(`Inventory reconciliation failed: ${errorMsg}`);
  }
}

/**
 * Verify that all recent dispatch and intake transactions have corresponding ledger entries.
 * Used to detect if inventory ledger fell out of sync with transaction history.
 *
 * @param {string} coldStorageId - Tenant ID
 * @param {number} [hoursBack=24] - Look back this many hours
 * @returns {Promise<Array<{type:"NIKASI"|"AMAD", id:string, referenceNumber:string, createdAt:Date, hasLedgerEntry:boolean}>>}
 */
export async function verifyLedgerEntries(coldStorageId, hoursBack = 24) {
  const since = new Date(Date.now() - hoursBack * 60 * 60 * 1000);

  // Check recent nikasis
  const nikasis = await prisma.nikasiTransaction.findMany({
    where: {
      coldStorageId,
      createdAt: { gte: since },
    },
    select: {
      id: true,
      nikasiNumber: true,
      createdAt: true,
    },
  });

  // Check recent amads
  const amads = await prisma.amadLot.findMany({
    where: {
      coldStorageId,
      createdAt: { gte: since },
    },
    select: {
      id: true,
      amadNumber: true,
      createdAt: true,
    },
  });

  const results = [];

  // Verify nikasis have ledger entries
  for (const nikasi of nikasis) {
    const hasEntry = await prisma.inventoryLedger.findFirst({
      where: {
        referenceType: "NIKASI",
        referenceId: nikasi.id,
      },
    });

    results.push({
      type: "NIKASI",
      id: nikasi.id,
      referenceNumber: nikasi.nikasiNumber,
      createdAt: nikasi.createdAt,
      hasLedgerEntry: !!hasEntry,
    });
  }

  // Verify amads have ledger entries
  for (const amad of amads) {
    const hasEntry = await prisma.inventoryLedger.findFirst({
      where: {
        referenceType: "AMAD_ENTRY",
        referenceId: amad.id,
      },
    });

    results.push({
      type: "AMAD",
      id: amad.id,
      referenceNumber: amad.amadNumber,
      createdAt: amad.createdAt,
      hasLedgerEntry: !!hasEntry,
    });
  }

  return results.filter((r) => !r.hasLedgerEntry);
}

/**
 * Generate a detailed report of inventory health for a cold storage.
 * Useful for diagnostics and audit.
 *
 * @param {string} coldStorageId - Tenant ID
 * @returns Health report object
 */
export async function generateInventoryHealthReport(coldStorageId) {
  const mismatches = await detectInventoryMismatches(coldStorageId);
  const ledgerIssues = await verifyLedgerEntries(coldStorageId, 72); // Last 3 days

  const totalRooms = await prisma.room.count({
    where: { coldStorageId },
  });

  const totalPackets = await prisma.room.aggregate({
    where: { coldStorageId },
    _sum: { currentPackets: true },
  });

  const ledgerSum = await prisma.inventoryLedger.aggregate({
    where: { coldStorageId },
    _sum: { packetsChange: true },
  });

  return {
    coldStorageId,
    timestamp: new Date(),
    roomCount: totalRooms,
    roomsWithMismatches: mismatches.length,
    totalPacketsStored: Number(totalPackets._sum.currentPackets || 0),
    ledgerPacketSum: Number(ledgerSum._sum.packetsChange || 0),
    mismatchSummary: {
      surplus: mismatches.filter((m) => m.status === "SURPLUS").length,
      shortage: mismatches.filter((m) => m.status === "SHORTAGE").length,
      totalVariance: mismatches.reduce((sum, m) => sum + Math.abs(m.difference), 0),
    },
    ledgerIssues: {
      unlinkedTransactions: ledgerIssues.length,
      details: ledgerIssues,
    },
    isHealthy: mismatches.length === 0 && ledgerIssues.length === 0,
  };
}
