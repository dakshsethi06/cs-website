const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const tables = await prisma.$queryRawUnsafe(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public'
  `);
  console.log("Tables in database:");
  tables.forEach(t => console.log(t.table_name));
}

main().catch(err => {
  console.error(err);
}).finally(() => {
  prisma.$disconnect();
});
