"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Calculator,
  Check,
  Copy,
  Database,
  Lock,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import { calculateSupplierLeakage } from "@/lib/benchmark/calculator";
import type {
  BenchmarkAggregateStats,
  BenchmarkLeakBreakdown,
  BenchmarkSubmissionInput,
} from "@/lib/types";

function fmtUsd(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function BenchmarkPage() {
  const [monthlyPoSpend, setMonthlyPoSpend] = useState(125000);
  const [monthlyInvoices, setMonthlyInvoices] = useState(28);
  const [fulfillmentModel, setFulfillmentModel] = useState<
    "3pl" | "amazon_fba" | "in_house"
  >("3pl");
  const [overseasSupplierPct, setOverseasSupplierPct] = useState(65);
  const [manualAuditRatePct, setManualAuditRatePct] = useState(20);
  const [opsHourlyRate, setOpsHourlyRate] = useState(45);

  const [aggregate, setAggregate] = useState<BenchmarkAggregateStats | null>(
    null
  );
  const [savedBreakdown, setSavedBreakdown] =
    useState<BenchmarkLeakBreakdown | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/benchmark", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.aggregate) setAggregate(d.aggregate);
      })
      .catch(() => {});
  }, []);

  const inputParams: BenchmarkSubmissionInput = useMemo(
    () => ({
      monthlyPoSpend,
      monthlyInvoices,
      fulfillmentModel,
      overseasSupplierPct,
      manualAuditRatePct,
      opsHourlyRate,
    }),
    [
      monthlyPoSpend,
      monthlyInvoices,
      fulfillmentModel,
      overseasSupplierPct,
      manualAuditRatePct,
      opsHourlyRate,
    ]
  );

  const liveBreakdown = useMemo(() => {
    const peers =
      aggregate?.recentBenchmarks.map((b) => b.totalAnnualLeakage) || [];
    return calculateSupplierLeakage(inputParams, peers);
  }, [inputParams, aggregate]);

  const active = savedBreakdown || liveBreakdown;

  async function handleSaveBenchmark() {
    setSaving(true);
    try {
      const res = await fetch("/api/benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(inputParams),
      });
      const data = await res.json();
      if (res.ok) {
        setSavedBreakdown(data.breakdown);
        setAggregate(data.aggregate);
        setSavedId(data.id);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyCard() {
    const text = [
      `DockCheck Supplier Leakage Benchmark`,
      `• Monthly PO Spend: ${fmtUsd(monthlyPoSpend)} (${monthlyInvoices} invoices/mo · ${fulfillmentModel.toUpperCase()})`,
      `• Estimated Hidden Annual Margin Leakage: ${fmtUsd(active.totalAnnualLeakage)}/yr (${active.estimatedLeakRatePct}% of PO spend)`,
      `  - Unit-Price Creep: ${fmtUsd(active.priceCreepAnnual)}/yr`,
      `  - 3PL / FBA Short-Ships: ${fmtUsd(active.shortShipAnnual)}/yr`,
      `  - Unapproved Surcharges: ${fmtUsd(active.surchargeAnnual)}/yr`,
      `  - Duplicate Invoice Risk: ${fmtUsd(active.duplicateRiskAnnual)}/yr`,
      `  - Ghost / Unordered SKUs: ${fmtUsd(active.ghostSkuAnnual)}/yr`,
      `• Manual Excel Audit Drag: ${active.hoursWastedMonthly} hrs/mo (${fmtUsd(active.laborCostAnnual)}/yr)`,
      `• Automated Fix Payback: ${active.paybackDaysOnAnnualPlan} days on DockCheck ($299/yr Founding Pass)`,
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const bars = [
    {
      label: "Silent Unit-Price Creep",
      val: active.priceCreepAnnual,
      color: "bg-rose-500",
    },
    {
      label: "3PL / FBA Short-Ships",
      val: active.shortShipAnnual,
      color: "bg-amber-400",
    },
    {
      label: "Unapproved Freight & Tariff Surcharges",
      val: active.surchargeAnnual,
      color: "bg-orange-400",
    },
    {
      label: "Duplicate Invoice Double-Billing Risk",
      val: active.duplicateRiskAnnual,
      color: "bg-red-500",
    },
    {
      label: "Ghost / Unordered SKUs",
      val: active.ghostSkuAnnual,
      color: "bg-fuchsia-400",
    },
  ];

  return (
    <div className="min-h-screen bg-[#080a0f] text-[#f4f6fb]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#1d2333] bg-[#080a0f]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-300">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">DockCheck</span>
              <span className="ml-2 rounded-full border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                Free Benchmark Utility
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="hidden sm:inline text-xs text-[#9ba5bc] hover:text-white"
            >
              Overview
            </Link>
            <Link
              href="/audit"
              className="rounded-lg border border-[#2b344b] bg-[#131824] px-3 py-1.5 text-xs font-semibold text-white hover:border-indigo-400"
            >
              Open Audit App
            </Link>
            <Link
              href="/audit?upgrade=1"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Automate the Fix
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10 space-y-10">
        {/* Hero */}
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-300">
            <Calculator className="h-3.5 w-3.5" />
            Zero Signup · Zero File Upload Required · Live SQLite Peer Index
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            How much margin are you silently losing to{" "}
            <span className="text-rose-400">supplier billing errors</span>?
          </h1>
          <p className="text-sm leading-relaxed text-[#9ba5bc]">
            Most Shopify &amp; Amazon brands audit fewer than 25% of supplier
            invoices line-by-line against POs and 3PL dock counts. Plug in 4
            numbers below to expose your hidden annual leakage and benchmark
            against peer e-com ops teams.
          </p>
        </div>

        {/* Interactive Calculator + Results */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 panel p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#1f2638] pb-3">
              <h2 className="text-sm font-bold text-white">
                Your Operations Profile
              </h2>
              <span className="text-[11px] font-mono text-[#7f8aa5]">
                100% Anonymous
              </span>
            </div>

            {/* Monthly PO Spend */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-[#c9d3eb]">
                  Monthly Inventory / PO Spend
                </span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {fmtUsd(monthlyPoSpend)}/mo
                </span>
              </div>
              <input
                type="range"
                min={15000}
                max={1000000}
                step={5000}
                value={monthlyPoSpend}
                onChange={(e) => {
                  setMonthlyPoSpend(Number(e.target.value));
                  setSavedBreakdown(null);
                }}
                className="w-full accent-indigo-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#6d7894] font-mono">
                <span>$15k/mo</span>
                <span>$250k/mo</span>
                <span>$1M/mo</span>
              </div>
            </div>

            {/* Monthly Invoices */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-[#c9d3eb]">
                  Supplier Invoices per Month
                </span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {monthlyInvoices} invoices
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={150}
                step={1}
                value={monthlyInvoices}
                onChange={(e) => {
                  setMonthlyInvoices(Number(e.target.value));
                  setSavedBreakdown(null);
                }}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            {/* Fulfillment Stack */}
            <div>
              <div className="text-xs font-semibold text-[#c9d3eb] mb-2">
                Primary Receiving / Warehouse Stack
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["3pl", "3PL (ShipBob)"],
                    ["amazon_fba", "Amazon FBA"],
                    ["in_house", "Own Warehouse"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setFulfillmentModel(key);
                      setSavedBreakdown(null);
                    }}
                    className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold cursor-pointer transition ${
                      fulfillmentModel === key
                        ? "border-indigo-500 bg-indigo-500/15 text-white"
                        : "border-[#252e44] bg-[#0a0d15] text-[#8f9bb4] hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Overseas Mix */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-[#c9d3eb]">
                  Overseas / Import Supplier Share
                </span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {overseasSupplierPct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={overseasSupplierPct}
                onChange={(e) => {
                  setOverseasSupplierPct(Number(e.target.value));
                  setSavedBreakdown(null);
                }}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            {/* Manual Audit Rate */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-[#c9d3eb]">
                  Invoices Line-Audited Manually Today
                </span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {manualAuditRatePct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={manualAuditRatePct}
                onChange={(e) => {
                  setManualAuditRatePct(Number(e.target.value));
                  setSavedBreakdown(null);
                }}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="text-[10px] text-[#737f99] mt-1">
                Lower audit coverage = higher unrecovered overcharges; higher
                manual coverage = more ops hours burned in Excel.
              </div>
            </div>

            {/* Hourly Rate */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <label className="text-xs font-semibold text-[#c9d3eb]">
                Ops / Finance Blended Hourly Cost ($)
              </label>
              <input
                type="number"
                min={15}
                max={250}
                value={opsHourlyRate}
                onChange={(e) => {
                  setOpsHourlyRate(Number(e.target.value) || 45);
                  setSavedBreakdown(null);
                }}
                className="field-input w-24 px-2.5 py-1.5 text-right font-mono text-xs"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveBenchmark}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
            >
              <Database className="h-4 w-4" />
              {saving
                ? "Logging to Live Benchmark Index..."
                : savedId
                  ? "Saved to Live SQLite Benchmark Index ✓"
                  : "Benchmark Me & Log Anonymously to Index"}
            </button>
          </div>

          {/* Exposed Cost Breakdown */}
          <div className="lg:col-span-7 space-y-5">
            <div className="panel p-6 border-rose-500/40 bg-gradient-to-br from-rose-950/35 via-[#0f131c] to-[#0f131c] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                    <TrendingDown className="h-4 w-4" />
                    Exposed Hidden Supplier Margin Leakage
                  </div>
                  <div className="mt-2 flex items-baseline gap-2.5">
                    <span className="text-4xl font-extrabold tabular-nums text-white sm:text-5xl">
                      {fmtUsd(active.totalAnnualLeakage)}
                    </span>
                    <span className="text-sm font-semibold text-rose-300">
                      / year ({active.estimatedLeakRatePct}% of PO spend)
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-[#b7c2dc]">
                    Plus{" "}
                    <strong className="text-amber-300">
                      {active.hoursWastedMonthly} hrs/mo ({fmtUsd(active.laborCostAnnual)}/yr)
                    </strong>{" "}
                    in manual spreadsheet checking · Higher risk than{" "}
                    <strong className="text-white">
                      {active.peerPercentile}%
                    </strong>{" "}
                    of benchmarked e-com brands.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCard}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2f3952] bg-[#141a29] px-3 py-1.5 text-xs font-semibold text-white hover:border-indigo-400 cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied Card!" : "Copy Result"}
                </button>
              </div>

              {/* 5-Bucket Breakdown Bars */}
              <div className="space-y-3 pt-2 border-t border-[#222a3d]">
                {bars.map((bar) => {
                  const pct =
                    active.totalAnnualLeakage > 0
                      ? Math.round((bar.val / active.totalAnnualLeakage) * 100)
                      : 0;
                  return (
                    <div key={bar.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#d2dcf2] font-medium">
                          {bar.label}
                        </span>
                        <span className="font-mono font-bold text-white tabular-nums">
                          {fmtUsd(bar.val)}/yr{" "}
                          <span className="text-[#7c87a1] font-normal">
                            ({pct}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#151c2b] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${bar.color}`}
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Monthly vs Payback Strip */}
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="panel-elevated p-3">
                  <div className="text-[11px] text-[#8490aa]">Monthly Leak</div>
                  <div className="mt-0.5 text-lg font-extrabold tabular-nums text-rose-300">
                    {fmtUsd(active.monthlyLeakage)}/mo
                  </div>
                </div>
                <div className="panel-elevated p-3">
                  <div className="text-[11px] text-[#8490aa]">Excel Drag</div>
                  <div className="mt-0.5 text-lg font-extrabold tabular-nums text-amber-300">
                    {active.hoursWastedMonthly} hrs/mo
                  </div>
                </div>
                <div className="panel-elevated p-3 border-emerald-500/35">
                  <div className="text-[11px] text-emerald-300">
                    DockCheck Payback
                  </div>
                  <div className="mt-0.5 text-lg font-extrabold tabular-nums text-emerald-300">
                    {active.paybackDaysOnAnnualPlan}{" "}
                    {active.paybackDaysOnAnnualPlan === 1 ? "day" : "days"}
                  </div>
                </div>
              </div>
            </div>

            {/* Free Utility -> Paid Automated Recurring Fix Gate Card */}
            <div className="panel p-5 border-indigo-500/45 bg-gradient-to-r from-indigo-950/45 via-[#101522] to-emerald-950/30 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Stop Bleeding {fmtUsd(active.monthlyLeakage)}/mo — Automate the Recurring Fix
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#c6d1ea]">
                    This benchmark calculator is 100% free. The{" "}
                    <strong className="text-white">
                      automated recurring fix
                    </strong>{" "}
                    — unlimited 2-way/3-way PDF &amp; CSV audits, 1-click Dispute
                    Proof Packets, QuickBooks/Xero Clean AP exports, duplicate
                    blocking, and Slack/Email overdue credit chasers — lives in
                    DockCheck Founding Operator ($49/mo or $299/yr).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/audit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition"
                >
                  Test 1 Real Invoice Free (See Your Exact $)
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/audit?upgrade=1&plan=founder_annual"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/50 bg-indigo-600/20 px-4 py-2.5 text-xs font-bold text-indigo-200 hover:bg-indigo-600/35 transition"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Unlock Automated Recurring Fix ($299/yr)
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Live SQLite Anonymized Benchmark Index */}
        <section className="panel p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2638] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">
                  Live Anonymized E-Commerce Supplier Leakage Index
                </h2>
                <p className="text-xs text-[#8692ac]">
                  Aggregated directly from DockCheck SQLite benchmark runs &amp; real supplier audits.
                </p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-300">
              {aggregate?.totalBenchmarksRun || 0} benchmarks ·{" "}
              {aggregate?.totalAuditedInvoicesAllTime || 0} real invoices audited
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="panel-elevated p-4">
              <div className="text-[11px] uppercase font-bold text-[#8591ab]">
                Median Annual Leak
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums text-white">
                {fmtUsd(aggregate?.medianAnnualLeakage || 28450)}
              </div>
            </div>
            <div className="panel-elevated p-4">
              <div className="text-[11px] uppercase font-bold text-[#8591ab]">
                Avg Invoice Error Rate
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums text-rose-300">
                {(aggregate?.avgLeakRatePct || 2.15).toFixed(2)}%
              </div>
            </div>
            <div className="panel-elevated p-4">
              <div className="text-[11px] uppercase font-bold text-[#8591ab]">
                Hidden Cost Exposed
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums text-amber-300">
                {fmtUsd(aggregate?.totalHiddenLeakageExposed || 0)}
              </div>
            </div>
            <div className="panel-elevated p-4">
              <div className="text-[11px] uppercase font-bold text-[#8591ab]">
                Real Overcharges Caught
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums text-emerald-300">
                {fmtUsd(aggregate?.totalRealOverchargesCaught || 0)}
              </div>
            </div>
          </div>

          {aggregate && aggregate.recentBenchmarks.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#7f8aa5]">
                Recent Anonymous Benchmark Submissions
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {aggregate.recentBenchmarks.slice(0, 6).map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between rounded-lg border border-[#1f2638] bg-[#0a0d15] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono uppercase text-indigo-300 mr-2">
                        {row.fulfillmentModel}
                      </span>
                      <span className="text-[#9aa5be]">
                        {fmtUsd(row.monthlyPoSpend)}/mo PO spend
                      </span>
                    </div>
                    <div className="font-mono font-bold text-rose-300 tabular-nums">
                      {fmtUsd(row.totalAnnualLeakage)}/yr ({row.estimatedLeakRatePct}%)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
