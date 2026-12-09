import { NextRequest, NextResponse } from "next/server";
import {
  attachWorkspaceCookie,
  resolveOrCreateWorkspace,
} from "@/lib/auth/workspace";
import { recordFunnelEvent } from "@/lib/db/repositories";

export async function POST(req: NextRequest) {
  try {
    const { workspace, isNew } = await resolveOrCreateWorkspace();
    const body = await req.json().catch(() => ({}));
    const eventType = body?.eventType === "landing_view" ? "landing_view" : null;
    if (eventType) {
      await recordFunnelEvent({
        workspaceId: workspace.id,
        eventType,
        metadata: { ref: body?.ref || "direct" },
      });
    }
    const res = NextResponse.json({ ok: true });
    if (isNew) attachWorkspaceCookie(res, workspace.id);
    return res;
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
