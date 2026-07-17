const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

function deriveSaudaStatus(nextDispatchedPackets) {
  return nextDispatchedPackets <= 0 ? "OPEN" : "PARTIAL";
}

function deriveLotStatus(totalPackets, dispatchedPackets) {
  if (dispatchedPackets <= 0) return "STORED";
  if (dispatchedPackets >= totalPackets) return "DISPATCHED";
  return "PARTIALLY_DISPATCHED";
}

async function undoNikasiByNumber(nikasiNumber) {
  if (!nikasiNumber) {
    throw new Error("Usage: node scripts/undo-nikasi.js <NIKASI_NUMBER>");
  }

  const nikasi = await prisma.nikasiTransaction.findFirst({
    where: { nikasiNumber },
    include: {
      lot: true,
    },
  });

  if (!nikasi) {
    throw new Error(`Nikasi ${nikasiNumber} not found.`);
  }

  if (nikasi.status === "CANCELLED") {
    return { nikasiNumber, message: "Already cancelled. No changes made." };
  }

  const relatedPayments = await prisma.payment.findMany({
    where: {
      coldStorageId: nikasi.coldStorageId,
      reference: nikasi.nikasiNumber,
    },
    select: { id: true, status: true },
  });

  if (relatedPayments.some((p) => p.status === "PAID")) {
    throw new Error(
      `Cannot undo ${nikasi.nikasiNumber} because one or more linked payments are already PAID.`
    );
  }

  const relatedBilling = await prisma.billingEntry.findMany({
    where: { coldStorageId: nikasi.coldStorageId, nikasiId: nikasi.id },
    select: { id: true, paidAmount: true },
  });

  if (relatedBilling.some((b) => Number(b.paidAmount || 0) > 0)) {
    throw new Error(
      `Cannot undo ${nikasi.nikasiNumber} because one or more linked billing entries have paid amount.`
    );
  }

  const relatedVouchers = await prisma.voucher.findMany({
    where: {
      coldStorageId: nikasi.coldStorageId,
      sourceModule: "NIKASI",
      sourceId: nikasi.id,
    },
    select: { id: true, status: true },
  });

  if (relatedVouchers.some((v) => v.status === "PAID")) {
    throw new Error(
      `Cannot undo ${nikasi.nikasiNumber} because one or more linked vouchers are already PAID.`
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const freshNikasi = await tx.nikasiTransaction.findFirst({
      where: { id: nikasi.id, coldStorageId: nikasi.coldStorageId },
      include: { lot: true },
    });

    if (!freshNikasi) {
      throw new Error("Nikasi no longer exists.");
    }

    if (freshNikasi.status === "CANCELLED") {
      return { nikasiNumber: freshNikasi.nikasiNumber, message: "Already cancelled. No changes made." };
    }

    let remainingToReverse = freshNikasi.packetsDispatched;

    if (freshNikasi.dispatchMode === "SALE_DISPATCH" && freshNikasi.vendorId) {
      const candidateSaudas = await tx.saudaEntry.findMany({
        where: {
          coldStorageId: freshNikasi.coldStorageId,
          lotId: freshNikasi.lotId,
          farmerId: freshNikasi.farmerId,
          vendorId: freshNikasi.vendorId,
          status: { not: "CANCELLED" },
          dispatchedPackets: { gt: 0 },
        },
        orderBy: { createdAt: "desc" },
      });

      for (const sauda of candidateSaudas) {
        if (remainingToReverse <= 0) break;

        const decrementBy = Math.min(remainingToReverse, Number(sauda.dispatchedPackets || 0));
        const nextDispatchedPackets = Number(sauda.dispatchedPackets || 0) - decrementBy;
        remainingToReverse -= decrementBy;

        await tx.saudaEntry.update({
          where: { id: sauda.id },
          data: {
            dispatchedPackets: nextDispatchedPackets,
            status: deriveSaudaStatus(nextDispatchedPackets),
            cancelLockedAt: nextDispatchedPackets > 0 ? sauda.cancelLockedAt || freshNikasi.createdAt : null,
          },
        });
      }

      if (remainingToReverse > 0) {
        throw new Error(
          `Sauda reversal failed for ${freshNikasi.nikasiNumber}. Unable to release ${remainingToReverse} packets from linked Sauda.`
        );
      }
    }

    await tx.nikasiTransaction.update({
      where: { id: freshNikasi.id },
      data: { status: "CANCELLED" },
    });

    await tx.room.update({
      where: { id: freshNikasi.lot.roomId },
      data: { currentPackets: { increment: freshNikasi.packetsDispatched } },
    });

    if (freshNikasi.lot.rackId) {
      await tx.rack.update({
        where: { id: freshNikasi.lot.rackId },
        data: { currentPackets: { increment: freshNikasi.packetsDispatched } },
      });
    }

    await tx.inventoryLedger.create({
      data: {
        coldStorageId: freshNikasi.coldStorageId,
        lotId: freshNikasi.lotId,
        roomId: freshNikasi.lot.roomId,
        rackId: freshNikasi.lot.rackId,
        movementType: "IN",
        packetsChange: freshNikasi.packetsDispatched,
        weightChangeQtl: Number(freshNikasi.weightQtl || 0),
        referenceType: "NIKASI_UNDO",
        referenceId: freshNikasi.id,
        note: `Nikasi ${freshNikasi.nikasiNumber} undone`,
      },
    });

    const activeNikasiForLot = await tx.nikasiTransaction.findMany({
      where: {
        coldStorageId: freshNikasi.coldStorageId,
        lotId: freshNikasi.lotId,
        status: { not: "CANCELLED" },
      },
      select: { packetsDispatched: true },
    });

    const lotDispatchedPackets = activeNikasiForLot.reduce(
      (sum, row) => sum + Number(row.packetsDispatched || 0),
      0
    );

    await tx.amadLot.update({
      where: { id: freshNikasi.lotId },
      data: {
        status: deriveLotStatus(Number(freshNikasi.lot.packets || 0), lotDispatchedPackets),
      },
    });

    await tx.billingEntry.updateMany({
      where: {
        coldStorageId: freshNikasi.coldStorageId,
        nikasiId: freshNikasi.id,
        status: { not: "CANCELLED" },
      },
      data: { status: "CANCELLED" },
    });

    const cancellablePaymentIds = relatedPayments
      .filter((p) => p.status === "PENDING" || p.status === "PARTIAL")
      .map((p) => p.id);

    if (cancellablePaymentIds.length > 0) {
      await tx.payment.updateMany({
        where: { id: { in: cancellablePaymentIds } },
        data: { status: "CANCELLED" },
      });

      await tx.paymentAudit.createMany({
        data: relatedPayments
          .filter((payment) => cancellablePaymentIds.includes(payment.id))
          .map((payment) => ({
          paymentId: payment.id,
          action: "STATUS_UPDATED",
          fromStatus: payment.status,
          toStatus: "CANCELLED",
          note: `Cancelled due to undo of Nikasi ${freshNikasi.nikasiNumber}`,
          userId: null,
        })),
      });
    }

    const cancellableVoucherIds = relatedVouchers
      .filter((voucher) => voucher.status !== "CANCELLED")
      .map((voucher) => voucher.id);

    if (cancellableVoucherIds.length > 0) {
      await tx.voucher.updateMany({
        where: { id: { in: cancellableVoucherIds } },
        data: { status: "CANCELLED" },
      });

      await tx.voucherAudit.createMany({
        data: cancellableVoucherIds.map((voucherId) => ({
          voucherId,
          action: "CANCELLED",
          note: `Voucher cancelled due to undo of Nikasi ${freshNikasi.nikasiNumber}`,
          userId: null,
        })),
      });
    }

    return {
      nikasiNumber: freshNikasi.nikasiNumber,
      packetsReversed: freshNikasi.packetsDispatched,
      message: "Nikasi undone successfully.",
    };
  });

  return result;
}

async function main() {
  const nikasiNumber = process.argv[2];
  const result = await undoNikasiByNumber(nikasiNumber);
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
