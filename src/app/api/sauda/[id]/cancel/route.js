import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { reverseSaudaAdvanceVouchers, reserveVoucherNumbers } from "@/lib/voucherPosting";
import { recordSaudaAudit } from "@/lib/statusHistory";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";

export async function POST(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  const { id } = await params;

  try {
  const sauda = await prisma.saudaEntry.findFirst({ where: { id, coldStorageId } });

  if (!sauda) {
    return NextResponse.json({ error: "Sauda not found" }, { status: 404 });
  }

  if (sauda.cancelLockedAt || Number(sauda.dispatchedPackets || 0) > 0) {
    return NextResponse.json({ error: "Sauda cannot be cancelled after Nikasi has started." }, { status: 400 });
  }

  // Count outstanding advance vouchers so we can reserve reversal numbers before the transaction
  const advanceVoucherCount = await prisma.voucher.count({
    where: {
      coldStorageId,
      sourceModule: "SAUDA",
      sourceId: id,
      voucherType: "SAUDA_ADVANCE",
      status: { not: "CANCELLED" },
    },
  });

  const reversalNumbers = await reserveVoucherNumbers(advanceVoucherCount, coldStorageId);

  const updated = await prisma.$transaction(async (tx) => {
    // Re-check state inside transaction to prevent TOCTOU race
    const fresh = await tx.saudaEntry.findFirst({ where: { id, coldStorageId } });
    if (fresh.cancelLockedAt || Number(fresh.dispatchedPackets || 0) > 0) {
      throw new Error("Sauda cannot be cancelled after Nikasi has started.");
    }

    const next = await tx.saudaEntry.update({
      where: { id },
      data: {
        status: "CANCELLED",
        settlementStatus: "CANCELLED",
      },
    });

    // Reverse any advance vouchers so Cash and Advance From Vendor accounts stay correct
    await reverseSaudaAdvanceVouchers(tx, {
      coldStorageId,
      saudaEntryId: id,
      saudaNumber: sauda.saudaNumber,
      voucherNumbers: reversalNumbers,
      createdByUserId: session.user.id,
    });

    await recordSaudaAudit(tx, {
      saudaEntryId: id,
      action: "CANCELLED",
      fromStatus: sauda.status,
      toStatus: next.status,
      fromSettlementStatus: sauda.settlementStatus,
      toSettlementStatus: next.settlementStatus,
      note: `Sauda ${sauda.saudaNumber} cancelled`,
      userId: session.user.id,
    });

    return next;
  });

  return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}