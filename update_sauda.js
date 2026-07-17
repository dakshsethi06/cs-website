// DEPRECATED — update_sauda.js was a one-off code patch script.
// All code changes should be made directly. Do not run this script.
console.error("update_sauda.js is deprecated and should not be run.");
process.exit(1);


const targetFile = path.resolve('src/app/api/sauda/route.js');
let content = fs.readFileSync(targetFile, 'utf8');

// 1. saudaLineSchema
content = content.replace(
  `const saudaLineSchema = z.object({
  lotId: z.string().min(1),
  farmerId: z.string().min(1),
  packets: z.number().int().positive(),
  weightQtl: z.number().positive().optional(),
  ratePerQtl: z.number().positive(),
});`,
  `const saudaLineSchema = z.object({
  lotId: z.string().min(1),
  farmerId: z.string().min(1),
  packets: z.number().int().positive(),
  weightQtl: z.number().positive().optional(),
  ratePerQtl: z.number().positive(),
  advanceAmount: z.number().min(0).optional(),
});`
);

// 2. singleSaudaSchema
content = content.replace(
  `const singleSaudaSchema = z.object({
  saudaDate: z.string().optional().or(z.literal("")),
  lotId: z.string().min(1),
  farmerId: z.string().min(1),
  vendorId: z.string().min(1),
  packets: z.number().int().positive(),
  weightQtl: z.number().positive().optional(),
  ratePerQtl: z.number().positive(),
  advanceAmount: z.number().min(0).optional(),
  destination: z.string().trim().optional().or(z.literal("")),
  noteEnglish: z.string().trim().optional().or(z.literal("")),
  noteHindi: z.string().trim().optional().or(z.literal("")),
});`,
  `const singleSaudaSchema = z.object({
  saudaDate: z.string().optional().or(z.literal("")),
  lotId: z.string().min(1),
  farmerId: z.string().min(1),
  vendorId: z.string().min(1),
  packets: z.number().int().positive(),
  weightQtl: z.number().positive().optional(),
  ratePerQtl: z.number().positive(),
  advanceAmount: z.number().min(0).optional(), /* Kept for legacy */
  destination: z.string().trim().optional().or(z.literal("")),
  noteEnglish: z.string().trim().optional().or(z.literal("")),
  noteHindi: z.string().trim().optional().or(z.literal("")),
});`
);

// 3. items array builder in normalizeRequestBody
content = content.replace(
  `      items: [
        {
          lotId: data.lotId,
          farmerId: data.farmerId,
          packets: data.packets,
          weightQtl: data.weightQtl,
          ratePerQtl: data.ratePerQtl,
        },
      ],`,
  `      items: [
        {
          lotId: data.lotId,
          farmerId: data.farmerId,
          packets: data.packets,
          weightQtl: data.weightQtl,
          ratePerQtl: data.ratePerQtl,
          advanceAmount: data.advanceAmount,
        },
      ],`
);

// 4. preparedItems mapper
content = content.replace(
  `      const weightQtl = item.weightQtl ?? roundCurrency(item.packets * 0.5);
      const grossAmount = roundCurrency(item.packets * item.ratePerQtl);

      return {
        lot,
        farmerId: item.farmerId,
        packets: item.packets,
        weightQtl,
        ratePerQtl: item.ratePerQtl,
        grossAmount,
      };`,
  `      const weightQtl = item.weightQtl ?? roundCurrency(item.packets * 0.5);
      const grossAmount = roundCurrency(item.packets * item.ratePerQtl);
      const itemAdvance = roundCurrency(item.advanceAmount || 0);

      if (itemAdvance > grossAmount) {
         throw new Error(\`Advance amount for lot \${lot.amadNumber} exceeds its gross value.\`);
      }

      return {
        lot,
        farmerId: item.farmerId,
        packets: item.packets,
        weightQtl,
        ratePerQtl: item.ratePerQtl,
        grossAmount,
        itemAdvance,
      };`
);

// 5. totalGross and totalAdvance logic
content = content.replace(
  `    const totalGross = roundCurrency(
      preparedItems.reduce((sum, item) => sum + item.grossAmount, 0)
    );
    const totalAdvance = roundCurrency(data.advanceAmount || 0);

    if (totalAdvance > totalGross) {
      return NextResponse.json({ error: "Advance amount cannot exceed gross value." }, { status: 400 });
    }

    let remainingAdvance = totalAdvance;
    const allocatedAdvances = preparedItems.map((item, index) => {
      if (index === preparedItems.length - 1) {
        return roundCurrency(remainingAdvance);
      }

      const allocated = totalGross > 0 ? roundCurrency((totalAdvance * item.grossAmount) / totalGross) : 0;
      remainingAdvance = roundCurrency(remainingAdvance - allocated);
      return allocated;
    });`,
  `    const totalGross = roundCurrency(
      preparedItems.reduce((sum, item) => sum + item.grossAmount, 0)
    );
    const totalAdvance = roundCurrency(
      preparedItems.reduce((sum, item) => sum + item.itemAdvance, 0)
    );`
);

// 6. Prisma item mapping
content = content.replace(
  `    const createdEntries = await prisma.$transaction(
      preparedItems.map((item, index) => {
        const advanceAmount = allocatedAdvances[index];
        const dueAmount = roundCurrency(item.grossAmount - advanceAmount);
        const status = dueAmount <= 0 ? "SETTLED" : advanceAmount > 0 ? "PARTIAL" : "OPEN";`,
  `    const createdEntries = await prisma.$transaction(
      preparedItems.map((item, index) => {
        const advanceAmount = item.itemAdvance;
        const dueAmount = roundCurrency(item.grossAmount - advanceAmount);
        const status = dueAmount <= 0 ? "SETTLED" : advanceAmount > 0 ? "PARTIAL" : "OPEN";`
);

fs.writeFileSync(targetFile, content, 'utf8');
console.log("Successfully wrote sauda route update.");
