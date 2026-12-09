import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachWorkspaceCookie,
  resolveOrCreateWorkspace,
} from "@/lib/auth/workspace";
import {
  recordFunnelEvent,
  updateWorkspaceSettings,
} from "@/lib/db/repositories";
import {
  createCheckoutRedirect,
  PRICING_PLANS,
  verifyConciergeUnlockCode,
} from "@/lib/stripe/billing";

const schema = z.object({
  plan: z.enum(["pro_monthly", "founder_annual"]).default("pro_monthly"),
  email: z.string().email().optional(),
  conciergeCode: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { workspace, isNew } = await resolveOrCreateWorkspace();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid checkout request" },
        { status: 400 }
      );
    }

    const { plan, email, conciergeCode } = parsed.data;

    // Optional concierge / local testing unlock code
    if (conciergeCode) {
      if (!verifyConciergeUnlockCode(conciergeCode)) {
        return NextResponse.json(
          { error: "Invalid concierge unlock code." },
          { status: 401 }
        );
      }
      const updated = await updateWorkspaceSettings(workspace.id, {
        plan,
        email: email || workspace.email,
        alertEmail: email || workspace.alertEmail || workspace.email,
      });
      await recordFunnelEvent({
        workspaceId: workspace.id,
        eventType: "payment_completed",
        valueDollars: PRICING_PLANS[plan].priceDollars,
        metadata: { plan, mode: "concierge_unlock" },
      });

      const res = NextResponse.json({
        mode: "unlocked",
        workspace: updated,
        isPaid: true,
      });
      if (isNew) attachWorkspaceCookie(res, workspace.id);
      return res;
    }

    await recordFunnelEvent({
      workspaceId: workspace.id,
      eventType: "checkout_started",
      valueDollars: PRICING_PLANS[plan].priceDollars,
      metadata: { plan },
    });

    const checkout = await createCheckoutRedirect({
      workspace,
      plan,
      customerEmail: email,
    });

    const res = NextResponse.json(checkout);
    if (isNew) attachWorkspaceCookie(res, workspace.id);
    return res;
  } catch (err) {
    console.error("[POST /api/stripe/checkout]", err);
    return NextResponse.json(
      { error: "Failed to initialize checkout" },
      { status: 500 }
    );
  }
}
