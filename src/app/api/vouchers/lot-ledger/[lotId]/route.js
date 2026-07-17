import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { formatVoucherDate, loadVoucherReferenceMaps, shapeVoucherLine } from "@/lib/voucherView";

export async function GET(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const { lotId } = await params;

  const lot = await prisma.amadLot.findFirst({
    where: { id: lotId, coldStorageId },
    include: {
      farmer: { select: { id: true, name: true, accountNumber: true } },
      room: { select: { name: true } },
      rack: { select: { code: true } },
    },
  });

  if (!lot) {
    return NextResponse.json({ error: "Lot not found" }, { status: 404 });
  }

  const rawLines = await prisma.voucherLine.findMany({
    where: { lotId, voucher: { coldStorageId } },
    orderBy: [{ createdAt: "asc" }],
    include: {
      voucher: true,
      ledgerAccount: true,
    },
  });

  const voucherIds = [...new Set(rawLines.map((line) => line.voucherId))];
  const vouchers = voucherIds.length
    ? await prisma.voucher.findMany({
        where: { id: { in: voucherIds }, coldStorageId },
        include: {
          lines: {
            include: {
              ledgerAccount: true,
            },
          },
        },
      })
    : [];

  const voucherMap = new Map(vouchers.map((voucher) => [voucher.id, voucher]));
  const maps = await loadVoucherReferenceMaps({ vouchers, lines: rawLines });

  const sortedLines = [...rawLines].sort((left, right) => {
    const leftTime = new Date(left.voucher.voucherDate).getTime();
    const rightTime = new Date(right.voucher.voucherDate).getTime();

    if (leftTime !== rightTime) {
      return leftTime - rightTime;
    }

    return new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
  });

  let runningBalance = 0;

  const entries = sortedLines.map((line) => {
    const siblingLines = voucherMap.get(line.voucherId)?.lines || [];
    const shapedLine = shapeVoucherLine(line, maps, siblingLines);
    const balanceChange = shapedLine.debitAmount - shapedLine.creditAmount;
    runningBalance += balanceChange;

    return {
      id: line.id,
      voucherId: line.voucherId,
      voucherNumber: line.voucher.voucherNumber,
      voucherType: line.voucher.voucherType,
      sourceModule: line.voucher.sourceModule,
      voucherDate: formatVoucherDate(line.voucher.voucherDate),
      narration: line.voucher.narration || shapedLine.note || "-",
      ledgerAccountCode: shapedLine.ledgerAccountCode,
      ledgerAccountName: shapedLine.ledgerAccountName,
      debitAmount: shapedLine.debitAmount,
      creditAmount: shapedLine.creditAmount,
      runningBalance,
      party: shapedLine.party,
      offsetAccounts: shapedLine.offsetAccounts,
    };
  });

  const totalDebit = entries.reduce((sum, entry) => sum + entry.debitAmount, 0);
  const totalCredit = entries.reduce((sum, entry) => sum + entry.creditAmount, 0);

  return NextResponse.json({
    lot: {
      id: lot.id,
      amadNumber: lot.amadNumber,
      commodity: lot.commodity,
      variety: lot.kism || "-",
      packets: lot.packets,
      weightQtl: Number(lot.weightQtl || 0),
      room: lot.room?.name || "-",
      rack: lot.rack?.code || lot.manualRackCode || "-",
      farmer: lot.farmer
        ? {
            id: lot.farmer.id,
            name: lot.farmer.name,
            code: lot.farmer.accountNumber,
          }
        : null,
    },
    summary: {
      totalDebit,
      totalCredit,
      netBalance: totalDebit - totalCredit,
      voucherCount: voucherIds.length,
      partyCount: new Set(entries.map((entry) => entry.party?.id).filter(Boolean)).size,
    },
    entries,
  });
}