import { NextRequest, NextResponse } from "next/server";
import {
  attachWorkspaceCookie,
  resolveOrCreateWorkspace,
} from "@/lib/auth/workspace";
import {
  applyPaywallProjection,
  createAuditRun,
  findDuplicateInvoiceRun,
  isWorkspacePaid,
  recordFunnelEvent,
  updateWorkspaceSettings,
} from "@/lib/db/repositories";
import {
  ColumnMapping,
  parseInvoiceSpreadsheet,
  parsePoSpreadsheet,
  parseReceivingSpreadsheet,
} from "@/lib/audit/sheet-parser";
import { extractPdfInvoice } from "@/lib/audit/pdf-extractor";
import { reconcileSupplierAudit } from "@/lib/audit/reconcile";
import { dispatchInstantAuditAlerts } from "@/lib/alerts/dispatcher";

function parseJsonMapping(raw: FormDataEntryValue | null): ColumnMapping | undefined {
  if (!raw || typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    return JSON.parse(raw) as ColumnMapping;
  } catch {
    return undefined;
  }
}

export async function POST(req: NextRequest) {
  try {
    const { workspace, isNew } = await resolveOrCreateWorkspace();
    const paid = isWorkspacePaid(workspace);

    // Enforce "Aha-Then-Pay": free workspaces get 1 real audit teaser; 2nd requires Stripe upgrade
    if (!paid && workspace.freeAuditsUsed >= 1) {
      const res = NextResponse.json(
        {
          error: "Free audit limit reached",
          code: "PAYWALL_REQUIRED",
          message:
            "You've used your 1 free real audit. Upgrade to Founding Operator ($49/mo or $299/yr) for unlimited audits, Dispute Proof Packets, Clean AP CSV exports, and automated alerts.",
        },
        { status: 402 }
      );
      if (isNew) attachWorkspaceCookie(res, workspace.id);
      return res;
    }

    const formData = await req.formData();
    const poFile = formData.get("poFile") as File | null;
    const receivingFile = formData.get("receivingFile") as File | null;
    const invoiceFile = formData.get("invoiceFile") as File | null;

    if (!poFile || !invoiceFile) {
      return NextResponse.json(
        {
          error:
            "Please upload at least a Purchase Order (CSV/XLSX) and a Supplier Invoice (PDF/CSV/XLSX).",
        },
        { status: 400 }
      );
    }

    const poMapping = parseJsonMapping(formData.get("poMapping"));
    const receivingMapping = parseJsonMapping(formData.get("receivingMapping"));
    const invoiceMapping = parseJsonMapping(formData.get("invoiceMapping"));

    const poBuf = Buffer.from(await poFile.arrayBuffer());
    const poParsed = parsePoSpreadsheet(poBuf, poMapping);
    if (poParsed.lines.length === 0) {
      return NextResponse.json(
        {
          error:
            "Could not extract any SKU line items from the PO file. Check column mapping (SKU, Qty, Unit Cost).",
        },
        { status: 400 }
      );
    }

    const receivingLines = receivingFile
      ? parseReceivingSpreadsheet(
          Buffer.from(await receivingFile.arrayBuffer()),
          receivingMapping
        ).lines
      : [];

    const invBuf = Buffer.from(await invoiceFile.arrayBuffer());
    const isPdf =
      invoiceFile.name.toLowerCase().endsWith(".pdf") ||
      invoiceFile.type === "application/pdf";

    const parsedInvoice = isPdf
      ? await extractPdfInvoice(invBuf, invoiceFile.name)
      : parseInvoiceSpreadsheet(invBuf, invoiceFile.name, invoiceMapping);

    if (!parsedInvoice.poNumber && poParsed.poNumber) {
      parsedInvoice.poNumber = poParsed.poNumber;
    }
    if (
      (!parsedInvoice.supplierName ||
        parsedInvoice.supplierName === "Unknown Supplier") &&
      poParsed.supplierName
    ) {
      parsedInvoice.supplierName = poParsed.supplierName;
    }

    const dup = await findDuplicateInvoiceRun(
      workspace.id,
      parsedInvoice.invoiceNumber,
      parsedInvoice.supplierName
    );

    const reconciled = reconcileSupplierAudit({
      poLines: poParsed.lines,
      receivingLines,
      invoice: parsedInvoice,
      options: {
        toleranceDollars: workspace.toleranceDollars,
        tolerancePercent: workspace.tolerancePercent,
        duplicateOf: dup
          ? {
              auditRunId: dup.id,
              invoiceNumber: dup.invoiceNumber,
              createdAt: dup.createdAt,
            }
          : null,
      },
    });

    const created = await createAuditRun({
      workspaceId: workspace.id,
      isSample: false,
      matchMode: reconciled.matchMode,
      supplierName: parsedInvoice.supplierName,
      supplierEmail: parsedInvoice.supplierEmail ?? null,
      poNumber: parsedInvoice.poNumber || poParsed.poNumber,
      invoiceNumber: parsedInvoice.invoiceNumber,
      invoiceDate: parsedInvoice.invoiceDate,
      currency: parsedInvoice.currency || "USD",
      totalPoAmount: reconciled.totalPoAmount,
      totalInvoicedAmount: reconciled.totalInvoicedAmount,
      totalOverchargeAmount: reconciled.totalOverchargeAmount,
      status: reconciled.status,
      poLines: poParsed.lines,
      receivingLines,
      parsedInvoice,
      mathWarnings: parsedInvoice.mathWarnings,
      unlocked: paid,
      discrepancies: reconciled.discrepancies,
    });

    const updatedWorkspace = !paid
      ? await updateWorkspaceSettings(workspace.id, {
          freeAuditsUsed: workspace.freeAuditsUsed + 1,
        })
      : workspace;

    await recordFunnelEvent({
      workspaceId: workspace.id,
      eventType: "real_upload",
      valueDollars: created.totalOverchargeAmount,
      metadata: {
        auditRunId: created.id,
        matchMode: created.matchMode,
        extractionMethod: parsedInvoice.extractionMethod,
        discrepancyCount: created.discrepancies.length,
      },
    });

    // Fire instant high-dollar / duplicate alerts for paid workspaces
    const alertsSent = await dispatchInstantAuditAlerts(
      updatedWorkspace,
      created
    );

    const projected = applyPaywallProjection(created, updatedWorkspace);
    const res = NextResponse.json({
      run: projected,
      alertsSent,
      isPaid: paid,
    });
    if (isNew) attachWorkspaceCookie(res, workspace.id);
    return res;
  } catch (err) {
    console.error("[POST /api/audits]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run supplier audit",
      },
      { status: 500 }
    );
  }
}
