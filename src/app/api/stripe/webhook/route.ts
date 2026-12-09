import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripeClient, PRICING_PLANS } from "@/lib/stripe/billing";
import {
  getWorkspaceById,
  listAllWorkspaces,
  recordFunnelEvent,
  updateWorkspaceSettings,
} from "@/lib/db/repositories";
import type { PlanTier } from "@/lib/types";

export async function POST(req: NextRequest) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripe || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured" },
      { status: 503 }
    );
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header" },
      { status: 400 }
    );
  }

  const rawBody = await req.text();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error("[Stripe Webhook] Signature check failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const workspaceId =
        session.client_reference_id || session.metadata?.workspaceId;
      const planRaw = session.metadata?.plan;
      const amountCents = session.amount_total ?? 4900;
      const plan: PlanTier =
        planRaw === "founder_annual" || amountCents >= 20000
          ? "founder_annual"
          : "pro_monthly";

      if (workspaceId) {
        const ws = await getWorkspaceById(workspaceId);
        if (ws) {
          const email =
            session.customer_details?.email ||
            session.customer_email ||
            ws.email;

          await updateWorkspaceSettings(ws.id, {
            plan,
            email: email || undefined,
            alertEmail: ws.alertEmail || email || undefined,
            stripeCustomerId:
              typeof session.customer === "string" ? session.customer : null,
            stripeSubscriptionId:
              typeof session.subscription === "string"
                ? session.subscription
                : null,
          });

          await recordFunnelEvent({
            workspaceId: ws.id,
            eventType: "payment_completed",
            valueDollars: PRICING_PLANS[plan].priceDollars,
            metadata: { plan, sessionId: session.id },
          });
        }
      }
    }

    if (event.type === "customer.subscription.deleted") {
      const sub = event.data.object as Stripe.Subscription;
      const workspaces = await listAllWorkspaces();
      const target = workspaces.find((w) => w.stripeSubscriptionId === sub.id);
      if (target) {
        await updateWorkspaceSettings(target.id, { plan: "free" });
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[Stripe Webhook] Handler error:", err);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
