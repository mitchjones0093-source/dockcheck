import { NextRequest, NextResponse } from "next/server";
import { verifyFounderPassphrase } from "@/lib/auth/workspace";
import { listLeadCaptures } from "@/lib/db/repositories";
import { buildLeadsCsv } from "@/lib/lead-magnet/drip";

export async function GET(req: NextRequest) {
  const pass =
    req.headers.get("x-founder-passphrase") ||
    req.nextUrl.searchParams.get("passphrase");

  if (!verifyFounderPassphrase(pass)) {
    return NextResponse.json(
      { error: "Invalid founder passphrase" },
      { status: 401 }
    );
  }

  try {
    const leads = await listLeadCaptures();
    const csv = buildLeadsCsv(leads);
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="dockcheck-leads-${dateStamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/founder/leads/csv]", err);
    return NextResponse.json(
      { error: "Failed to export leads CSV" },
      { status: 500 }
    );
  }
}
