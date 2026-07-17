// DEV-ONLY: Insert a test sauda entry directly via Prisma (bypasses all validation).
// Usage: node --experimental-vm-modules scripts/test-insert-sauda.js
// WARNING: Only run against a development database. Never run in production.
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error("This script must not be run in production.");
    process.exit(1);
  }

  const lot = await prisma.amadLot.findFirst({
    where: { packets: { gt: 0 } },
    include: { farmer: true },
  });

  const vendor = await prisma.vendor.findFirst();

  if (!lot || !vendor) {
    console.log("Missing required entities");
    return;
  }

  const grossAmount = 4000;
  const advanceAmount = 1500;

  const newSauda = await prisma.saudaEntry.create({
    data: {
      saudaNumber: `SD-TEST-${Date.now()}`,
      lotId: lot.id,
      farmerId: lot.farmer.id,
      vendorId: vendor.id,
      commodity: lot.commodity,
      coldStorageId: lot.coldStorageId,
      packets: 2,
      ratePerQtl: 2000,
      grossAmount,
      advanceAmount,
      dueAmount: grossAmount - advanceAmount,
      status: "PARTIAL",
      settlementStatus: "PENDING",
      noteEnglish: "Test insert via script",
    },
  });

  console.log("Created test Sauda:", newSauda.saudaNumber);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
