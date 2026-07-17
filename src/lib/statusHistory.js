export async function recordPaymentAudit(tx, {
  paymentId,
  action,
  fromStatus,
  toStatus,
  note,
  userId,
}) {
  if (!paymentId) {
    return null;
  }

  return tx.paymentAudit.create({
    data: {
      paymentId,
      action,
      fromStatus: fromStatus || null,
      toStatus: toStatus || null,
      note: note || null,
      userId: userId || null,
    },
  });
}

export async function recordSaudaAudit(tx, {
  saudaEntryId,
  action,
  fromStatus,
  toStatus,
  fromSettlementStatus,
  toSettlementStatus,
  note,
  userId,
}) {
  if (!saudaEntryId) {
    return null;
  }

  return tx.saudaAudit.create({
    data: {
      saudaEntryId,
      action,
      fromStatus: fromStatus || null,
      toStatus: toStatus || null,
      fromSettlementStatus: fromSettlementStatus || null,
      toSettlementStatus: toSettlementStatus || null,
      note: note || null,
      userId: userId || null,
    },
  });
}