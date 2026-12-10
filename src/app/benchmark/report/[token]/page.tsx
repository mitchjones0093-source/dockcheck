import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getLeadByKitToken } from "@/lib/db/repositories";
import {
  buildPrePaymentChecklist,
  formatFulfillmentLabel,
  formatUsd,
} from "@/lib/lead-magnet/kit-content";
import {
  CfoReportActions,
  CfoReportFooterDownload,
} from "@/components/CfoReportActions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CFO Supplier Margin Leakage Report — DockCheck",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CfoReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const lead = await getLeadByKitToken(token);
  if (!lead) {
    notFound();
  }

  const b = lead.breakdown;
  const brand = lead.companyName?.trim() || "Confidential E-Commerce Brand";
  const checklist = buildPrePaymentChecklist(lead.fulfillmentModel);
  const annualPoSpend = lead.monthlyPoSpend * 12;

  const buckets = [
    {
      label: "Silent Unit-Price Creep",
      annual: b.priceCreepAnnual,
      cause: "Factory unit prices billed above signed PO rates without written approval",
      barColor: "bg-rose-600",
    },
    {
      label: "3PL / Amazon FBA Short-Ships",
      annual: b.shortShipAnnual,
      cause: "Units billed on supplier invoices that never checked in at the receiving dock",
      barColor: "bg-amber-500",
    },
    {
      label: "Unapproved Freight & Tariff Surcharges",
      annual: b.surchargeAnnual,
      cause: "Air-freight, fuel, pallet, tariff, or rush fees added outside PO terms",
      barColor: "bg-orange-500",
    },
    {
      label: "Duplicate Invoice Double-Billing Risk",
      annual: b.duplicateRiskAnnual,
      cause: "Re-submitted invoice numbers or split-balance double payments across AP batches",
      barColor: "bg-red-600",
    },
    {
      label: "Ghost / Unordered SKUs",
      annual: b.ghostSkuAnnual,
      cause: "Unordered SKUs, substitutions, or packaging fees billed without PO authorization",
      barColor: "bg-fuchsia-600",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 print:bg-white">
      <CfoReportActions kitToken={lead.kitToken} />

      <main className="mx-auto max-w-4xl px-5 py-8 print:px-0 print:py-0">
        <article className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 print:rounded-none print:border-0 print:p-4 print:shadow-none">
          {/* Executive Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                <ShieldCheck className="h-4 w-4" />
                DockCheck · Executive AP Margin Audit Brief
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                Supplier Margin Leakage Report
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Prepared for <strong className="text-slate-900">{brand}</strong>{" "}
                ({lead.email})
              </p>
            </div>
            <div className="text-right text-xs text-slate-500 font-mono">
              <div>Report Date: {lead.updatedAt.slice(0, 10)}</div>
              <div>Ref ID: {lead.id}</div>
              <div className="mt-1 inline-block rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 border border-rose-200">
                Higher risk than {b.peerPercentile}% of peers
              </div>
            </div>
          </div>

          {/* Executive KPI Strip */}
          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                Est. Annual Leakage
              </div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums text-rose-900">
                {formatUsd(b.totalAnnualLeakage)}
              </div>
              <div className="text-xs text-rose-700">
                {b.estimatedLeakRatePct}% of PO spend
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Monthly Margin Drain
              </div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
                {formatUsd(b.monthlyLeakage)}
              </div>
              <div className="text-xs text-slate-500">
                Across {lead.monthlyInvoices} invoices/mo
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Manual Excel Drag
              </div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums text-amber-950">
                {b.hoursWastedMonthly} hrs/mo
              </div>
              <div className="text-xs text-amber-800">
                {formatUsd(b.laborCostAnnual)}/yr labor cost
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Automation Payback
              </div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-950">
                {b.paybackDaysOnAnnualPlan}{" "}
                {b.paybackDaysOnAnnualPlan === 1 ? "day" : "days"}
              </div>
              <div className="text-xs text-emerald-800">
                On DockCheck ($299/yr)
              </div>
            </div>
          </div>

          {/* Modeled Profile Summary */}
          <section className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
            <div className="font-bold uppercase tracking-wider text-slate-500 mb-2">
              Modeled Operations Profile
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <span className="text-slate-500">Annualized PO Spend:</span>{" "}
                <strong className="text-slate-900">{formatUsd(annualPoSpend)}/yr</strong>{" "}
                ({formatUsd(lead.monthlyPoSpend)}/mo)
              </div>
              <div>
                <span className="text-slate-500">Fulfillment Stack:</span>{" "}
                <strong className="text-slate-900">
                  {formatFulfillmentLabel(lead.fulfillmentModel)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Import / Overseas Mix:</span>{" "}
                <strong className="text-slate-900">{lead.overseasSupplierPct}%</strong>
              </div>
              <div>
                <span className="text-slate-500">Monthly Invoice Volume:</span>{" "}
                <strong className="text-slate-900">{lead.monthlyInvoices} invoices</strong>
              </div>
              <div>
                <span className="text-slate-500">Current Manual Line-Audit Rate:</span>{" "}
                <strong className="text-slate-900">{lead.manualAuditRatePct}%</strong>
              </div>
              <div>
                <span className="text-slate-500">Blended Ops/Finance Cost:</span>{" "}
                <strong className="text-slate-900">${lead.opsHourlyRate}/hr</strong>
              </div>
            </div>
          </section>

          {/* 5-Bucket Breakdown */}
          <section className="mt-8">
            <h2 className="text-base font-bold text-slate-950">
              1. Five-Bucket Supplier Billing Leakage Breakdown
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Conservative industry benchmark ranges (1.1%–3.5% of PO spend) calibrated to your overseas supplier mix, receiving model, and current line-item audit rate.
            </p>

            <div className="mt-4 space-y-4">
              {buckets.map((bucket) => {
                const pct =
                  b.totalAnnualLeakage > 0
                    ? Math.round((bucket.annual / b.totalAnnualLeakage) * 100)
                    : 0;
                return (
                  <div
                    key={bucket.label}
                    className="rounded-lg border border-slate-200 p-3.5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {bucket.label}
                        </div>
                        <div className="text-xs text-slate-500">
                          {bucket.cause}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <span className="text-sm font-extrabold text-slate-950 tabular-nums">
                          {formatUsd(bucket.annual)}/yr
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          ({formatUsd(bucket.annual / 12)}/mo · {pct}%)
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${bucket.barColor}`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 30-Day Recovery Plan */}
          <section className="mt-8">
            <h2 className="text-base font-bold text-slate-950">
              2. 30-Day Margin Recovery Action Plan
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="font-mono text-[11px] font-bold uppercase text-indigo-700">
                  Week 1 · Retroactive Sweep
                </div>
                <div className="mt-1 font-bold text-slate-900">
                  Audit Last 5 Paid Invoices
                </div>
                <p className="mt-1 leading-relaxed text-slate-600">
                  Drop your last 5 supplier invoices into the included 3-Way Match Excel workbook (or test 1 real invoice free in DockCheck) to spot immediate recoverable credits.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="font-mono text-[11px] font-bold uppercase text-indigo-700">
                  Week 2 · Claim Credits
                </div>
                <div className="mt-1 font-bold text-slate-900">
                  Send Dispute Proof Packets
                </div>
                <p className="mt-1 leading-relaxed text-slate-600">
                  Use the 5 included dispute email scripts with attached PO &amp; receiving counts. Log every claim in the Dispute Tracker with a mandatory 5-business-day follow-up SLA.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="font-mono text-[11px] font-bold uppercase text-indigo-700">
                  Weeks 3–4 · Pre-Payment Gate
                </div>
                <div className="mt-1 font-bold text-slate-900">
                  Enforce Pre-Wire 3-Way Match
                </div>
                <p className="mt-1 leading-relaxed text-slate-600">
                  Adopt the 12-point checklist below (or automate every incoming PDF/CSV invoice in DockCheck) so zero overcharges leave your bank account unverified.
                </p>
              </div>
            </div>
          </section>

          {/* 12-Point Checklist */}
          <section className="mt-8">
            <h2 className="text-base font-bold text-slate-950">
              3. 12-Point Pre-Payment AP Audit Checklist ({formatFulfillmentLabel(lead.fulfillmentModel)})
            </h2>
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 w-10">#</th>
                    <th className="px-3 py-2.5 w-14">Pri</th>
                    <th className="px-3 py-2.5 w-32">Stage</th>
                    <th className="px-3 py-2.5">Verification Check</th>
                    <th className="px-3 py-2.5 w-28">Owner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {checklist.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2 font-mono text-slate-400">
                        {item.id}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            item.priority === "P0"
                              ? "bg-rose-100 text-rose-800"
                              : item.priority === "P1"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {item.priority}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        {item.stage}
                      </td>
                      <td className="px-3 py-2 text-slate-600 leading-relaxed">
                        {item.check}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{item.owner}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <CfoReportFooterDownload kitToken={lead.kitToken} />

          <footer className="mt-8 border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>DockCheck — Automated E-Commerce Supplier Invoice vs. PO &amp; 3PL Auditor</span>
            <span>Confidential benchmark brief · Modeled figures for internal ops review</span>
          </footer>
        </article>
      </main>
    </div>
  );
}
