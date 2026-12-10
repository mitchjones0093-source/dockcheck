import Stripe from "stripe";
import type { PlanTier, WorkspaceRecord } from "../types";
import { getPublicAppUrl } from "../app-url";

export const PRICING_PLANS = {
  pro_monthly: {
    id: "pro_monthly" as PlanTier,
    name: "Founding Operator Monthly",
    priceDollars: 49,
    intervalLabel: "/mo",
    description:
      "Unlimited 2-way & 3-way audits, full Dispute Proof Packets, Clean AP CSV exports, and automated cron alerts.",
  },
  founder_annual: {
    id: "founder_annual" as PlanTier,
    name: "Founding Operator Annual Pass",
    priceDollars: 299,
    intervalLabel: "/yr",
    description:
      "Lock in 49% off forever. Recovers its entire annual cost on a single caught supplier overcharge.",
  },
};

export function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export async function createCheckoutRedirect(input: {
  workspace: WorkspaceRecord;
  plan: "pro_monthly" | "founder_annual";
  customerEmail?: string;
}): Promise<
  | { mode: "stripe_session" | "payment_link"; url: string }
  | { mode: "unconfigured"; message: string }
> {
  const appUrl = getPublicAppUrl();
  const { workspace, plan, customerEmail } = input;

  // 1) Stripe Checkout API Session (preferred when Secret Key + Price IDs configured)
  const stripe = getStripeClient();
  const priceId =
    plan === "founder_annual"
      ? process.env.STRIPE_PRICE_ANNUAL
      : process.env.STRIPE_PRICE_MONTHLY;

  if (stripe && priceId) {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: customerEmail || workspace.email || undefined,
      client_reference_id: workspace.id,
      metadata: {
        workspaceId: workspace.id,
        plan,
      },
      success_url: `${appUrl}/audit?checkout=success&plan=${plan}`,
      cancel_url: `${appUrl}/audit?checkout=cancelled`,
    });
    if (session.url) {
      return { mode: "stripe_session", url: session.url };
    }
  }

  // 2) Direct Stripe Payment Link fallback (zero-config Day-1 launch)
  const paymentLink =
    plan === "founder_annual"
      ? process.env.STRIPE_PAYMENT_LINK_ANNUAL
      : process.env.STRIPE_PAYMENT_LINK_MONTHLY;

  if (paymentLink) {
    const sep = paymentLink.includes("?") ? "&" : "?";
    const emailParam =
      customerEmail || workspace.email
        ? `&prefilled_email=${encodeURIComponent(customerEmail || workspace.email || "")}`
        : "";
    return {
      mode: "payment_link",
      url: `${paymentLink}${sep}client_reference_id=${encodeURIComponent(workspace.id)}${emailParam}`,
    };
  }

  return {
    mode: "unconfigured",
    message:
      "Stripe keys/payment links are not configured in .env.local yet. Set STRIPE_SECRET_KEY + STRIPE_PRICE_MONTHLY/ANNUAL (or STRIPE_PAYMENT_LINK_*) — or use your Concierge Unlock Code to test full Pro mode locally.",
  };
}

export function verifyConciergeUnlockCode(code: string): boolean {
  const configured =
    process.env.CONCIERGE_UNLOCK_CODE || "FOUNDER-VIP-2026";
  return code.trim().length > 0 && code.trim() === configured.trim();
}
