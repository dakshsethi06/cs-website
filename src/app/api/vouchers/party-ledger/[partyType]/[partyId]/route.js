import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { formatVoucherDate, loadVoucherReferenceMaps, shapeVoucherLine } from "@/lib/voucherView";
import { LEDGER_ACCOUNT_CODES } from "@/lib/ledgerAccounts";

function normalizePartyType(value) {
  const normalized = String(value || "").toLowerCase();

  if (normalized === "farmer") {
    return "Farmer";
  }

  if (normalized === "vendor") {
    return "Vendor";
  }

  return null;
}

function shouldExcludeFromDisplayedDebit(line, siblingLines = []) {
  if (Number(line.debitAmount || 0) <= 0) {
    return false;
  }

  if (![LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE, LEDGER_ACCOUNT_CODES.VENDOR_RECEIVABLE].includes(line.ledgerAccount.accountCode)) {
    return false;
  }

  const siblingAccountCodes = new Set(
    siblingLines
      .filter((sibling) => sibling.id !== line.id)
      .map((sibling) => sibling.ledgerAccount.accountCode)
  );

  if (siblingAccountCodes.has(LEDGER_ACCOUNT_CODES.STORAGE_RENT_INCOME)) {
    return true;
  }

  if (siblingAccountCodes.has(LEDGER_ACCOUNT_CODES.CONTRACTOR_PAYABLE)) {
    return true;
  }

  if (siblingAccountCodes.has(LEDGER_ACCOUNT_CODES.BARDANA_RECOVERY)) {
    return true;
  }

  if (line.voucher.sourceModule === "BARDANA" && siblingAccountCodes.has(LEDGER_ACCOUNT_CODES.BARDANA_STOCK)) {
    return true;
  }

  return false;
}

export async function GET(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const { partyType, partyId } = await params;
  const normalizedPartyType = normalizePartyType(partyType);

  if (!normalizedPartyType) {
    return NextResponse.json({ error: "Invalid party type" }, { status: 400 });
  }

  const party = normalizedPartyType === "Farmer"
    ? await prisma.farmer.findFirst({
        where: { id: partyId, coldStorageId },
        select: {
          id: true,
          name: true,
          accountNumber: true,
          phone: true,
          village: true,
          district: true,
          coldStorageId: true,
        },
      })
    : await prisma.vendor.findFirst({
        where: { id: partyId, coldStorageId },
        select: {
          id: true,
          name: true,
          vendorCode: true,
          phone: true,
          city: true,
          district: true,
          coldStorageId: true,
        },
      });

  if (!party) {
    return NextResponse.json({ error: `${normalizedPartyType} not found` }, { status: 404 });
  }

  const where = normalizedPartyType === "Farmer"
    ? { farmerId: partyId, voucher: { coldStorageId } }
    : { vendorId: partyId, voucher: { coldStorageId } };

  const rawLines = await prisma.voucherLine.findMany({
    where,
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
    const displayDebitAmount = shouldExcludeFromDisplayedDebit(line, siblingLines) ? 0 : shapedLine.debitAmount;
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
      displayDebitAmount,
      creditAmount: shapedLine.creditAmount,
      runningBalance,
      lot: shapedLine.lot,
      offsetAccounts: shapedLine.offsetAccounts,
    };
  });

  const totalDebit = entries.reduce((sum, entry) => sum + entry.debitAmount, 0);
  const displayTotalDebit = entries.reduce((sum, entry) => sum + entry.displayDebitAmount, 0);
  const totalCredit = entries.reduce((sum, entry) => sum + entry.creditAmount, 0);

  return NextResponse.json({
    party: normalizedPartyType === "Farmer"
      ? {
          id: party.id,
          type: normalizedPartyType,
          name: party.name,
          code: party.accountNumber,
          phone: party.phone || "",
          place: [party.village, party.district].filter(Boolean).join(", "),
        }
      : {
          id: party.id,
          type: normalizedPartyType,
          name: party.name,
          code: party.vendorCode,
          phone: party.phone || "",
          place: [party.city, party.district].filter(Boolean).join(", "),
        },
    summary: {
      totalDebit,
          displayTotalDebit,
      totalCredit,
      netBalance: totalDebit - totalCredit,
      voucherCount: voucherIds.length,
      lotCount: new Set(entries.map((entry) => entry.lot?.id).filter(Boolean)).size,
    },
    entries,
  });
}