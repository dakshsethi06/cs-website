// import prisma from "@/lib/prisma";
// import { broadcastAppNotification } from "@/lib/appNotifications";
// 
// const COOLDOWN_DAYS = 7;
// 
// /**
//  * Trigger payment-overdue notifications for farmers and vendors.
//  * Skips if a similar notification was already sent within the last COOLDOWN_DAYS days.
//  * Designed to be called fire-and-forget from dashboard load.
//  */
// export async function triggerPaymentAlerts(coldStorageId) {
//   if (!coldStorageId) return;
// 
//   const cooldownDate = new Date(Date.now() - COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
// 
//   // --- Farmer rent overdue ---
//   const farmersWithRent = await prisma.$queryRaw`
//     SELECT f.id, f.name,
//       COALESCE(SUM(b.amount), 0) - COALESCE(SUM(b."paidAmount"), 0) AS "pendingRent"
//     FROM "Farmer" f
//     LEFT JOIN "BillingEntry" b ON b."farmerId" = f.id AND b."coldStorageId" = ${coldStorageId}
//     WHERE f."coldStorageId" = ${coldStorageId}
//     GROUP BY f.id, f.name
//     HAVING COALESCE(SUM(b.amount), 0) - COALESCE(SUM(b."paidAmount"), 0) > 0
//   `;
// 
//   for (const farmer of farmersWithRent) {
//     const existing = await prisma.appNotification.findFirst({
//       where: {
//         coldStorageId,
//         title: "Farmer Rent Overdue",
//         message: { contains: farmer.id },
//         createdAt: { gte: cooldownDate },
//       },
//     });
// 
//     if (existing) continue;
// 
//     const amount = Number(farmer.pendingRent || 0);
//     await broadcastAppNotification({
//       coldStorageId,
//       title: "Farmer Rent Overdue",
//       message: `${farmer.name} has ₹${amount.toLocaleString("en-IN")} rent overdue. [${farmer.id}]`,
//       icon: "alert",
//       actionUrl: `/party/farmer/${farmer.id}`,
//     });
//   }
// 
//   // --- Vendor payment overdue ---
//   const vendorsWithDues = await prisma.$queryRaw`
//     SELECT v.id, v.name,
//       COALESCE(SUM(s."dueAmount"), 0) AS "pendingPayment"
//     FROM "Vendor" v
//     LEFT JOIN "SaudaEntry" s ON s."vendorId" = v.id AND s."coldStorageId" = ${coldStorageId}
//       AND s.status != 'CANCELLED'
//     WHERE v."coldStorageId" = ${coldStorageId}
//     GROUP BY v.id, v.name
//     HAVING COALESCE(SUM(s."dueAmount"), 0) > 0
//   `;
// 
//   for (const vendor of vendorsWithDues) {
//     const existing = await prisma.appNotification.findFirst({
//       where: {
//         coldStorageId,
//         title: "Vendor Payment Due",
//         message: { contains: vendor.id },
//         createdAt: { gte: cooldownDate },
//       },
//     });
// 
//     if (existing) continue;
// 
//     const amount = Number(vendor.pendingPayment || 0);
//     await broadcastAppNotification({
//       coldStorageId,
//       title: "Vendor Payment Due",
//       message: `${vendor.name} has ₹${amount.toLocaleString("en-IN")} payment pending. [${vendor.id}]`,
//       icon: "alert",
//       actionUrl: `/party/vendor/${vendor.id}`,
//     });
//   }
// }
