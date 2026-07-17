const prisma = require("../src/lib/prisma").default;

(async () => {
  try {
    const storages = await prisma.coldStorage.findMany({ take: 1, select: { id: true, name: true } });
    if (storages.length > 0) {
      console.log("Cold Storage ID:", storages[0].id);
      console.log("Cold Storage Name:", storages[0].name);
    } else {
      console.log("No cold storages found");
    }
  } catch (err) {
    console.error("Error:", err.message);
  } finally {
    await prisma.$disconnect();
  }
})();
