import { NextResponse } from "next/server";
import { resolveOrCreateWorkspace } from "@/lib/auth/workspace";
import { sendTestAlertToWorkspace } from "@/lib/alerts/dispatcher";
import { isWorkspacePaid } from "@/lib/db/repositories";

export async function POST() {
  try {
    const { workspace } = await resolveOrCreateWorkspace();
    if (!isWorkspacePaid(workspace)) {
      return NextResponse.json(
        {
          error:
            "Automated Email & Slack/Discord/Telegram alerting is gated behind the paid Founding Operator tier ($49/mo or $299/yr).",
          code: "PAYWALL_REQUIRED",
        },
        { status: 402 }
      );
    }

    const results = await sendTestAlertToWorkspace(workspace);
    return NextResponse.json({ ok: true, results });
  } catch (err) {
    console.error("[POST /api/alerts/test]", err);
    return NextResponse.json(
      { error: "Failed to dispatch test alert" },
      { status: 500 }
    );
  }
}
