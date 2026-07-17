import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { loadVoucherReferenceMaps, shapeVoucher } from "@/lib/voucherView";

function buildFacilityAddress(facility) {
  if (!facility) {
    return "";
  }

  return [
    facility.buildingName,
    facility.landmark,
    facility.villageTown,
    facility.district,
    facility.state,
    facility.pinCode,
  ]
    .filter(Boolean)
    .join(", ");
}

export async function GET(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const { id } = await params;

  const [voucher, facility] = await Promise.all([
    prisma.voucher.findFirst({
      where: { id, coldStorageId },
      include: {
        lines: {
          orderBy: { createdAt: "asc" },
          include: {
            ledgerAccount: true,
          },
        },
        audits: {
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    prisma.facilitySetting.findUnique({ where: { coldStorageId } }),
  ]);

  if (!voucher) {
    return NextResponse.json({ error: "Voucher not found" }, { status: 404 });
  }

  // Fetch linked payment details if applicable to retrieve paymentMode
  let payment = null;
  if (voucher.sourceId && ["RECEIPT", "PAYMENT"].includes(voucher.sourceModule)) {
    payment = await prisma.payment.findFirst({
      where: { id: voucher.sourceId, coldStorageId }
    });
  }

  const maps = await loadVoucherReferenceMaps({ vouchers: [voucher] });
  const shaped = shapeVoucher(voucher, maps);

  return NextResponse.json({
    voucher: {
      ...shaped,
      paymentMode: payment?.paymentMode || null,
      paymentReference: payment?.reference || null,
    },
    facility: facility
      ? {
          name: facility.name,
          address: buildFacilityAddress(facility) || facility.location || "",
          phone: facility.mobileNumber || "",
          email: facility.email || "",
          owner: facility.owner || "",
        }
      : null,
  });
}

export async function POST(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const { id } = await params;
  const body = await request.json();
  const { action, reason } = body; // action: "request_reversal" or "approve_reversal"

  const voucher = await prisma.voucher.findFirst({
    where: { id, coldStorageId },
  });

  if (!voucher) {
    return NextResponse.json({ error: "Voucher not found" }, { status: 404 });
  }

  const isOwnerOrAdmin = ["ADMIN", "COMPANY_ADMIN"].includes(session.user.role);

  if (action === "request_reversal") {
    // Audit reversal request
    await prisma.voucherAudit.create({
      data: {
        voucherId: id,
        action: "REVERSAL_REQUESTED",
        note: reason || "Reversal requested by user",
        userId: session.user.id,
      },
    });

    await prisma.voucher.update({
      where: { id },
      data: { status: "PENDING" }, // Set to pending approval
    });

    return NextResponse.json({ success: true, message: "Reversal requested successfully" });
  }

  if (action === "approve_reversal") {
    if (!isOwnerOrAdmin) {
      return NextResponse.json({ error: "Only Admin/Owners can approve reversals" }, { status: 403 });
    }

    // Set status to cancelled / reversed
    await prisma.$transaction([
      prisma.voucher.update({
        where: { id },
        data: { status: "CANCELLED" },
      }),
      prisma.voucherAudit.create({
        data: {
          voucherId: id,
          action: "REVERSAL_APPROVED",
          note: reason || "Reversal approved by admin",
          userId: session.user.id,
        },
      }),
    ]);

    return NextResponse.json({ success: true, message: "Reversal approved successfully" });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}