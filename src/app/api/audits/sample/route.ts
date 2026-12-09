import { NextResponse } from "next/server";
import {
  attachWorkspaceCookie,
  resolveOrCreateWorkspace,
} from "@/lib/auth/workspace";
import {
  createAuditRun,
  listAuditRuns,
  recordFunnelEvent,
} from "@/lib/db/repositories";
import {
  SAMPLE_INVOICE,
  SAMPLE_PO_LINES,
  SAMPLE_RECEIVING_LINES,
} from "@/lib/audit/sample-data";
import { reconcileSupplierAudit } from "@/lib/audit/reconcile";

export async function POST() {
  try {
    const { workspace, isNew } = await resolveOrCreateWorkspace();
    const existing = (await listAuditRuns(workspace.id)).find((r) => r.isSample);

    if (existing) {
      const res = NextResponse.json({ run: existing, alreadyLoaded: true });
      if (isNew) attachWorkspaceCookie(res, workspace.id);
      return res;
    }

    const reconciled = reconcileSupplierAudit({
      poLines: SAMPLE_PO_LINES,
      receivingLines: SAMPLE_RECEIVING_LINES,
      invoice: SAMPLE_INVOICE,
      options: {
        toleranceDollars: workspace.toleranceDollars,
        tolerancePercent: workspace.tolerancePercent,
      },
    });

    const created = await createAuditRun({
      workspaceId: workspace.id,
      isSample: true,
      matchMode: reconciled.matchMode,
      supplierName: SAMPLE_INVOICE.supplierName,
      supplierEmail: SAMPLE_INVOICE.supplierEmail ?? null,
      poNumber: SAMPLE_INVOICE.poNumber,
      invoiceNumber: SAMPLE_INVOICE.invoiceNumber,
      invoiceDate: SAMPLE_INVOICE.invoiceDate,
      currency: SAMPLE_INVOICE.currency,
      totalPoAmount: reconciled.totalPoAmount,
      totalInvoicedAmount: reconciled.totalInvoicedAmount,
      totalOverchargeAmount: reconciled.totalOverchargeAmount,
      status: reconciled.status,
      poLines: SAMPLE_PO_LINES,
      receivingLines: SAMPLE_RECEIVING_LINES,
      parsedInvoice: SAMPLE_INVOICE,
      mathWarnings: SAMPLE_INVOICE.mathWarnings,
      unlocked: true,
      discrepancies: reconciled.discrepancies,
    });

    await recordFunnelEvent({
      workspaceId: workspace.id,
      eventType: "sample_run",
      valueDollars: created.totalOverchargeAmount,
      metadata: { auditRunId: created.id },
    });

    const res = NextResponse.json({ run: created, alreadyLoaded: false });
    if (isNew) attachWorkspaceCookie(res, workspace.id);
    return res;
  } catch (err) {
    console.error("[POST /api/audits/sample]", err);
    return NextResponse.json(
      { error: "Failed to load sample audit" },
      { status: 500 }
    );
  }
}
