const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

const candidates = [
  "admin123",
  "annsetu@090404",
  "Admin@123",
  "annsetu",
  "Prince@2291",
  "Prince@090404",
  "prince123",
  "prince@123"
];

async function checkPasswords() {
  const user = await prisma.user.findFirst({
    where: { email: "annsetunetworks@gmail.com" }
  });

  if (!user) {
    console.error("User not found!");
    return;
  }

  console.log("Checking password for user:", user.email);
  console.log("Hash in DB:", user.passwordHash);

  for (const pw of candidates) {
    const match = await bcrypt.compare(pw, user.passwordHash);
    if (match) {
      console.log(`🎉 MATCH FOUND! Password is: "${pw}"`);
      return;
    }
  }

  console.log("No common candidate passwords matched.");
}

checkPasswords().catch(console.error).finally(() => prisma.$disconnect());
