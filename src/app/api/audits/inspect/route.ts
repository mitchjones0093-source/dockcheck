import { NextRequest, NextResponse } from "next/server";
import { inspectSheet } from "@/lib/audit/sheet-parser";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const kind = (formData.get("kind") as string | null) || "po";

    if (!file) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    const validKind =
      kind === "receiving" || kind === "invoice" ? kind : "po";
    const buffer = Buffer.from(await file.arrayBuffer());
    const inspection = inspectSheet(buffer, validKind);

    return NextResponse.json(inspection);
  } catch (err) {
    console.error("[POST /api/audits/inspect]", err);
    return NextResponse.json(
      { error: "Failed to inspect spreadsheet headers" },
      { status: 500 }
    );
  }
}
