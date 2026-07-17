// DEV-ONLY: Check the latest sauda entry in the database.
// Usage: node --experimental-vm-modules scripts/check-sauda.js
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const latestSauda = await prisma.saudaEntry.findFirst({
    orderBy: { createdAt: 'desc' },
    include: {
      farmer: true,
      vendor: true,
      lot: true,
    },
  });

  if (!latestSauda) {
    console.log("No Sauda found in database");
    return;
  }

  console.log("=== Latest Sauda Entry ===");
  console.log("Sauda #:", latestSauda.saudaNumber);
  console.log("Farmer:", latestSauda.farmer?.name);
  console.log("Vendor:", latestSauda.vendor?.name);
  console.log("Gross:", latestSauda.grossAmount);
  console.log("Advance:", latestSauda.advanceAmount);
  console.log("Due:", latestSauda.dueAmount);
  console.log("Status:", latestSauda.status);
  console.log("Note English:", latestSauda.noteEnglish);
  console.log("==========================");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
