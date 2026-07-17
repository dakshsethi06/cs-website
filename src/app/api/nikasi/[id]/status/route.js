import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";

const nikasiStatusSchema = z.object({
  status: z.enum(["CREATED", "DISPATCHED"]),
});

const validTransitions = {
  CREATED: new Set(["DISPATCHED"]),
  DISPATCHED: new Set(["CREATED"]),
};

export async function PUT(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  const { id } = await params;

  try {
    const body = nikasiStatusSchema.parse(await request.json());
    const nikasi = await prisma.nikasiTransaction.findFirst({
      where: { id, coldStorageId },
    });

    if (!nikasi) {
      return NextResponse.json({ error: "Nikasi not found" }, { status: 404 });
    }

    if (nikasi.status === "CANCELLED") {
      return NextResponse.json({ error: "Cancelled Nikasi status cannot be updated." }, { status: 400 });
    }

    if (nikasi.status === body.status) {
      return NextResponse.json(nikasi);
    }

    if (!validTransitions[nikasi.status]?.has(body.status)) {
      return NextResponse.json(
        { error: `Invalid Nikasi status transition from ${nikasi.status} to ${body.status}.` },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const fresh = await tx.nikasiTransaction.findFirst({ where: { id, coldStorageId } });
      if (!fresh) {
        throw new Error("Nikasi not found");
      }

      if (fresh.status === "CANCELLED") {
        throw new Error("Cancelled Nikasi status cannot be updated.");
      }

      if (!validTransitions[fresh.status]?.has(body.status)) {
        throw new Error(`Invalid Nikasi status transition from ${fresh.status} to ${body.status}.`);
      }

      return tx.nikasiTransaction.update({
        where: { id },
        data: { status: body.status },
      });
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
