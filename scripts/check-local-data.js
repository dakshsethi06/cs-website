// Check what data exists in local PostgreSQL
const { PrismaClient } = require('@prisma/client');

// Temporarily point to local PostgreSQL
const localDbUrl = "postgresql://postgres:annsetu%40090404@localhost:5432/annsetu";
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: localDbUrl
    }
  }
});

async function main() {
  try {
    console.log('=== CHECKING LOCAL POSTGRESQL ===\n');

    const users = await prisma.user.findMany({
      include: {
        coldStorage: {
          select: {
            storageCode: true,
            legalName: true,
            displayName: true
          }
        }
      }
    });

    console.log(`✅ Found ${users.length} user(s) in local PostgreSQL:\n`);

    users.forEach((user, index) => {
      console.log(`${index + 1}. ${user.name || 'No name'}`);
      console.log(`   Email: ${user.email || 'N/A'}`);
      console.log(`   Phone: ${user.phone || 'N/A'}`);
      console.log(`   Role: ${user.role}`);
      console.log(`   Cold Storage: ${user.coldStorage?.displayName || user.coldStorage?.legalName || 'N/A'}`);
      console.log('');
    });

    const coldStorages = await prisma.coldStorageOnboarding.count();
    const farmers = await prisma.farmer.count();
    const vendors = await prisma.vendor.count();
    const lots = await prisma.lot.count();

    console.log('=== OTHER DATA ===');
    console.log(`Cold Storages: ${coldStorages}`);
    console.log(`Farmers: ${farmers}`);
    console.log(`Vendors: ${vendors}`);
    console.log(`Lots: ${lots}`);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();
