import { generateVoucherNumbers } from "@/lib/identifiers";
import { LEDGER_ACCOUNT_CODES, ledgerAccountDefinitions } from "@/lib/ledgerAccounts";
import { deriveLedgerStatus, paymentModeToCounterAccountCode } from "@/lib/financeSettlement";
import { recordPaymentAudit } from "@/lib/statusHistory";

function roundCurrency(value) {
  return Number(Number(value || 0).toFixed(2));
}

export async function ensureLedgerAccounts(tx, coldStorageId) {
  for (const account of ledgerAccountDefinitions) {
    await tx.ledgerAccount.upsert({
      where: {
        coldStorageId_accountCode: {
          coldStorageId,
          accountCode: account.accountCode,
        },
      },
      update: {
        accountName: account.accountName,
        accountGroup: account.accountGroup,
        nature: account.nature,
        active: true,
      },
      create: {
        ...account,
        coldStorageId,
      },
    });
  }

  const rows = await tx.ledgerAccount.findMany({
    where: {
      coldStorageId,
      accountCode: {
        in: ledgerAccountDefinitions.map((account) => account.accountCode),
      },
    },
  });

  return new Map(rows.map((row) => [row.accountCode, row]));
}

export async function reserveVoucherNumbers(count, coldStorageId) {
  if (count <= 0) {
    return [];
  }

  return generateVoucherNumbers(count, coldStorageId);
}

export async function createVoucherRecord(tx, {
  coldStorageId,
  voucherNumber,
  voucherType,
  sourceModule,
  sourceId,
  voucherDate,
  narration,
  totalAmount,
  createdByUserId,
  status = "PENDING",
  lines,
  auditNote,
}) {
  const accountMap = await ensureLedgerAccounts(tx, coldStorageId);

  const voucher = await tx.voucher.create({
    data: {
      coldStorageId,
      voucherNumber,
      voucherType,
      sourceModule,
      sourceId: sourceId || null,
      voucherDate,
      narration: narration || null,
      totalAmount: roundCurrency(totalAmount),
      status,
      createdByUserId: createdByUserId || null,
    },
  });

  await tx.voucherLine.createMany({
    data: lines.map((line) => {
      const ledgerAccount = accountMap.get(line.accountCode);

      if (!ledgerAccount) {
        throw new Error(`Ledger account not found for ${line.accountCode}`);
      }

      return {
        voucherId: voucher.id,
        ledgerAccountId: ledgerAccount.id,
        farmerId: line.farmerId || null,
        vendorId: line.vendorId || null,
        lotId: line.lotId || null,
        debitAmount: roundCurrency(line.debitAmount),
        creditAmount: roundCurrency(line.creditAmount),
        note: line.note || null,
      };
    }),
  });

  await tx.voucherAudit.create({
    data: {
      voucherId: voucher.id,
      action: "CREATED",
      note: auditNote || narration || `Voucher ${voucherNumber} created`,
      userId: createdByUserId || null,
    },
  });

  return voucher;
}

function partyReceivableCode(partyType) {
  return partyType === "Vendor"
    ? LEDGER_ACCOUNT_CODES.VENDOR_RECEIVABLE
    : LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE;
}

function partyPayableCode(partyType) {
  return partyType === "Vendor"
    ? LEDGER_ACCOUNT_CODES.VENDOR_PAYABLE
    : LEDGER_ACCOUNT_CODES.FARMER_PAYABLE;
}

export async function postAmadVoucher(tx, {
  coldStorageId,
  voucherNumbers,
  createdByUserId,
  lot,
  rentAmount,
  loadingChargeAmount,
  loadingContractor,
  voucherDate,
}) {
  const createdVouchers = [];
  let voucherIndex = 0;

  if (rentAmount > 0) {
    createdVouchers.push(
      await createVoucherRecord(tx, {
        coldStorageId,
        voucherNumber: voucherNumbers[voucherIndex++],
        voucherType: "AMAD_RENT",
        sourceModule: "AMAD",
        sourceId: lot.id,
        voucherDate,
        narration: `Storage rent booked for Amad ${lot.amadNumber}`,
        totalAmount: rentAmount,
        createdByUserId,
        status: "PENDING",
        lines: [
          {
            accountCode: LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
            farmerId: lot.farmerId,
            lotId: lot.id,
            debitAmount: rentAmount,
            creditAmount: 0,
          },
          {
            accountCode: LEDGER_ACCOUNT_CODES.STORAGE_RENT_INCOME,
            farmerId: lot.farmerId,
            lotId: lot.id,
            debitAmount: 0,
            creditAmount: rentAmount,
          },
        ],
      })
    );
  }

  if (loadingChargeAmount > 0) {
    createdVouchers.push(
      await createVoucherRecord(tx, {
        coldStorageId,
        voucherNumber: voucherNumbers[voucherIndex++],
        voucherType: "AMAD_LOADING",
        sourceModule: "AMAD",
        sourceId: lot.id,
        voucherDate,
        narration: `${loadingContractor?.contractorService || "Loading/Unloading Labour"} charges for Amad ${lot.amadNumber}`,
        totalAmount: loadingChargeAmount,
        createdByUserId,
        status: "PENDING",
        lines: [
          {
            accountCode: LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
            farmerId: lot.farmerId,
            lotId: lot.id,
            debitAmount: loadingChargeAmount,
            creditAmount: 0,
          },
          {
            accountCode: LEDGER_ACCOUNT_CODES.CONTRACTOR_PAYABLE,
            vendorId: loadingContractor?.id || null,
            lotId: lot.id,
            debitAmount: 0,
            creditAmount: loadingChargeAmount,
          },
        ],
      })
    );
  }

  return createdVouchers;
}

export async function postNikasiVoucher(tx, {
  coldStorageId,
  voucherNumbers,
  createdByUserId,
  nikasi,
  saleAmount,
  unloadingChargeAmount,
  dispatchType,
}) {
  const createdVouchers = [];
  let voucherIndex = 0;
  const isCashDispatch = String(dispatchType || "").toLowerCase().includes("cash");

  if (saleAmount > 0) {
    createdVouchers.push(
      await createVoucherRecord(tx, {
        coldStorageId,
        voucherNumber: voucherNumbers[voucherIndex++],
        voucherType: isCashDispatch ? "NIKASI_CASH" : "NIKASI_BILL",
        sourceModule: "NIKASI",
        sourceId: nikasi.id,
        voucherDate: nikasi.createdAt,
        narration: `Sale booked against ${nikasi.nikasiNumber}`,
        totalAmount: saleAmount,
        createdByUserId,
        status: isCashDispatch ? "PAID" : "PENDING",
        lines: [
          {
            accountCode: isCashDispatch ? LEDGER_ACCOUNT_CODES.CASH : LEDGER_ACCOUNT_CODES.VENDOR_RECEIVABLE,
            vendorId: nikasi.vendorId || null,
            lotId: nikasi.lotId,
            debitAmount: saleAmount,
            creditAmount: 0,
          },
          {
            accountCode: LEDGER_ACCOUNT_CODES.FARMER_PAYABLE,
            farmerId: nikasi.farmerId,
            lotId: nikasi.lotId,
            debitAmount: 0,
            creditAmount: saleAmount,
          },
        ],
      })
    );
  }

  if (unloadingChargeAmount > 0) {
    createdVouchers.push(
      await createVoucherRecord(tx, {
        coldStorageId,
        voucherNumber: voucherNumbers[voucherIndex++],
        voucherType: "NIKASI_UNLOADING",
        sourceModule: "NIKASI",
        sourceId: nikasi.id,
        voucherDate: nikasi.createdAt,
        narration: `Loading/Unloading labour charges booked for ${nikasi.nikasiNumber}`,
        totalAmount: unloadingChargeAmount,
        createdByUserId,
        status: "PENDING",
        lines: [
          {
            accountCode: LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
            farmerId: nikasi.farmerId,
            lotId: nikasi.lotId,
            debitAmount: unloadingChargeAmount,
            creditAmount: 0,
          },
          {
            accountCode: LEDGER_ACCOUNT_CODES.CONTRACTOR_PAYABLE,
            vendorId: nikasi.unloadingContractorId || null,
            lotId: nikasi.lotId,
            debitAmount: 0,
            creditAmount: unloadingChargeAmount,
          },
        ],
      })
    );
  }

  return createdVouchers;
}

export async function postBardanaVoucher(tx, {
  coldStorageId,
  voucherNumber,
  createdByUserId,
  sourceId,
  voucherDate,
  direction,
  partyType,
  partyId,
  lotId,
  totalAmount,
  paidAmount,
  balanceAmount,
  bardanaEntryIds,
}) {
  const normalizedDirection = String(direction || "OUTWARD").toUpperCase();
  const narration = `Bardana ${normalizedDirection.toLowerCase()} posted for receipt ${sourceId}`;
  const lines = [];

  if (normalizedDirection === "PURCHASE" || normalizedDirection === "INWARD") {
    lines.push({
      accountCode: LEDGER_ACCOUNT_CODES.BARDANA_STOCK,
      debitAmount: totalAmount,
      creditAmount: 0,
      lotId,
      farmerId: partyType === "Farmer" ? partyId : null,
      vendorId: partyType === "Vendor" ? partyId : null,
    });

    if (paidAmount > 0) {
      lines.push({
        accountCode: LEDGER_ACCOUNT_CODES.CASH,
        debitAmount: 0,
        creditAmount: paidAmount,
      });
    }

    if (balanceAmount > 0) {
      lines.push({
        accountCode: partyPayableCode(partyType),
        farmerId: partyType === "Farmer" ? partyId : null,
        vendorId: partyType === "Vendor" ? partyId : null,
        debitAmount: 0,
        creditAmount: balanceAmount,
      });
    }
  } else if (normalizedDirection === "RETURN") {
    lines.push({
      accountCode: LEDGER_ACCOUNT_CODES.BARDANA_STOCK,
      debitAmount: totalAmount,
      creditAmount: 0,
      lotId,
    });
    lines.push({
      accountCode: partyReceivableCode(partyType),
      farmerId: partyType === "Farmer" ? partyId : null,
      vendorId: partyType === "Vendor" ? partyId : null,
      debitAmount: 0,
      creditAmount: totalAmount,
    });
  } else if (normalizedDirection === "TRANSFER") {
    lines.push({
      accountCode: LEDGER_ACCOUNT_CODES.BARDANA_ADJUSTMENT,
      debitAmount: totalAmount,
      creditAmount: 0,
      lotId,
    });
    lines.push({
      accountCode: LEDGER_ACCOUNT_CODES.BARDANA_STOCK,
      debitAmount: 0,
      creditAmount: totalAmount,
      lotId,
    });
  } else {
    if (paidAmount > 0) {
      lines.push({
        accountCode: LEDGER_ACCOUNT_CODES.CASH,
        debitAmount: paidAmount,
        creditAmount: 0,
      });
    }

    if (balanceAmount > 0) {
      lines.push({
        accountCode: partyReceivableCode(partyType),
        farmerId: partyType === "Farmer" ? partyId : null,
        vendorId: partyType === "Vendor" ? partyId : null,
        debitAmount: balanceAmount,
        creditAmount: 0,
      });
    }

    lines.push({
      accountCode: LEDGER_ACCOUNT_CODES.BARDANA_STOCK,
      lotId,
      debitAmount: 0,
      creditAmount: totalAmount,
    });
  }

  const voucherTypeMap = {
    PURCHASE: "BARDANA_PURCHASE",
    INWARD: "BARDANA_PURCHASE",
    RETURN: "BARDANA_RETURN",
    TRANSFER: "BARDANA_TRANSFER",
    OUTWARD: "BARDANA_ISSUE",
  };

  const voucher = await createVoucherRecord(tx, {
    coldStorageId,
    voucherNumber,
    voucherType: voucherTypeMap[normalizedDirection] || "BARDANA_ISSUE",
    sourceModule: "BARDANA",
    sourceId,
    voucherDate,
    narration,
    totalAmount,
    createdByUserId,
    status: deriveLedgerStatus(totalAmount, paidAmount),
    lines,
  });

  if (bardanaEntryIds?.length) {
    await tx.bardanaEntry.updateMany({
      where: { id: { in: bardanaEntryIds } },
      data: { voucherId: voucher.id },
    });
  }

  return voucher;
}

export async function postSaudaAdvanceVoucher(tx, {
  coldStorageId,
  voucherNumber,
  createdByUserId,
  saudaEntryId,
  farmerId,
  vendorId,
  lotId,
  advanceAmount,
  voucherDate,
  narration,
}) {
  if (!advanceAmount || advanceAmount <= 0) {
    return null;
  }

  return createVoucherRecord(tx, {
    coldStorageId,
    voucherNumber,
    voucherType: "SAUDA_ADVANCE",
    sourceModule: "SAUDA",
    sourceId: saudaEntryId,
    voucherDate,
    narration,
    totalAmount: advanceAmount,
    createdByUserId,
    lines: [
      {
        accountCode: LEDGER_ACCOUNT_CODES.CASH,
        debitAmount: advanceAmount,
        creditAmount: 0,
      },
      {
        accountCode: LEDGER_ACCOUNT_CODES.ADVANCE_FROM_VENDOR,
        vendorId,
        farmerId,
        lotId,
        debitAmount: 0,
        creditAmount: advanceAmount,
      },
    ],
  });
}

export async function postReceiptVoucher(tx, {
  coldStorageId,
  voucherNumber,
  createdByUserId,
  voucherDate,
  amount,
  farmerId,
  vendorId,
  lotId,
  reference,
  paymentMode = "Cash",
  settlementAccountCode,
  counterAccountCode,
  note,
}) {
  if (!amount || amount <= 0) {
    return null;
  }

  const partyType = vendorId ? "Vendor" : "Farmer";
  const accountCode = settlementAccountCode || partyReceivableCode(partyType);

  const payment = await tx.payment.create({
    data: {
      coldStorageId,
      farmerId: farmerId || null,
      vendorId: vendorId || null,
      direction: "INBOUND",
      status: "PAID",
      amount: roundCurrency(amount),
      paymentMode,
      reference: reference || null,
      note: note || null,
      createdByUserId: createdByUserId || null,
    },
  });

  await recordPaymentAudit(tx, {
    paymentId: payment.id,
    action: "CREATED",
    toStatus: payment.status,
    note: note || `Receipt created for ${reference || payment.id}`,
    userId: createdByUserId || null,
  });

  const voucher = await createVoucherRecord(tx, {
    coldStorageId,
    voucherNumber,
    voucherType: "RECEIPT",
    sourceModule: "RECEIPT",
    sourceId: payment.id,
    voucherDate,
    narration: note || `Receipt posted for ${reference || payment.id}`,
    totalAmount: amount,
    createdByUserId,
    status: "PAID",
    lines: [
      { accountCode: counterAccountCode || paymentModeToCounterAccountCode(paymentMode), debitAmount: amount, creditAmount: 0 },
      {
        accountCode,
        farmerId: farmerId || null,
        vendorId: vendorId || null,
        lotId: lotId || null,
        debitAmount: 0,
        creditAmount: amount,
      },
    ],
  });

  return { payment, voucher };
}

export async function postPaymentVoucher(tx, {
  coldStorageId,
  voucherNumber,
  createdByUserId,
  voucherDate,
  amount,
  farmerId,
  vendorId,
  lotId,
  reference,
  paymentMode = "Cash",
  settlementAccountCode,
  counterAccountCode,
  note,
}) {
  if (!amount || amount <= 0) {
    return null;
  }

  const partyType = vendorId ? "Vendor" : "Farmer";
  const accountCode = settlementAccountCode || partyPayableCode(partyType);

  const payment = await tx.payment.create({
    data: {
      coldStorageId,
      farmerId: farmerId || null,
      vendorId: vendorId || null,
      direction: "OUTBOUND",
      status: "PAID",
      amount: roundCurrency(amount),
      paymentMode,
      reference: reference || null,
      note: note || null,
      createdByUserId: createdByUserId || null,
    },
  });

  await recordPaymentAudit(tx, {
    paymentId: payment.id,
    action: "CREATED",
    toStatus: payment.status,
    note: note || `Payment created for ${reference || payment.id}`,
    userId: createdByUserId || null,
  });

  const voucher = await createVoucherRecord(tx, {
    coldStorageId,
    voucherNumber,
    voucherType: "PAYMENT",
    sourceModule: "PAYMENT",
    sourceId: payment.id,
    voucherDate,
    narration: note || `Payment posted for ${reference || payment.id}`,
    totalAmount: amount,
    createdByUserId,
    status: "PAID",
    lines: [
      {
        accountCode,
        farmerId: farmerId || null,
        vendorId: vendorId || null,
        lotId: lotId || null,
        debitAmount: amount,
        creditAmount: 0,
      },
      { accountCode: counterAccountCode || paymentModeToCounterAccountCode(paymentMode), debitAmount: 0, creditAmount: amount },
    ],
  });

  return { payment, voucher };
}

export async function postFarmerWithdrawalVoucher(tx, {
  coldStorageId,
  voucherNumbers,
  createdByUserId,
  nikasi,
  storageRentAmount,
  bardanaAmount = 0,
  paymentReceivedAmount,
  paymentMode,
}) {
  const created = [];
  let voucherIndex = 0;

  if (storageRentAmount > 0) {
    created.push(
      await createVoucherRecord(tx, {
        coldStorageId,
        voucherNumber: voucherNumbers[voucherIndex++],
        voucherType: "NIKASI_BILL",
        sourceModule: "NIKASI",
        sourceId: nikasi.id,
        voucherDate: nikasi.createdAt,
        narration: `Farmer withdrawal billed for ${nikasi.nikasiNumber}`,
        totalAmount: storageRentAmount,
        createdByUserId,
        status: deriveLedgerStatus(storageRentAmount, paymentReceivedAmount),
        lines: [
          {
            accountCode: LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
            farmerId: nikasi.farmerId,
            lotId: nikasi.lotId,
            debitAmount: storageRentAmount,
            creditAmount: 0,
          },
          {
            accountCode: LEDGER_ACCOUNT_CODES.STORAGE_RENT_INCOME,
            farmerId: nikasi.farmerId,
            lotId: nikasi.lotId,
            debitAmount: 0,
            creditAmount: storageRentAmount,
          },
        ],
      })
    );
  }

  if (bardanaAmount > 0) {
    created.push(
      await createVoucherRecord(tx, {
        coldStorageId,
        voucherNumber: voucherNumbers[voucherIndex++],
        voucherType: "JOURNAL",
        sourceModule: "NIKASI",
        sourceId: nikasi.id,
        voucherDate: nikasi.createdAt,
        narration: `Farmer withdrawal bardana billed for ${nikasi.nikasiNumber}`,
        totalAmount: bardanaAmount,
        createdByUserId,
        status: deriveLedgerStatus(bardanaAmount, Math.max(0, paymentReceivedAmount - storageRentAmount)),
        lines: [
          {
            accountCode: LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
            farmerId: nikasi.farmerId,
            lotId: nikasi.lotId,
            debitAmount: bardanaAmount,
            creditAmount: 0,
          },
          {
            accountCode: LEDGER_ACCOUNT_CODES.BARDANA_RECOVERY,
            farmerId: nikasi.farmerId,
            lotId: nikasi.lotId,
            debitAmount: 0,
            creditAmount: bardanaAmount,
            note: "Bardana recovery adjusted during farmer withdrawal",
          },
        ],
      })
    );
  }

  if (paymentReceivedAmount > 0) {
    const paymentResult = await postReceiptVoucher(tx, {
      coldStorageId,
      voucherNumber: voucherNumbers[voucherIndex++],
      createdByUserId,
      voucherDate: nikasi.createdAt,
      amount: paymentReceivedAmount,
      farmerId: nikasi.farmerId,
      lotId: nikasi.lotId,
      reference: nikasi.nikasiNumber,
      paymentMode,
      settlementAccountCode: LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
      counterAccountCode: paymentModeToCounterAccountCode(paymentMode),
      note: `Farmer withdrawal receipt for ${nikasi.nikasiNumber}`,
    });

    if (paymentResult?.voucher) {
      created.push(paymentResult.voucher);
    }
  }

  return created;
}

export async function postSaudaSettlementAdjustmentVoucher(tx, {
  coldStorageId,
  voucherNumber,
  createdByUserId,
  voucherDate,
  saudaEntry,
  rentDeducted,
  bardanaDeducted,
  loanDeducted,
}) {
  const rentAndBardana = roundCurrency(rentDeducted + bardanaDeducted);
  const totalDeductions = roundCurrency(rentAndBardana + loanDeducted);

  if (totalDeductions <= 0) {
    return null;
  }

  const lines = [
    {
      accountCode: LEDGER_ACCOUNT_CODES.FARMER_PAYABLE,
      farmerId: saudaEntry.farmerId,
      lotId: saudaEntry.lotId,
      debitAmount: totalDeductions,
      creditAmount: 0,
    },
  ];

  if (rentAndBardana > 0) {
    lines.push({
      accountCode: LEDGER_ACCOUNT_CODES.FARMER_RECEIVABLE,
      farmerId: saudaEntry.farmerId,
      lotId: saudaEntry.lotId,
      debitAmount: 0,
      creditAmount: rentAndBardana,
    });
  }

  if (loanDeducted > 0) {
    lines.push({
      accountCode: LEDGER_ACCOUNT_CODES.LOAN_RECEIVABLE,
      farmerId: saudaEntry.farmerId,
      lotId: saudaEntry.lotId,
      debitAmount: 0,
      creditAmount: loanDeducted,
      note: "Loan deduction posted to loan receivable until loan module is implemented",
    });
  }

  return createVoucherRecord(tx, {
    coldStorageId,
    voucherNumber,
    voucherType: "JOURNAL",
    sourceModule: "SAUDA",
    sourceId: saudaEntry.id,
    voucherDate,
    narration: `Settlement deductions applied for ${saudaEntry.saudaNumber}`,
    totalAmount: totalDeductions,
    createdByUserId,
    status: "PAID",
    lines,
    auditNote: `Settlement deductions applied for ${saudaEntry.saudaNumber}`,
  });
}

/**
 * Reverse all SAUDA_ADVANCE vouchers for a cancelled sauda.
 * Creates a JOURNAL reversal (swapped debit/credit) per original voucher,
 * then marks the original voucher CANCELLED.
 */
export async function reverseSaudaAdvanceVouchers(tx, {
  coldStorageId,
  saudaEntryId,
  saudaNumber,
  voucherNumbers,
  createdByUserId,
}) {
  const advanceVouchers = await tx.voucher.findMany({
    where: {
      coldStorageId,
      sourceModule: "SAUDA",
      sourceId: saudaEntryId,
      voucherType: "SAUDA_ADVANCE",
      status: { not: "CANCELLED" },
    },
    include: {
      lines: {
        include: { ledgerAccount: true },
      },
    },
  });

  if (advanceVouchers.length === 0) return [];

  const created = [];
  let voucherIndex = 0;

  for (const voucher of advanceVouchers) {
    if (Number(voucher.totalAmount || 0) <= 0) continue;

    const reversal = await createVoucherRecord(tx, {
      coldStorageId,
      voucherNumber: voucherNumbers[voucherIndex++],
      voucherType: "JOURNAL",
      sourceModule: "SAUDA",
      sourceId: saudaEntryId,
      voucherDate: new Date(),
      narration: `Advance reversal for cancelled Sauda ${saudaNumber}`,
      totalAmount: Number(voucher.totalAmount),
      createdByUserId,
      status: "PAID",
      lines: voucher.lines.map((line) => ({
        accountCode: line.ledgerAccount.accountCode,
        farmerId: line.farmerId || null,
        vendorId: line.vendorId || null,
        lotId: line.lotId || null,
        // swap debit ↔ credit to reverse the original entry
        debitAmount: Number(line.creditAmount || 0),
        creditAmount: Number(line.debitAmount || 0),
      })),
      auditNote: `Advance reversal for cancelled Sauda ${saudaNumber}`,
    });

    await tx.voucher.update({
      where: { id: voucher.id },
      data: { status: "CANCELLED" },
    });

    await tx.voucherAudit.create({
      data: {
        voucherId: voucher.id,
        action: "CANCELLED",
        note: `Voided on Sauda cancellation – ${saudaNumber}`,
        userId: createdByUserId || null,
      },
    });

    created.push(reversal);
  }

  return created;
}

/**
 * Sync the status of AMAD and NIKASI vouchers for a lot based on the current
 * state of their related billing entries.  Call this after any billing-entry
 * allocation (e.g. inside a settlement transaction) so voucher statuses stay
 * up to date instead of staying PENDING forever.
 */
export async function syncVoucherStatusForLot(tx, { coldStorageId, lotId }) {
  const billingEntries = await tx.billingEntry.findMany({
    where: { lotId, coldStorageId },
    select: {
      chargeType: true,
      farmerId: true,
      nikasiId: true,
      amount: true,
      paidAmount: true,
    },
  });

  if (billingEntries.length === 0) return;

  // AMAD_RENT vouchers: matched by RENT entries that have no nikasiId
  const amadRentEntries = billingEntries.filter((e) => e.chargeType === "RENT" && !e.nikasiId);
  if (amadRentEntries.length > 0) {
    const total = amadRentEntries.reduce((s, e) => s + Number(e.amount || 0), 0);
    const paid = amadRentEntries.reduce((s, e) => s + Number(e.paidAmount || 0), 0);
    await tx.voucher.updateMany({
      where: { coldStorageId, sourceModule: "AMAD", sourceId: lotId, voucherType: "AMAD_RENT" },
      data: { status: deriveLedgerStatus(total, paid) },
    });
  }

  // AMAD_LOADING vouchers: farmer-side LOADING entries with no nikasiId
  const amadLoadingEntries = billingEntries.filter((e) => e.chargeType === "LOADING" && !e.nikasiId && e.farmerId);
  if (amadLoadingEntries.length > 0) {
    const total = amadLoadingEntries.reduce((s, e) => s + Number(e.amount || 0), 0);
    const paid = amadLoadingEntries.reduce((s, e) => s + Number(e.paidAmount || 0), 0);
    await tx.voucher.updateMany({
      where: { coldStorageId, sourceModule: "AMAD", sourceId: lotId, voucherType: "AMAD_LOADING" },
      data: { status: deriveLedgerStatus(total, paid) },
    });
  }

  // Nikasi-linked vouchers grouped by nikasiId
  const nikasiEntries = billingEntries.filter((e) => e.nikasiId);
  const nikasiIds = [...new Set(nikasiEntries.map((e) => e.nikasiId))];

  for (const nikasiId of nikasiIds) {
    const forNikasi = nikasiEntries.filter((e) => e.nikasiId === nikasiId);

    // NIKASI_BILL: RENT entries from farmer-withdrawal nikasi
    const rentEntries = forNikasi.filter((e) => e.chargeType === "RENT");
    if (rentEntries.length > 0) {
      const total = rentEntries.reduce((s, e) => s + Number(e.amount || 0), 0);
      const paid = rentEntries.reduce((s, e) => s + Number(e.paidAmount || 0), 0);
      await tx.voucher.updateMany({
        where: { coldStorageId, sourceModule: "NIKASI", sourceId: nikasiId, voucherType: "NIKASI_BILL" },
        data: { status: deriveLedgerStatus(total, paid) },
      });
    }

    // NIKASI_UNLOADING: farmer-side UNLOADING entries
    const unloadingEntries = forNikasi.filter((e) => e.chargeType === "UNLOADING" && e.farmerId);
    if (unloadingEntries.length > 0) {
      const total = unloadingEntries.reduce((s, e) => s + Number(e.amount || 0), 0);
      const paid = unloadingEntries.reduce((s, e) => s + Number(e.paidAmount || 0), 0);
      await tx.voucher.updateMany({
        where: { coldStorageId, sourceModule: "NIKASI", sourceId: nikasiId, voucherType: "NIKASI_UNLOADING" },
        data: { status: deriveLedgerStatus(total, paid) },
      });
    }
  }
}