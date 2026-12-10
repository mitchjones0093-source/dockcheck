import { NextResponse } from "next/server";
import { getRawDb } from "@/lib/db/client";
import { getPublicAppUrl } from "@/lib/app-url";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getRawDb();
    db.prepare("SELECT 1 AS ok").get();

    const appUrl = getPublicAppUrl();
    const appUrlConfigured = Boolean(
      appUrl &&
        !/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)/i.test(appUrl)
    );

    return NextResponse.json({
      ok: true,
      service: "dockcheck",
      database: "ok",
      appUrl,
      appUrlConfigured,
      emailConfigured: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_HOST),
      stripeConfigured: Boolean(
        process.env.STRIPE_SECRET_KEY ||
          process.env.STRIPE_PAYMENT_LINK_MONTHLY ||
          process.env.STRIPE_PAYMENT_LINK_ANNUAL
      ),
      aiConfigured: Boolean(
        process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
          process.env.OPENAI_API_KEY ||
          process.env.ANTHROPIC_API_KEY
      ),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        service: "dockcheck",
        database: "error",
        error: err instanceof Error ? err.message : "Healthcheck failed",
      },
      { status: 500 }
    );
  }
}
