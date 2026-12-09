import { NextRequest, NextResponse } from "next/server";
import { resolveOrCreateWorkspace } from "@/lib/auth/workspace";
import {
  isWorkspacePaid,
  listAuditRuns,
  recordFunnelEvent,
} from "@/lib/db/repositories";
import {
  buildAuditDiscrepancyCsv,
  buildCleanApCsv,
} from "@/lib/exports/generators";
import { SAMPLE_CSV_TEMPLATES } from "@/lib/audit/sample-data";

export async function GET(req: NextRequest) {
  try {
    const type = req.nextUrl.searchParams.get("type") || "clean_ap";

    // Free downloadable sample CSV files so anyone can test real uploads in 2 clicks
    if (type === "sample_po") {
      return new NextResponse(SAMPLE_CSV_TEMPLATES.poCsv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="sample-po-4418.csv"',
        },
      });
    }
    if (type === "sample_receiving") {
      return new NextResponse(SAMPLE_CSV_TEMPLATES.receivingCsv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="sample-3pl-receiving.csv"',
        },
      });
    }
    if (type === "sample_invoice") {
      return new NextResponse(SAMPLE_CSV_TEMPLATES.invoiceCsv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="sample-supplier-invoice-88291.csv"',
        },
      });
    }

    const { workspace } = await resolveOrCreateWorkspace();
    const paid = isWorkspacePaid(workspace);
    const runs = await listAuditRuns(workspace.id);

    // Allow exporting sample audits freely; real audits require paid plan
    const exportableRuns = runs.filter((r) => r.isSample || r.unlocked || paid);
    if (exportableRuns.length === 0) {
      return NextResponse.json(
        {
          error: "Upgrade to unlock Clean AP & Audit CSV exports for real invoices.",
          code: "PAYWALL_REQUIRED",
        },
        { status: 402 }
      );
    }

    const csv =
      type === "audit_csv"
        ? buildAuditDiscrepancyCsv(exportableRuns)
        : buildCleanApCsv(exportableRuns);

    const filename =
      type === "audit_csv"
        ? `dockcheck-discrepancies-${new Date().toISOString().slice(0, 10)}.csv`
        : `dockcheck-clean-ap-${new Date().toISOString().slice(0, 10)}.csv`;

    await recordFunnelEvent({
      workspaceId: workspace.id,
      eventType: "export_downloaded",
      metadata: { type, count: exportableRuns.length },
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("[GET /api/exports]", err);
    return NextResponse.json(
      { error: "Failed to build CSV export" },
      { status: 500 }
    );
  }
}
