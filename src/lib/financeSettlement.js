import { LEDGER_ACCOUNT_CODES } from "@/lib/ledgerAccounts";

export function roundCurrency(value) {
  return Number(Number(value || 0).toFixed(2));
}

export function deriveLedgerStatus(totalAmount, paidAmount = 0) {
  const roundedTotal = roundCurrency(totalAmount);
  const roundedPaid = roundCurrency(Math.min(paidAmount, roundedTotal));

  if (roundedTotal <= 0) {
    return "PAID";
  }

  if (roundedPaid >= roundedTotal) {
    return "PAID";
  }

  if (roundedPaid > 0) {
    return "PARTIAL";
  }

  return "PENDING";
}

export function paymentModeToCounterAccountCode(paymentMode) {
  const normalized = String(paymentMode || "Cash").trim().toLowerCase();

  if (normalized === "bank" || normalized === "upi") {
    return LEDGER_ACCOUNT_CODES.BANK;
  }

  return LEDGER_ACCOUNT_CODES.CASH;
}

function groupBardanaRows(rows) {
  const grouped = new Map();

  for (const row of rows) {
    const existing = grouped.get(row.parchiNumber);

    if (!existing) {
      grouped.set(row.parchiNumber, {
        parchiNumber: row.parchiNumber,
        paidAmount: roundCurrency(row.paidAmount || 0),
        balanceAmount: roundCurrency(row.balanceAmount || 0),
        createdAt: row.createdAt,
      });
    } else {
      existing.paidAmount = roundCurrency(existing.paidAmount + roundCurrency(row.paidAmount || 0));
      existing.balanceAmount = roundCurrency(existing.balanceAmount + roundCurrency(row.balanceAmount || 0));
    }
  }

  return Array.from(grouped.values()).sort((left, right) => new Date(left.createdAt) - new Date(right.createdAt));
}

function normalizeBardanaLookup(input) {
  if (typeof input === "string") {
    return { farmerId: input, lotId: null, preferLotSpecific: false };
  }

  return {
    farmerId: input?.farmerId || null,
    lotId: input?.lotId || null,
    preferLotSpecific: input?.preferLotSpecific ?? true,
  };
}

async function findBardanaRows(tx, where) {
  return tx.bardanaEntry.findMany({
    where: {
      ...where,
      balanceAmount: { gt: 0 },
    },
    orderBy: [{ createdAt: "asc" }, { parchiNumber: "asc" }],
    select: {
      parchiNumber: true,
      paidAmount: true,
      balanceAmount: true,
      createdAt: true,
    },
  });
}

export async function getOutstandingBardanaReceipts(tx, input) {
  const { farmerId, lotId, preferLotSpecific } = normalizeBardanaLookup(input);

  if (!farmerId) {
    return [];
  }

  if (preferLotSpecific && lotId) {
    const lotRows = await findBardanaRows(tx, { lotId, farmerId });
    if (lotRows.length > 0) {
      return groupBardanaRows(lotRows);
    }
  }

  const rows = await findBardanaRows(tx, { farmerId });
  return groupBardanaRows(rows);
}

export async function getRemainingBardanaDue(tx, { lotId, farmerId }) {
  const farmerRows = await findBardanaRows(tx, { farmerId });
  const receipts = groupBardanaRows(farmerRows);

  return {
    scope: receipts.length > 0 ? "FARMER" : "NONE",
    amount: roundCurrency(receipts.reduce((sum, receipt) => sum + Number(receipt.balanceAmount || 0), 0)),
    receipts,
  };
}

export function deriveSaudaDueState({ paymentDueDate, settlementStatus, status }) {
  if (!paymentDueDate) {
    return { isOverdue: false, dueState: "NO_DUE_DATE" };
  }

  if (["CLOSED", "CANCELLED"].includes(String(settlementStatus || "").toUpperCase()) || String(status || "").toUpperCase() === "CANCELLED") {
    return { isOverdue: false, dueState: "CLOSED" };
  }

  const dueDate = new Date(paymentDueDate);
  const isOverdue = dueDate < new Date();

  return {
    isOverdue,
    dueState: isOverdue ? "OVERDUE" : "ON_TIME",
  };
}

export async function allocateBardanaBalance(tx, { farmerId, amountToApply }) {
  let remainingAmount = roundCurrency(amountToApply);
  let appliedAmount = 0;

  if (remainingAmount <= 0) {
    return { appliedAmount: 0, allocations: [] };
  }

  const receipts = await getOutstandingBardanaReceipts(tx, { farmerId });
  const allocations = [];

  for (const receipt of receipts) {
    if (remainingAmount <= 0) {
      break;
    }

    const applied = Math.min(remainingAmount, receipt.balanceAmount);
    const nextPaid = roundCurrency(receipt.paidAmount + applied);
    const nextBalance = roundCurrency(receipt.balanceAmount - applied);

    await tx.bardanaEntry.updateMany({
      where: { parchiNumber: receipt.parchiNumber },
      data: {
        paidAmount: nextPaid,
        balanceAmount: nextBalance,
        status: nextBalance <= 0 ? "COMPLETED" : nextPaid > 0 ? "PARTIAL" : "PENDING",
      },
    });

    allocations.push({
      parchiNumber: receipt.parchiNumber,
      appliedAmount: roundCurrency(applied),
      remainingBalance: nextBalance,
    });

    appliedAmount = roundCurrency(appliedAmount + applied);
    remainingAmount = roundCurrency(remainingAmount - applied);
  }

  return { appliedAmount, allocations };
}

export async function getOpenBillingEntries(tx, { farmerId, chargeTypes = ["RENT"] }) {
  return tx.billingEntry.findMany({
    where: {
      farmerId,
      chargeType: { in: chargeTypes },
      status: { notIn: ["PAID", "CANCELLED"] },
      amount: { gt: 0 },
    },
    orderBy: [{ createdAt: "asc" }],
  });
}

export async function allocateBillingEntries(tx, { farmerId, amountToApply, chargeTypes = ["RENT"] }) {
  let remainingAmount = roundCurrency(amountToApply);
  let appliedAmount = 0;

  if (remainingAmount <= 0) {
    return { appliedAmount: 0, allocations: [] };
  }

  const entries = await getOpenBillingEntries(tx, { farmerId, chargeTypes });
  const allocations = [];

  for (const entry of entries) {
    if (remainingAmount <= 0) {
      break;
    }

    const openAmount = roundCurrency(Number(entry.amount || 0) - Number(entry.paidAmount || 0));
    if (openAmount <= 0) {
      continue;
    }

    const applied = Math.min(remainingAmount, openAmount);
    const nextPaid = roundCurrency(Number(entry.paidAmount || 0) + applied);
    const nextStatus = deriveLedgerStatus(entry.amount, nextPaid);

    await tx.billingEntry.update({
      where: { id: entry.id },
      data: {
        paidAmount: nextPaid,
        status: nextStatus,
      },
    });

    allocations.push({
      id: entry.id,
      chargeType: entry.chargeType,
      appliedAmount: roundCurrency(applied),
      remainingBalance: roundCurrency(Number(entry.amount || 0) - nextPaid),
    });

    appliedAmount = roundCurrency(appliedAmount + applied);
    remainingAmount = roundCurrency(remainingAmount - applied);
  }

  return { appliedAmount, allocations };
}

export async function calculateFarmerWithdrawalBill(tx, {
  lotId,
  packetsWithdrawn,
  includeRemainingBardana = false,
  paymentMode = "Pay Later",
  paidAmount = 0,
}) {
  const lot = await tx.amadLot.findUnique({
    where: { id: lotId },
    include: {
      dispatchItems: {
        where: { status: { not: "CANCELLED" } },
        select: { packetsDispatched: true },
      },
    },
  });

  if (!lot) {
    throw new Error("Amad lot not found");
  }

  const activeSaudaEntries = await tx.saudaEntry.findMany({
    where: {
      lotId,
      status: { not: "CANCELLED" },
    },
    select: {
      packets: true,
      dispatchedPackets: true,
    },
  });

  const dispatchedPackets = lot.dispatchItems.reduce((sum, item) => sum + Number(item.packetsDispatched || 0), 0);
  const availablePackets = Math.max(0, Number(lot.packets || 0) - dispatchedPackets);
  const reservedPacketsOutstanding = activeSaudaEntries.reduce(
    (sum, entry) => sum + Math.max(0, Number(entry.packets || 0) - Number(entry.dispatchedPackets || 0)),
    0
  );
  const withdrawablePackets = Math.max(0, availablePackets - reservedPacketsOutstanding);

  if (packetsWithdrawn > withdrawablePackets) {
    throw new Error(
      `Only ${withdrawablePackets} packets are free for farmer withdrawal on this lot. Reserved Sauda packets cannot be withdrawn.`
    );
  }

  const billingSetting = await tx.billingSetting.findUnique({ where: { coldStorageId: lot.coldStorageId } });
  const storageRentAmount = roundCurrency(Number(packetsWithdrawn || 0) * Number(billingSetting?.rentPerPacket || 0));
  const bardanaSummary = includeRemainingBardana
    ? await getRemainingBardanaDue(tx, { lotId, farmerId: lot.farmerId })
    : { scope: "NONE", amount: 0, receipts: [] };
  const totalBillAmount = roundCurrency(storageRentAmount + bardanaSummary.amount);
  const normalizedPaymentMode = paymentMode || "Pay Later";

  if (normalizedPaymentMode === "Pay Later" && Number(paidAmount || 0) > 0) {
    throw new Error("Pay Later cannot include an immediate paid amount.");
  }

  const normalizedPaidAmount = normalizedPaymentMode === "Pay Later"
    ? 0
    : roundCurrency(paidAmount ?? totalBillAmount);

  if (normalizedPaidAmount > totalBillAmount) {
    throw new Error("Paid amount cannot exceed total bill amount.");
  }

  return {
    lot,
    availablePackets,
    reservedPacketsOutstanding,
    withdrawablePackets,
    storageRentAmount,
    bardanaAddedAmount: bardanaSummary.amount,
    bardanaScope: bardanaSummary.scope,
    bardanaReceipts: bardanaSummary.receipts,
    totalBillAmount,
    paymentMode: normalizedPaymentMode,
    paidAmount: normalizedPaidAmount,
    balanceDueAmount: roundCurrency(totalBillAmount - normalizedPaidAmount),
  };
}

export async function calculateVendorPendingPayment(tx, { vendorId, coldStorageId }) {
  // Calculate vendor's pending payment from the actual VENDOR_RECEIVABLE ledger account balance
  // This is the proper way since sauda entries don't create billing entries, but vendor payments post receipts to VENDOR_RECEIVABLE
  const vendorReceivableAccount = await tx.ledgerAccount.findFirst({
    where: {
      coldStorageId,
      accountCode: LEDGER_ACCOUNT_CODES.VENDOR_RECEIVABLE,
    },
    select: { id: true },
  });

  if (!vendorReceivableAccount) {
    return 0;
  }

  const lines = await tx.voucherLine.findMany({
    where: {
      ledgerAccountId: vendorReceivableAccount.id,
      vendorId,
    },
    select: {
      debitAmount: true,
      creditAmount: true,
    },
  });

  const totalDebit = roundCurrency(lines.reduce((sum, line) => sum + Number(line.debitAmount || 0), 0));
  const totalCredit = roundCurrency(lines.reduce((sum, line) => sum + Number(line.creditAmount || 0), 0));

  // Balance = debit (amount owed by vendor) - credit (amount paid by vendor)
  return Math.max(0, roundCurrency(totalDebit - totalCredit));
}

export async function getSaudaReceiptSummary(tx, sauda) {
  const payments = await tx.payment.findMany({
    where: {
      coldStorageId: sauda.coldStorageId,
      vendorId: sauda.vendorId,
      direction: "INBOUND",
      status: { not: "CANCELLED" },
      reference: sauda.saudaNumber,
    },
    orderBy: [{ createdAt: "asc" }],
  });

  return {
    payments,
    totalReceived: roundCurrency(payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)),
  };
}

export async function buildSaudaSettlementPreview(tx, {
  sauda,
  settlementAmount,
  loanDeducted = 0,
}) {
  const rentEntries = await getOpenBillingEntries(tx, {
    farmerId: sauda.farmerId,
    chargeTypes: ["RENT"],
  });
  const rentOutstanding = roundCurrency(
    rentEntries.reduce((sum, entry) => sum + Math.max(0, Number(entry.amount || 0) - Number(entry.paidAmount || 0)), 0)
  );
  const bardanaSummary = await getRemainingBardanaDue(tx, {
    lotId: sauda.lotId,
    farmerId: sauda.farmerId,
  });
  const receiptSummary = await getSaudaReceiptSummary(tx, sauda);
  const settlementTotals = await tx.saudaSettlement.aggregate({
    where: {
      saudaEntryId: sauda.id,
      settlementStatus: { not: "CANCELLED" },
    },
    _sum: {
      vendorAmountReceived: true,
    },
  });

  const settledVendorAmount = roundCurrency(Number(settlementTotals._sum.vendorAmountReceived || 0));
  const availableFromReceipts = roundCurrency(Math.max(0, receiptSummary.totalReceived - settledVendorAmount));
  const amountToSettle = roundCurrency(
    settlementAmount === undefined || settlementAmount === null
      ? availableFromReceipts
      : Math.min(Number(settlementAmount || 0), availableFromReceipts)
  );
  let remainingAmount = amountToSettle;
  const rentDeducted = Math.min(remainingAmount, rentOutstanding);
  remainingAmount = roundCurrency(remainingAmount - rentDeducted);
  const bardanaDeducted = Math.min(remainingAmount, bardanaSummary.amount);
  remainingAmount = roundCurrency(remainingAmount - bardanaDeducted);
  const appliedLoanDeduction = Math.min(remainingAmount, roundCurrency(loanDeducted || 0));
  remainingAmount = roundCurrency(remainingAmount - appliedLoanDeduction);
  const totalSettledAfter = roundCurrency(settledVendorAmount + amountToSettle);

  return {
    dueAmount: roundCurrency(sauda.dueAmount || 0),
    totalVendorReceived: receiptSummary.totalReceived,
    settledVendorAmount,
    availableFromReceipts,
    amountToSettle,
    rentOutstanding,
    bardanaOutstanding: bardanaSummary.amount,
    bardanaScope: bardanaSummary.scope,
    rentDeducted: roundCurrency(rentDeducted),
    bardanaDeducted: roundCurrency(bardanaDeducted),
    loanDeducted: roundCurrency(appliedLoanDeduction),
    netAmountTransferredToFarmer: remainingAmount,
    resultingSettlementStatus:
      totalSettledAfter >= Number(sauda.dueAmount || 0)
        ? "CLOSED"
        : totalSettledAfter > 0
          ? "PARTIAL"
          : sauda.settlementStatus,
  };
}