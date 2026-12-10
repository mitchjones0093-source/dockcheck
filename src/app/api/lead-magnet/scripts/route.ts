import { NextRequest, NextResponse } from "next/server";
import {
  getLeadByKitToken,
  incrementLeadDownloadCount,
  recordFunnelEvent,
} from "@/lib/db/repositories";
import { buildDisputeScriptsText } from "@/lib/lead-magnet/kit-content";

export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get("token") || "";
    if (!token) {
      return NextResponse.json({ error: "Missing kit token" }, { status: 400 });
    }

    const lead = await getLeadByKitToken(token);
    if (!lead) {
      return NextResponse.json({ error: "Invalid or expired kit link" }, { status: 404 });
    }

    const text = buildDisputeScriptsText(lead);
    await incrementLeadDownloadCount(lead.id);
    await recordFunnelEvent({
      workspaceId: lead.workspaceId,
      eventType: "kit_downloaded",
      valueDollars: lead.totalAnnualLeakage,
      metadata: { leadId: lead.id, asset: "dispute_scripts_txt" },
    });

    const slug = (lead.companyName || "ecommerce")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32) || "ecommerce";

    return new NextResponse(text, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="DockCheck-Supplier-Dispute-Scripts-${slug}.txt"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/lead-magnet/scripts]", err);
    return NextResponse.json(
      { error: "Failed to generate dispute scripts" },
      { status: 500 }
    );
  }
}
