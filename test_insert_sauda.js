// MOVED — use scripts/test-insert-sauda.js instead.
// This file is kept only to prevent import errors. Do not run directly.
console.error("This script has been moved to scripts/test-insert-sauda.js");
process.exit(1);


async function main() {
  const lot = await prisma.amadLot.findFirst({ 
    where: { packets: { gt: 0 } }, 
    include: { farmer: true } 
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
      saudaNumber: "SD-TEST-003",
      lotId: lot.id,
      farmerId: lot.farmer.id, // Ensure farmer ID matches the lot
      vendorId: vendor.id,
      commodity: lot.commodity,
      packets: 2,
      ratePerQtl: 2000,
      grossAmount: grossAmount,
      advanceAmount: advanceAmount,
      dueAmount: grossAmount - advanceAmount,
      status: "PARTIAL",
      noteEnglish: "English Remarks Phase 1.7",
      noteHindi: "हिंदी टिप्पणियाँ",
    }
  });

  console.log("Successfully created test Sauda directly via Prisma:", newSauda.saudaNumber);
  console.log("Advance Amount:", newSauda.advanceAmount);
  console.log("English Note:", newSauda.noteEnglish);
  console.log("Hindi Note:", newSauda.noteHindi);
}

main()
  .catch(e => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
