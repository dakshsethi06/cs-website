const { PrismaClient, UserRole } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

const SEED_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "admin123";
if (!process.env.SEED_ADMIN_PASSWORD) {
  console.warn(
    "⚠️  WARNING: SEED_ADMIN_PASSWORD not set, using default password. " +
    "DO NOT use default passwords in production!"
  );
}

async function main() {
  await prisma.paymentAudit.deleteMany();
  await prisma.saudaAudit.deleteMany();
  await prisma.saudaSettlement.deleteMany();
  await prisma.voucherAudit.deleteMany();
  await prisma.voucherLine.deleteMany();
  await prisma.voucher.deleteMany();
  await prisma.ledgerAccount.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.alertSetting.deleteMany();
  await prisma.billingSetting.deleteMany();
  await prisma.facilitySetting.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.billingEntry.deleteMany();
  await prisma.bardanaEntry.deleteMany();
  await prisma.inventoryLedger.deleteMany();
  await prisma.nikasiTransaction.deleteMany();
  await prisma.saudaEntry.deleteMany();
  await prisma.amadLot.deleteMany();
  await prisma.rack.deleteMany();
  await prisma.room.deleteMany();
  await prisma.vendorBankAccount.deleteMany();
  await prisma.vendor.deleteMany();
  await prisma.farmerBankAccount.deleteMany();
  await prisma.farmer.deleteMany();
  await prisma.user.deleteMany();
  await prisma.coldStorageOnboarding.deleteMany();

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

  const companyAdmin = await prisma.user.create({
    data: {
      name: "Annsetu Company Admin",
      email: "company-admin@annsetu.local",
      phone: "9000000000",
      passwordHash,
      role: UserRole.COMPANY_ADMIN,
      active: true,
      coldStorageId: null,
    },
  });

  console.log("Seed completed", { companyAdmin: companyAdmin.email });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
