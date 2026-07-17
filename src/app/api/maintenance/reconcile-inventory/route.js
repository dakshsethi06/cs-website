import { NextResponse } from "next/server";
import { withAuth } from "@/lib/apiAuth";
import { generateInventoryHealthReport, reconcileInventoryCounters } from "@/lib/inventoryReconciliation";
import { handleApiError } from "@/lib/apiError";

export async function POST(request) {
  const { coldStorageId, denied } = await withAuth(request, ["ADMIN"]);
  if (denied) return denied;
  
  try {
    const body = await request.json().catch(() => ({}));
    const dryRun = body.dryRun !== undefined ? Boolean(body.dryRun) : true;
    const targetColdStorageId = body.coldStorageId || coldStorageId;

    if (!targetColdStorageId) {
      return NextResponse.json({ error: "coldStorageId is required" }, { status: 400 });
    }

    // Provide a pre-run report
    const report = await generateInventoryHealthReport(targetColdStorageId);

    if (dryRun) {
      return NextResponse.json({ dryRun: true, report }, { status: 200 });
    }

    // Perform reconciliation (potentially long-running)
    const result = await reconcileInventoryCounters(targetColdStorageId);

    return NextResponse.json({ dryRun: false, report, result }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
