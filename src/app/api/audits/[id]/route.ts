import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveOrCreateWorkspace } from "@/lib/auth/workspace";
import {
  applyPaywallProjection,
  deleteAuditRun,
  findDuplicateInvoiceRun,
  getAuditRunById,
  isWorkspacePaid,
  replaceAuditDiscrepanciesAndInvoice,
  updateAuditRunStatus,
  updateDiscrepancyResolution,
} from "@/lib/db/repositories";
import { validateInvoiceMath } from "@/lib/audit/math-check";
import { reconcileSupplierAudit } from "@/lib/audit/reconcile";
import type { ParsedInvoice } from "@/lib/types";

const patchSchema = z.object({
  status: z
    .enum(["needs_review", "disputed", "approved_clean", "credit_recovered"])
    .optional(),
  recoveredAmount: z.number().min(0).optional(),
  discrepancyId: z.string().optional(),
  resolution: z.enum(["open", "accepted", "disputed", "recovered"]).optional(),
  editedInvoice: z
    .object({
      supplierName: z.string(),
      supplierEmail: z.string().optional(),
      invoiceNumber: z.string(),
      poNumber: z.string(),
      invoiceDate: z.string(),
      totalAmount: z.number(),
      lines: z.array(
        z.object({
          sku: z.string(),
          description: z.string(),
          qtyBilled: z.number(),
          unitCost: z.number(),
          lineTotal: z.number(),
        })
      ),
      surcharges: z.array(
        z.object({
          label: z.string(),
          amount: z.number(),
          approvedOnPo: z.boolean().optional(),
        })
      ),
    })
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { workspace } = await resolveOrCreateWorkspace();
    const existing = await getAuditRunById(workspace.id, id);

    if (!existing) {
      return NextResponse.json({ error: "Audit run not found" }, { status: 404 });
    }

    const paid = isWorkspacePaid(workspace);
    const fullAccess = existing.isSample || existing.unlocked || paid;
    if (!fullAccess) {
      return NextResponse.json(
        {
          error: "Upgrade required to modify or resolve locked real audits.",
          code: "PAYWALL_REQUIRED",
        },
        { status: 402 }
      );
    }

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // 1) Inline invoice edit + deterministic re-reconciliation
    if (parsed.data.editedInvoice) {
      const ed = parsed.data.editedInvoice;
      const linesSum =
        Math.round(ed.lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
      const nextInvoice: ParsedInvoice = {
        ...existing.parsedInvoice,
        supplierName: ed.supplierName,
        supplierEmail: ed.supplierEmail,
        invoiceNumber: ed.invoiceNumber,
        poNumber: ed.poNumber,
        invoiceDate: ed.invoiceDate,
        subtotal: linesSum,
        totalAmount: ed.totalAmount,
        lines: ed.lines,
        surcharges: ed.surcharges,
        mathWarnings: [],
      };
      nextInvoice.mathWarnings = validateInvoiceMath(nextInvoice);

      const dup = existing.isSample
        ? null
        : await findDuplicateInvoiceRun(
            workspace.id,
            nextInvoice.invoiceNumber,
            nextInvoice.supplierName,
            existing.id
          );

      const reconciled = reconcileSupplierAudit({
        poLines: existing.poLines,
        receivingLines: existing.receivingLines,
        invoice: nextInvoice,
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

      const updated = await replaceAuditDiscrepanciesAndInvoice({
        workspaceId: workspace.id,
        auditRunId: existing.id,
        parsedInvoice: nextInvoice,
        mathWarnings: nextInvoice.mathWarnings,
        totalPoAmount: reconciled.totalPoAmount,
        totalInvoicedAmount: reconciled.totalInvoicedAmount,
        totalOverchargeAmount: reconciled.totalOverchargeAmount,
        status: reconciled.status,
        discrepancies: reconciled.discrepancies,
      });

      return NextResponse.json({
        run: applyPaywallProjection(updated, workspace),
      });
    }

    // 2) Single discrepancy resolution update
    if (parsed.data.discrepancyId && parsed.data.resolution) {
      const updated = await updateDiscrepancyResolution({
        workspaceId: workspace.id,
        auditRunId: existing.id,
        discrepancyId: parsed.data.discrepancyId,
        resolution: parsed.data.resolution,
      });
      return NextResponse.json({
        run: applyPaywallProjection(updated, workspace),
      });
    }

    // 3) Run-level status update
    if (parsed.data.status) {
      const updated = await updateAuditRunStatus({
        workspaceId: workspace.id,
        auditRunId: existing.id,
        status: parsed.data.status,
        recoveredAmount: parsed.data.recoveredAmount,
      });
      return NextResponse.json({
        run: applyPaywallProjection(updated, workspace),
      });
    }

    return NextResponse.json({ run: applyPaywallProjection(existing, workspace) });
  } catch (err) {
    console.error("[PATCH /api/audits/[id]]", err);
    return NextResponse.json(
      { error: "Failed to update audit run" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { workspace } = await resolveOrCreateWorkspace();
    await deleteAuditRun(workspace.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/audits/[id]]", err);
    return NextResponse.json(
      { error: "Failed to delete audit run" },
      { status: 500 }
    );
  }
}
