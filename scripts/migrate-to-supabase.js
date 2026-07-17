// Migrate data from local PostgreSQL to Supabase
const { PrismaClient } = require('@prisma/client');

const localDbUrl = "postgresql://postgres:annsetu%40090404@localhost:5432/annsetu";

// Use Transaction Pooler with pgbouncer parameter
const supabaseDbUrl = "postgresql://postgres.wkqcwjapitgtgysjjeab:KWTi2AnXH%25%2F-e68@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true";

const localPrisma = new PrismaClient({
  datasources: { db: { url: localDbUrl } }
});

const supabasePrisma = new PrismaClient({
  datasources: { db: { url: supabaseDbUrl } },
  log: ['error', 'warn']
});

async function testConnection() {
  console.log('🔍 Testing Supabase connection...\n');
  try {
    await supabasePrisma.$queryRaw`SELECT 1 as test`;
    console.log('✅ Supabase connection successful!\n');
    return true;
  } catch (error) {
    console.error('❌ Supabase connection failed:', error.message);
    console.error('\nTry getting the Connection Pooler URL from Supabase dashboard:');
    console.error('Settings → Database → Connection string → "Transaction" mode\n');
    return false;
  }
}

async function migrate() {
  try {
    // Test connection first
    const connected = await testConnection();
    if (!connected) {
      console.log('\n💡 Solution: Use Transaction Pooler URL from Supabase');
      console.log('   Format: postgresql://postgres.[PROJECT]:PASSWORD@aws-0-region.pooler.supabase.com:6543/postgres');
      return;
    }

    console.log('🚀 Starting migration from Local PostgreSQL → Supabase\n');

    // Step 1: Get all cold storage onboardings WITHOUT reviewerId
    const coldStorages = await localPrisma.coldStorageOnboarding.findMany();
    console.log(`📦 Found ${coldStorages.length} cold storage(s)`);

    for (const cs of coldStorages) {
      const existing = await supabasePrisma.coldStorageOnboarding.findUnique({
        where: { id: cs.id }
      });

      if (!existing) {
        // Create without reviewerId first (set to null temporarily)
        const { reviewerId, ...csData } = cs;
        await supabasePrisma.coldStorageOnboarding.create({
          data: { ...csData, reviewerId: null }
        });
        console.log(`  ✅ Migrated: ${cs.displayName || cs.legalName}`);
      } else {
        console.log(`  ⏭️  Skipped: ${cs.displayName || cs.legalName} (already exists)`);
      }
    }

    // Step 2: Get all users (now cold storages exist)
    const users = await localPrisma.user.findMany();
    console.log(`\n👤 Found ${users.length} user(s)`);

    for (const user of users) {
      const existing = await supabasePrisma.user.findUnique({
        where: { id: user.id }
      });

      if (!existing) {
        await supabasePrisma.user.create({ data: user });
        console.log(`  ✅ Migrated: ${user.name} (${user.email || user.phone})`);
      } else {
        console.log(`  ⏭️  Skipped: ${user.name} (already exists)`);
      }
    }

    // Step 3: Update cold storages with correct reviewerId
    console.log(`\n🔄 Updating reviewer references...`);
    for (const cs of coldStorages) {
      if (cs.reviewerId) {
        await supabasePrisma.coldStorageOnboarding.update({
          where: { id: cs.id },
          data: { reviewerId: cs.reviewerId }
        });
        console.log(`  ✅ Updated reviewerId for: ${cs.displayName || cs.legalName}`);
      }
    }

    console.log('\n✅ Migration completed successfully!');

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error(error);
  } finally {
    await localPrisma.$disconnect();
    await supabasePrisma.$disconnect();
  }
}

migrate();
