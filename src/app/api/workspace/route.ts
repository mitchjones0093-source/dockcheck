import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachWorkspaceCookie,
  resolveOrCreateWorkspace,
} from "@/lib/auth/workspace";
import {
  applyPaywallProjection,
  computeDashboardSummary,
  isWorkspacePaid,
  listAlertLogs,
  listAuditRuns,
  updateWorkspaceSettings,
} from "@/lib/db/repositories";

const updateSchema = z.object({
  companyName: z.string().max(120).nullable().optional(),
  toleranceDollars: z.number().min(0).max(10000).optional(),
  tolerancePercent: z.number().min(0).max(50).optional(),
  alertThresholdDollars: z.number().min(0).max(1000000).optional(),
  disputeChaseDays: z.number().int().min(1).max(60).optional(),
  alertEmail: z.string().email().or(z.literal("")).nullable().optional(),
  alertWebhookUrl: z.string().url().or(z.literal("")).nullable().optional(),
  weeklyDigestEnabled: z.boolean().optional(),
});

export async function GET() {
  try {
    const { workspace, isNew } = await resolveOrCreateWorkspace();
    const rawRuns = await listAuditRuns(workspace.id);
    const runs = rawRuns.map((r) => applyPaywallProjection(r, workspace));
    const summary = computeDashboardSummary(runs, workspace.disputeChaseDays);
    const alertLogs = await listAlertLogs(workspace.id, 20);

    const res = NextResponse.json({
      workspace,
      isPaid: isWorkspacePaid(workspace),
      summary,
      runs,
      alertLogs,
    });

    if (isNew) {
      attachWorkspaceCookie(res, workspace.id);
    }
    return res;
  } catch (err) {
    console.error("[GET /api/workspace]", err);
    return NextResponse.json(
      { error: "Failed to load workspace" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { workspace, isNew } = await resolveOrCreateWorkspace();
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid workspace settings", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updateWorkspaceSettings(workspace.id, parsed.data);
    const res = NextResponse.json({
      workspace: updated,
      isPaid: isWorkspacePaid(updated),
    });

    if (isNew) {
      attachWorkspaceCookie(res, workspace.id);
    }
    return res;
  } catch (err) {
    console.error("[PATCH /api/workspace]", err);
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    );
  }
}
