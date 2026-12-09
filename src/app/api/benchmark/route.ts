import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachWorkspaceCookie,
  resolveOrCreateWorkspace,
} from "@/lib/auth/workspace";
import {
  getBenchmarkAggregateStats,
  recordFunnelEvent,
  saveBenchmarkSubmission,
} from "@/lib/db/repositories";
import { calculateSupplierLeakage } from "@/lib/benchmark/calculator";

const submissionSchema = z.object({
  monthlyPoSpend: z.number().min(5000).max(50000000),
  monthlyInvoices: z.number().int().min(1).max(5000),
  fulfillmentModel: z.enum(["3pl", "amazon_fba", "in_house"]),
  overseasSupplierPct: z.number().min(0).max(100),
  manualAuditRatePct: z.number().min(0).max(100),
  opsHourlyRate: z.number().min(15).max(300).default(45),
});

export async function GET() {
  try {
    const aggregate = await getBenchmarkAggregateStats();
    return NextResponse.json({ aggregate });
  } catch (err) {
    console.error("[GET /api/benchmark]", err);
    return NextResponse.json(
      { error: "Failed to load benchmark index" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { workspace, isNew } = await resolveOrCreateWorkspace();
    const body = await req.json();
    const parsed = submissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid benchmark inputs", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existingAgg = await getBenchmarkAggregateStats();
    const peerValues = existingAgg.recentBenchmarks.map(
      (b) => b.totalAnnualLeakage
    );
    const breakdown = calculateSupplierLeakage(parsed.data, peerValues);

    const id = await saveBenchmarkSubmission({
      workspaceId: workspace.id,
      params: parsed.data,
      breakdown,
    });

    await recordFunnelEvent({
      workspaceId: workspace.id,
      eventType: "benchmark_run",
      valueDollars: breakdown.totalAnnualLeakage,
      metadata: {
        benchmarkId: id,
        fulfillmentModel: parsed.data.fulfillmentModel,
        monthlyPoSpend: parsed.data.monthlyPoSpend,
        estimatedLeakRatePct: breakdown.estimatedLeakRatePct,
      },
    });

    const aggregate = await getBenchmarkAggregateStats();

    const res = NextResponse.json({ id, breakdown, aggregate });
    if (isNew) attachWorkspaceCookie(res, workspace.id);
    return res;
  } catch (err) {
    console.error("[POST /api/benchmark]", err);
    return NextResponse.json(
      { error: "Failed to compute benchmark" },
      { status: 500 }
    );
  }
}
