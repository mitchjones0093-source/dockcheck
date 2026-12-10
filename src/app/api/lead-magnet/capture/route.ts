import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachWorkspaceCookie,
  resolveOrCreateWorkspace,
} from "@/lib/auth/workspace";
import { calculateSupplierLeakage } from "@/lib/benchmark/calculator";
import {
  getBenchmarkAggregateStats,
  getLeadByKitToken,
  recordFunnelEvent,
  saveBenchmarkSubmission,
  updateWorkspaceSettings,
  upsertLeadCapture,
} from "@/lib/db/repositories";
import {
  buildKitUrls,
  notifyFounderOfNewLead,
  sendLeadKitDeliveryEmail,
} from "@/lib/lead-magnet/drip";
import {
  buildDisputeScripts,
  buildPrePaymentChecklist,
} from "@/lib/lead-magnet/kit-content";
import { checkLeadCaptureRateLimit } from "@/lib/lead-magnet/rate-limit";

const captureSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(200),
  companyName: z.string().trim().max(120).optional().default(""),
  website: z.string().max(200).optional().default(""), // hidden honeypot
  monthlyPoSpend: z.number().min(5000).max(50000000),
  monthlyInvoices: z.number().int().min(1).max(5000),
  fulfillmentModel: z.enum(["3pl", "amazon_fba", "in_house"]),
  overseasSupplierPct: z.number().min(0).max(100),
  manualAuditRatePct: z.number().min(0).max(100),
  opsHourlyRate: z.number().min(15).max(300).default(45),
  utmSource: z.string().trim().max(120).optional().nullable(),
  utmMedium: z.string().trim().max(120).optional().nullable(),
  utmCampaign: z.string().trim().max(120).optional().nullable(),
  referrer: z.string().trim().max(300).optional().nullable(),
});

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local";
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!token) {
    return NextResponse.json({ error: "Missing kit token" }, { status: 400 });
  }
  const lead = await getLeadByKitToken(token);
  if (!lead) {
    return NextResponse.json({ error: "Kit not found" }, { status: 404 });
  }
  const urls = buildKitUrls(lead);
  return NextResponse.json({
    lead: {
      id: lead.id,
      email: lead.email,
      companyName: lead.companyName,
      kitToken: lead.kitToken,
      fulfillmentModel: lead.fulfillmentModel,
      totalAnnualLeakage: lead.totalAnnualLeakage,
      estimatedLeakRatePct: lead.estimatedLeakRatePct,
      breakdown: lead.breakdown,
      updatedAt: lead.updatedAt,
    },
    kitUrls: {
      reportUrl: `/benchmark/report/${encodeURIComponent(lead.kitToken)}`,
      absoluteReportUrl: urls.reportUrl,
      xlsxUrl: `/api/lead-magnet/xlsx?token=${encodeURIComponent(lead.kitToken)}`,
      scriptsUrl: `/api/lead-magnet/scripts?token=${encodeURIComponent(lead.kitToken)}`,
    },
    scripts: buildDisputeScripts(lead),
    checklist: buildPrePaymentChecklist(lead.fulfillmentModel),
  });
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkLeadCaptureRateLimit(ip);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests. Please wait ${rate.retryAfterSeconds}s and try again.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const body = await req.json();
    const parsed = captureSchema.safeParse(body);
    if (!parsed.success) {
      const firstErr =
        parsed.error.issues[0]?.message || "Please enter a valid email address.";
      return NextResponse.json(
        { error: firstErr, details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Silent honeypot drop for bots filling the hidden "website" field
    if (data.website && data.website.trim().length > 0) {
      return NextResponse.json({ ok: true, blocked: true }, { status: 200 });
    }

    const { workspace, isNew } = await resolveOrCreateWorkspace();

    const params = {
      monthlyPoSpend: data.monthlyPoSpend,
      monthlyInvoices: data.monthlyInvoices,
      fulfillmentModel: data.fulfillmentModel,
      overseasSupplierPct: data.overseasSupplierPct,
      manualAuditRatePct: data.manualAuditRatePct,
      opsHourlyRate: data.opsHourlyRate,
    };

    const existingAgg = await getBenchmarkAggregateStats();
    const peerValues = existingAgg.recentBenchmarks.map(
      (b) => b.totalAnnualLeakage
    );
    const breakdown = calculateSupplierLeakage(params, peerValues);

    const benchmarkId = await saveBenchmarkSubmission({
      workspaceId: workspace.id,
      params,
      breakdown,
    });

    const { lead, isExisting } = await upsertLeadCapture({
      workspaceId: workspace.id,
      benchmarkSubmissionId: benchmarkId,
      email: data.email,
      companyName: data.companyName || null,
      params,
      breakdown,
      utmSource: data.utmSource,
      utmMedium: data.utmMedium,
      utmCampaign: data.utmCampaign,
      referrer: data.referrer,
    });

    // Seamless handoff to /audit: attach email & companyName to anonymous workspace if unset
    if (!workspace.email || (!workspace.companyName && data.companyName)) {
      await updateWorkspaceSettings(workspace.id, {
        email: workspace.email || lead.email,
        companyName: workspace.companyName || lead.companyName,
        alertEmail: workspace.alertEmail || lead.email,
      }).catch(() => {});
    }

    await recordFunnelEvent({
      workspaceId: workspace.id,
      eventType: isExisting ? "benchmark_run" : "lead_captured",
      valueDollars: breakdown.totalAnnualLeakage,
      metadata: {
        leadId: lead.id,
        benchmarkId,
        isExisting,
        fulfillmentModel: params.fulfillmentModel,
        utmSource: lead.utmSource,
      },
    });

    // Deliver Day-0 Kit email (for new leads, or if updated benchmark) & ping founder
    const emailResult = await sendLeadKitDeliveryEmail(lead).catch((err) => ({
      delivered: false,
      provider: "error",
      error: err instanceof Error ? err.message : String(err),
    }));

    await notifyFounderOfNewLead(lead, isExisting).catch(() => {});

    const aggregate = await getBenchmarkAggregateStats();
    const urls = buildKitUrls(lead);

    const res = NextResponse.json({
      ok: true,
      isExisting,
      emailDelivery: {
        delivered: emailResult.delivered,
        provider: emailResult.provider,
      },
      lead: {
        id: lead.id,
        email: lead.email,
        companyName: lead.companyName,
        kitToken: lead.kitToken,
        fulfillmentModel: lead.fulfillmentModel,
        totalAnnualLeakage: lead.totalAnnualLeakage,
        estimatedLeakRatePct: lead.estimatedLeakRatePct,
        breakdown: lead.breakdown,
        updatedAt: lead.updatedAt,
      },
      kitUrls: {
        reportUrl: `/benchmark/report/${encodeURIComponent(lead.kitToken)}`,
        absoluteReportUrl: urls.reportUrl,
        xlsxUrl: `/api/lead-magnet/xlsx?token=${encodeURIComponent(lead.kitToken)}`,
        scriptsUrl: `/api/lead-magnet/scripts?token=${encodeURIComponent(lead.kitToken)}`,
      },
      scripts: buildDisputeScripts(lead),
      checklist: buildPrePaymentChecklist(lead.fulfillmentModel),
      aggregate,
    });

    if (isNew) attachWorkspaceCookie(res, workspace.id);
    return res;
  } catch (err) {
    console.error("[POST /api/lead-magnet/capture]", err);
    return NextResponse.json(
      { error: "Could not unlock your Kit right now. Please try again." },
      { status: 500 }
    );
  }
}
