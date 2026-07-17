import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";

export async function GET(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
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

  const [saudas, nikasiList, billingEntries] = await Promise.all([
    prisma.saudaEntry.findMany({
      where: { lotId, coldStorageId, status: { not: "CANCELLED" } },
      include: {
        vendor: { select: { id: true, name: true, vendorCode: true } },
        settlements: {
          select: {
            vendorAmountReceived: true,
            netAmountTransferredToFarmer: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.nikasiTransaction.findMany({
      where: { lotId, coldStorageId, status: { not: "CANCELLED" } },
      include: {
        vendor: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.billingEntry.findMany({
      where: { lotId, coldStorageId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        createdAt: true,
        invoiceNumber: true,
        amount: true,
        paidAmount: true,
        chargeType: true,
        status: true,
        description: true,
      },
    }),
  ]);

  // Load vendor payments (inbound payments linked to saudas for this lot)
  const saudaNumbers = saudas.map((s) => s.saudaNumber).filter(Boolean);
  const vendorPayments = saudaNumbers.length > 0
    ? await prisma.payment.findMany({
        where: {
          coldStorageId,
          direction: "INBOUND",
          status: { not: "CANCELLED" },
          reference: { in: saudaNumbers },
        },
        select: {
          id: true,
          createdAt: true,
          amount: true,
          reference: true,
          note: true,
          paymentMode: true,
          vendor: { select: { id: true, name: true, vendorCode: true } },
        },
        orderBy: { createdAt: "asc" },
      })
    : [];

  // ── Compute Vendor Summary (per sauda) ──────────────────────────
  const vendorSummaries = saudas.map((sauda) => {
    // Sum across ALL settlement runs, not just the latest
    const totalPaid = sauda.settlements?.length > 0
      ? sauda.settlements.reduce((sum, s) => sum + Number(s.vendorAmountReceived || 0), 0)
      : Number(sauda.grossAmount) - Number(sauda.dueAmount);

    return {
      saudaId: sauda.id,
      saudaNumber: sauda.saudaNumber,
      vendor: sauda.vendor
        ? { id: sauda.vendor.id, name: sauda.vendor.name, code: sauda.vendor.vendorCode }
        : null,
      packets: sauda.packets,
      weightQtl: Number(sauda.weightQtl),
      ratePerQtl: Number(sauda.ratePerQtl),
      purchaseValue: Number(sauda.grossAmount),
      advancePaid: Number(sauda.advanceAmount),
      remainingDue: Number(sauda.dueAmount),
      totalPaidToDate: totalPaid,
      settlementStatus: sauda.settlementStatus,
      status: sauda.status,
    };
  });

  // ── Compute Storage Earnings ─────────────────────────────────────
  // Storage rent = BillingEntry with chargeType RENT (created at dispatch time based on packets)
  const storageRentTotal = billingEntries
    .filter((b) => b.chargeType === "RENT")
    .reduce((sum, b) => sum + Number(b.amount || 0), 0);

  // Loading/Unloading charges
  const loadingUnloadingTotal = billingEntries
    .filter((b) => b.chargeType === "LOADING" || b.chargeType === "UNLOADING")
    .reduce((sum, b) => sum + Number(b.amount || 0), 0);

  // Other charges = everything that is not RENT, LOADING, UNLOADING, or BARDANA
  const otherChargesTotal = billingEntries
    .filter((b) => b.chargeType !== "RENT" && b.chargeType !== "LOADING" && b.chargeType !== "UNLOADING" && b.chargeType !== "BARDANA")
    .reduce((sum, b) => sum + Number(b.amount || 0), 0);

  // Collected = advance received by cold storage (advanceSettledIn=COLD_STORAGE) + billing paid amounts
  const advanceToStorage = saudas
    .filter((s) => s.advanceSettledIn === "COLD_STORAGE")
    .reduce((sum, s) => sum + Number(s.advanceAmount || 0), 0);

  const billingPaidTotal = billingEntries.reduce((sum, b) => sum + Number(b.paidAmount || 0), 0);

  // Vendor payments received (from payment table, not settlements)
  const vendorPaymentsReceived = vendorPayments.reduce(
    (sum, p) => sum + Number(p.amount || 0), 0
  );

  const storagePaidTotal = advanceToStorage + billingPaidTotal;

  // ── Compute Farmer Settlement ────────────────────────────────────
  const totalSaleValue = saudas.reduce((sum, s) => sum + Number(s.grossAmount), 0);

  // Advance received = advance settled in FARMER account
  const advanceReceivedByFarmer = saudas
    .filter((s) => s.advanceSettledIn === "FARMER")
    .reduce((sum, s) => sum + Number(s.advanceAmount || 0), 0);

  const totalDeductions = advanceReceivedByFarmer + storageRentTotal + loadingUnloadingTotal + otherChargesTotal;

  // From settlement records — sum net transferred amounts across ALL settlement runs
  const settledSaudas = saudas.filter((s) => s.settlements?.length > 0);
  const farmerNetPaid = settledSaudas.reduce((sum, s) => {
    return sum + s.settlements.reduce((sSum, settlement) => {
      return sSum + Number(settlement.netAmountTransferredToFarmer || 0);
    }, 0);
  }, 0);

  const farmerNetPayable = totalSaleValue - totalDeductions;
  const farmerRemaining = farmerNetPayable - farmerNetPaid;

  // ── Build transaction timeline ───────────────────────────────────
  const transactions = [
    // Amad entry
    {
      id: `amad-${lot.id}`,
      type: "AMAD",
      label: "Storage Entry",
      date: lot.amadDate,
      number: lot.amadNumber,
      packets: lot.packets,
      weightQtl: Number(lot.weightQtl),
      amount: null,
      party: lot.farmer ? { name: lot.farmer.name, code: lot.farmer.accountNumber } : null,
      status: lot.status,
      note: lot.remarkEnglish || null,
    },
    // Saudas
    ...saudas.map((s) => ({
      id: `sauda-${s.id}`,
      type: "SAUDA",
      label: "Sale Deal",
      date: s.createdAt,
      number: s.saudaNumber,
      packets: s.packets,
      weightQtl: Number(s.weightQtl),
      amount: Number(s.grossAmount),
      party: s.vendor ? { name: s.vendor.name, code: s.vendor.vendorCode } : null,
      status: s.status,
      note: `₹${Number(s.ratePerQtl).toFixed(0)}/Qtl`,
    })),
    // Nikasi dispatches
    ...nikasiList.map((n) => ({
      id: `nikasi-${n.id}`,
      type: "NIKASI",
      label: "Dispatch",
      date: n.createdAt,
      number: n.nikasiNumber,
      packets: n.packetsDispatched,
      weightQtl: Number(n.weightQtl),
      amount: Number(n.totalBillAmount),
      party: n.vendor ? { name: n.vendor.name } : { name: n.dispatchTo },
      status: n.status,
      note: n.dispatchType,
    })),
    // Billing entries
    ...billingEntries.map((b) => ({
      id: `bill-${b.id}`,
      type: "CHARGE",
      label: b.chargeType === "RENT" ? "Storage Rent" : "Other Charge",
      date: b.createdAt,
      number: b.invoiceNumber || "-",
      packets: null,
      weightQtl: null,
      amount: Number(b.amount),
      party: null,
      status: b.status,
      note: b.description,
    })),
    // Vendor payments (from payment table)
    ...vendorPayments.map((p) => ({
      id: `payment-${p.id}`,
      type: "PAYMENT",
      label: "Vendor Payment",
      date: p.createdAt,
      number: p.reference || "-",
      packets: null,
      weightQtl: null,
      amount: Number(p.amount || 0),
      party: p.vendor ? { name: p.vendor.name, code: p.vendor.vendorCode } : null,
      status: "RECEIVED",
      note: p.note || `Payment via ${p.paymentMode || "Cash"}`,
    })),
  ].sort((a, b) => new Date(a.date) - new Date(b.date));

  return NextResponse.json({
    lot: {
      id: lot.id,
      amadNumber: lot.amadNumber,
      commodity: lot.commodity,
      variety: lot.kism || "-",
      packets: lot.packets,
      weightQtl: Number(lot.weightQtl),
      room: lot.room?.name || "-",
      rack: lot.rack?.code || lot.manualRackCode || "-",
      status: lot.status,
      amadDate: lot.amadDate,
      farmer: lot.farmer
        ? { id: lot.farmer.id, name: lot.farmer.name, code: lot.farmer.accountNumber }
        : null,
    },
    farmerSettlement: {
      totalSaleValue,
      advanceReceived: advanceReceivedByFarmer,
      storageRent: storageRentTotal,
      loadingUnloadingCharges: loadingUnloadingTotal,
      otherCharges: otherChargesTotal,
      totalDeductions,
      netPayable: farmerNetPayable,
      paid: farmerNetPaid,
      remaining: farmerRemaining,
    },
    vendorSummaries,
    storageEarnings: {
      storageRent: storageRentTotal,
      otherCharges: loadingUnloadingTotal + otherChargesTotal,
      totalIncome: storageRentTotal + loadingUnloadingTotal + otherChargesTotal,
      collected: vendorPaymentsReceived,
      paidToFarmer: farmerNetPaid,
      outstanding: storageRentTotal + loadingUnloadingTotal + otherChargesTotal - storagePaidTotal,
    },
    transactions,
  });
}
