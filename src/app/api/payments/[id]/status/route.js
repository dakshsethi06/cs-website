import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { recordPaymentAudit } from "@/lib/statusHistory";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";

const paymentStatusSchema = z.object({
  status: z.enum(["PENDING", "PARTIAL", "PAID", "CANCELLED"]),
});

const validTransitions = {
  PENDING: new Set(["PARTIAL", "PAID", "CANCELLED"]),
  PARTIAL: new Set(["PAID", "CANCELLED"]),
  PAID: new Set([]),
  CANCELLED: new Set([]),
};

export async function PUT(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  const { id } = await params;

  try {
    const body = paymentStatusSchema.parse(await request.json());
    const payment = await prisma.payment.findFirst({ where: { id, coldStorageId } });

    if (!payment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    if (payment.status === body.status) {
      return NextResponse.json(payment);
    }

    if (!validTransitions[payment.status]?.has(body.status)) {
      return NextResponse.json(
        { error: `Invalid payment status transition from ${payment.status} to ${body.status}.` },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Re-check payment state inside transaction to prevent TOCTOU race
      const fresh = await tx.payment.findFirst({ where: { id, coldStorageId } });
      if (fresh.status !== payment.status) {
        throw new Error(`Payment status has changed concurrently. Please refresh and try again.`);
      }
      if (!validTransitions[fresh.status]?.has(body.status)) {
        throw new Error(`Invalid payment status transition from ${fresh.status} to ${body.status}.`);
      }

      const next = await tx.payment.update({
        where: { id },
        data: { status: body.status },
      });

      await recordPaymentAudit(tx, {
        paymentId: payment.id,
        action: "STATUS_UPDATED",
        fromStatus: payment.status,
        toStatus: next.status,
        note: `Payment status changed from ${payment.status} to ${next.status}`,
        userId: session.user.id,
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}