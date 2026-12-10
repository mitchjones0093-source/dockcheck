import { NextRequest, NextResponse } from "next/server";
import {
  getLeadByKitToken,
  incrementLeadDownloadCount,
  recordFunnelEvent,
} from "@/lib/db/repositories";
import { buildLeakageAuditWorkbook } from "@/lib/lead-magnet/workbook";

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

    const buffer = buildLeakageAuditWorkbook(lead);
    await incrementLeadDownloadCount(lead.id);
    await recordFunnelEvent({
      workspaceId: lead.workspaceId,
      eventType: "kit_downloaded",
      valueDollars: lead.totalAnnualLeakage,
      metadata: { leadId: lead.id, asset: "xlsx_workbook" },
    });

    const slug = (lead.companyName || "ecommerce")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32) || "ecommerce";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="DockCheck-3-Way-Match-Kit-${slug}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/lead-magnet/xlsx]", err);
    return NextResponse.json(
      { error: "Failed to generate Excel workbook" },
      { status: 500 }
    );
  }
}
