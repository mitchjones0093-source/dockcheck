import { NextRequest, NextResponse } from "next/server";
import { verifyFounderPassphrase } from "@/lib/auth/workspace";
import {
  createSprintSnapshot,
  getFounderScorecard,
} from "@/lib/db/repositories";
import {
  runOverdueDisputeSweep,
  runWeeklyRecoveryDigests,
} from "@/lib/alerts/dispatcher";
import { runLeadDripSweep } from "@/lib/lead-magnet/drip";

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
    const scorecard = await getFounderScorecard();
    return NextResponse.json({ scorecard });
  } catch (err) {
    console.error("[GET /api/founder/scorecard]", err);
    return NextResponse.json(
      { error: "Failed to load founder scorecard" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const pass = req.headers.get("x-founder-passphrase");
  if (!verifyFounderPassphrase(pass)) {
    return NextResponse.json(
      { error: "Invalid founder passphrase" },
      { status: 401 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    if (action === "overdue_sweep") {
      const res = await runOverdueDisputeSweep();
      return NextResponse.json({ ok: true, action, result: res });
    }
    if (action === "weekly_digest") {
      const res = await runWeeklyRecoveryDigests();
      return NextResponse.json({ ok: true, action, result: res });
    }
    if (action === "lead_drip_sweep") {
      const res = await runLeadDripSweep();
      return NextResponse.json({ ok: true, action, result: res });
    }
    if (action === "record_snapshot") {
      const dayNumber = Math.max(1, Math.min(30, Number(body?.dayNumber) || 1));
      const headline =
        typeof body?.headline === "string" && body.headline.trim()
          ? body.headline.trim()
          : `Day ${dayNumber} Sprint Checkpoint`;
      const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
      const snapshot = await createSprintSnapshot({
        dayNumber,
        headline,
        notes,
      });
      const scorecard = await getFounderScorecard();
      return NextResponse.json({ ok: true, action, snapshot, scorecard });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("[POST /api/founder/scorecard]", err);
    return NextResponse.json(
      { error: "Failed to run founder action" },
      { status: 500 }
    );
  }
}
