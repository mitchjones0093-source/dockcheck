import { NextRequest, NextResponse } from "next/server";
import { resolveOrCreateWorkspace } from "@/lib/auth/workspace";
import {
  getAuditRunById,
  isWorkspacePaid,
  recordFunnelEvent,
} from "@/lib/db/repositories";
import { buildDisputeProofPacket } from "@/lib/exports/generators";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { workspace } = await resolveOrCreateWorkspace();
    const run = await getAuditRunById(workspace.id, id);

    if (!run) {
      return NextResponse.json({ error: "Audit run not found" }, { status: 404 });
    }

    const fullAccess = run.isSample || run.unlocked || isWorkspacePaid(workspace);
    if (!fullAccess) {
      return NextResponse.json(
        {
          error:
            "Subscribe ($49/mo or $299/yr Founding Pass) to unlock the full Dispute Proof Packet & Claim Sheet.",
          code: "PAYWALL_REQUIRED",
        },
        { status: 402 }
      );
    }

    const packet = buildDisputeProofPacket(run, workspace.companyName);
    const format = req.nextUrl.searchParams.get("format");

    if (format === "html") {
      await recordFunnelEvent({
        workspaceId: workspace.id,
        eventType: "export_downloaded",
        valueDollars: packet.claimTotal,
        metadata: { type: "dispute_claim_html", auditRunId: run.id },
      });

      return new NextResponse(packet.claimHtml, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Disposition": `inline; filename="credit-memo-claim-${run.invoiceNumber}.html"`,
        },
      });
    }

    return NextResponse.json({ packet });
  } catch (err) {
    console.error("[GET /api/audits/[id]/packet]", err);
    return NextResponse.json(
      { error: "Failed to generate dispute proof packet" },
      { status: 500 }
    );
  }
}
