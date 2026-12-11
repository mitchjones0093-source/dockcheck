"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Lock,
  Mail,
  Printer,
  RefreshCw,
  Share2,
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
import type {
  ChecklistItem,
  DisputeScriptItem,
} from "@/lib/lead-magnet/kit-content";

const KIT_STORAGE_KEY = "dockcheck_unlocked_kit_token";

interface UnlockedKitState {
  lead: {
    id: string;
    email: string;
    companyName: string | null;
    kitToken: string;
    fulfillmentModel: "3pl" | "amazon_fba" | "in_house";
    totalAnnualLeakage: number;
    estimatedLeakRatePct: number;
    breakdown: BenchmarkLeakBreakdown;
    updatedAt: string;
  };
  kitUrls: {
    reportUrl: string;
    absoluteReportUrl: string;
    xlsxUrl: string;
    scriptsUrl: string;
  };
  scripts: DisputeScriptItem[];
  checklist: ChecklistItem[];
  isExisting?: boolean;
  emailDelivery?: { delivered: boolean; provider: string };
}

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

  // Lead magnet form & unlocked vault state
  const [leadEmail, setLeadEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [honeypotWebsite, setHoneypotWebsite] = useState("");
  const [utmParams, setUtmParams] = useState<{
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    referrer: string | null;
  }>({
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    referrer: null,
  });

  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockedKit, setUnlockedKit] = useState<UnlockedKitState | null>(null);
  const [slidersDirtySinceUnlock, setSlidersDirtySinceUnlock] = useState(false);
  const [activeScriptIdx, setActiveScriptIdx] = useState(0);
  const [copiedScriptId, setCopiedScriptId] = useState<string | null>(null);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [downloadingAsset, setDownloadingAsset] = useState<
    "xlsx" | "scripts" | null
  >(null);
  const [downloadedAsset, setDownloadedAsset] = useState<
    "xlsx" | "scripts" | null
  >(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/benchmark", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.aggregate) setAggregate(d.aggregate);
      })
      .catch(() => {});

    // Capture UTM params & referrer for founder attribution
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      setUtmParams({
        utmSource: sp.get("utm_source"),
        utmMedium: sp.get("utm_medium"),
        utmCampaign: sp.get("utm_campaign"),
        referrer: document.referrer || null,
      });

      // Restore previously unlocked Kit in this browser if present
      const storedToken = window.localStorage.getItem(KIT_STORAGE_KEY);
      if (storedToken) {
        fetch(
          `/api/lead-magnet/capture?token=${encodeURIComponent(storedToken)}`,
          { cache: "no-store" }
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.lead?.kitToken) {
              setUnlockedKit(d);
              setLeadEmail(d.lead.email || "");
              setCompanyName(d.lead.companyName || "");
            }
          })
          .catch(() => {});
      }
    }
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

  function markSlidersChanged() {
    setSavedBreakdown(null);
    if (unlockedKit) setSlidersDirtySinceUnlock(true);
  }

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

  async function handleUnlockKit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setUnlockError(null);
    const trimmedEmail = leadEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setUnlockError("Please enter a valid email address to unlock your Kit.");
      return;
    }

    setUnlocking(true);
    try {
      const res = await fetch("/api/lead-magnet/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          companyName: companyName.trim(),
          website: honeypotWebsite,
          ...inputParams,
          ...utmParams,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not unlock your Kit.");
      }
      if (data.blocked) {
        return;
      }

      setUnlockedKit({
        lead: data.lead,
        kitUrls: data.kitUrls,
        scripts: data.scripts,
        checklist: data.checklist,
        isExisting: data.isExisting,
        emailDelivery: data.emailDelivery,
      });
      setSavedBreakdown(data.lead.breakdown);
      if (data.aggregate) setAggregate(data.aggregate);
      setSlidersDirtySinceUnlock(false);

      if (typeof window !== "undefined" && data.lead?.kitToken) {
        window.localStorage.setItem(KIT_STORAGE_KEY, data.lead.kitToken);
      }
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : "Could not unlock your Kit."
      );
    } finally {
      setUnlocking(false);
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

  async function handleCopyScript(script: DisputeScriptItem) {
    const full = `Subject: ${script.subject}\n\n${script.body}`;
    await navigator.clipboard.writeText(full);
    setCopiedScriptId(script.id);
    setTimeout(() => setCopiedScriptId(null), 2000);
  }

  async function handleDownloadAsset(kind: "xlsx" | "scripts") {
    if (!unlockedKit) return;
    setDownloadError(null);
    setDownloadingAsset(kind);
    try {
      const url =
        kind === "xlsx"
          ? unlockedKit.kitUrls.xlsxUrl
          : unlockedKit.kitUrls.scriptsUrl;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Download failed (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/i);
      const fallbackName =
        kind === "xlsx"
          ? "DockCheck-3-Way-Match-Kit.xlsx"
          : "DockCheck-Supplier-Dispute-Scripts.txt";
      const filename = match?.[1] || fallbackName;

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      setDownloadedAsset(kind);
      setTimeout(() => {
        setDownloadedAsset((prev) => (prev === kind ? null : prev));
      }, 3000);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : "Could not download file."
      );
    } finally {
      setDownloadingAsset(null);
    }
  }

  async function handleCopyShareUrl() {
    if (!unlockedKit) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${unlockedKit.kitUrls.reportUrl}`
        : unlockedKit.kitUrls.absoluteReportUrl;
    await navigator.clipboard.writeText(url);
    setCopiedShareLink(true);
    setTimeout(() => setCopiedShareLink(false), 2000);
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

  const activeScript = unlockedKit?.scripts?.[activeScriptIdx] || null;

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
                Free Benchmark + Dispute Kit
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
            Free Live Calculator · Personalized 4-Tab Excel Kit · 5 Dispute Scripts
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            How much margin are you silently losing to{" "}
            <span className="text-rose-400">supplier billing errors</span>?
          </h1>
          <p className="text-sm leading-relaxed text-[#9ba5bc]">
            Most Shopify &amp; Amazon brands audit fewer than 25% of supplier
            invoices line-by-line against POs and 3PL dock counts. Dial in your
            numbers below to expose your hidden annual leakage, then unlock your
            free <strong className="text-white">Supplier Leakage &amp; Dispute Kit</strong>{" "}
            (formula-driven Excel 3-way match template, printable CFO report, and
            5 dispute email scripts).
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
                Instant Live Model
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
                  markSlidersChanged();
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
                  markSlidersChanged();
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
                      markSlidersChanged();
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
                  markSlidersChanged();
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
                  markSlidersChanged();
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
                  markSlidersChanged();
                }}
                className="field-input w-24 px-2.5 py-1.5 text-right font-mono text-xs"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveBenchmark}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2c3650] bg-[#131927] px-4 py-2.5 text-xs font-semibold text-[#cbd5eb] hover:border-indigo-400 hover:text-white cursor-pointer disabled:opacity-60"
            >
              <Database className="h-3.5 w-3.5 text-indigo-400" />
              {saving
                ? "Logging to Live Benchmark Index..."
                : savedId
                  ? "Logged Anonymously to Peer Index ✓"
                  : "Log Anonymously to Peer Index (No Email)"}
            </button>
          </div>

          {/* Exposed Cost Breakdown + Soft-Gated Kit */}
          <div className="lg:col-span-7 space-y-5">
            {/* Ungated Breakdown Card */}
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
                      {active.hoursWastedMonthly} hrs/mo (
                      {fmtUsd(active.laborCostAnnual)}/yr)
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

            {/* LEAD MAGNET: Soft-Gated Supplier Leakage & Dispute Kit */}
            {!unlockedKit ? (
              <div
                id="kit"
                className="panel p-6 border-indigo-500/50 bg-gradient-to-br from-indigo-950/50 via-[#101522] to-emerald-950/25 space-y-5"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Free Downloadable Recovery Kit — Personalized to{" "}
                    {fmtUsd(active.totalAnnualLeakage)}/yr
                  </div>
                  <h2 className="text-lg font-extrabold text-white">
                    Unlock Your Supplier Leakage &amp; Dispute Kit
                  </h2>
                  <p className="text-xs leading-relaxed text-[#b9c5df]">
                    Get the exact spreadsheets, CFO brief, and word-for-word
                    supplier dispute templates built for{" "}
                    <strong className="text-white">
                      {fulfillmentModel === "amazon_fba"
                        ? "Amazon FBA"
                        : fulfillmentModel === "3pl"
                          ? "3PL"
                          : "in-house warehouse"}
                    </strong>{" "}
                    brands to start clawing back{" "}
                    <strong className="text-emerald-300">
                      {fmtUsd(active.monthlyLeakage)}/mo
                    </strong>{" "}
                    today.
                  </p>
                </div>

                {/* 3 Deliverable Preview Pills */}
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#25304a] bg-[#0b101b]/90 p-3 space-y-1">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                    <div className="text-xs font-bold text-white">
                      4-Tab Excel Kit (.xlsx)
                    </div>
                    <div className="text-[11px] text-[#8d9ab5] leading-snug">
                      Live 3-way match formulas, 12-point SOP checklist &amp;
                      dispute tracker.
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#25304a] bg-[#0b101b]/90 p-3 space-y-1">
                    <Printer className="h-4 w-4 text-indigo-400" />
                    <div className="text-xs font-bold text-white">
                      CFO Leakage Report
                    </div>
                    <div className="text-[11px] text-[#8d9ab5] leading-snug">
                      Shareable Print-to-PDF executive brief to forward to your
                      founder/CFO.
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#25304a] bg-[#0b101b]/90 p-3 space-y-1">
                    <FileText className="h-4 w-4 text-amber-400" />
                    <div className="text-xs font-bold text-white">
                      5 Dispute Email Scripts
                    </div>
                    <div className="text-[11px] text-[#8d9ab5] leading-snug">
                      Copy-ready templates for price hikes, short-ships,
                      surcharges &amp; chases.
                    </div>
                  </div>
                </div>

                {/* Email Capture Form */}
                <form onSubmit={handleUnlockKit} className="space-y-3">
                  {/* Hidden honeypot for spam bots */}
                  <input
                    type="text"
                    name="website"
                    value={honeypotWebsite}
                    onChange={(e) => setHoneypotWebsite(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="hidden"
                  />

                  <div className="grid gap-2.5 sm:grid-cols-12">
                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-semibold text-[#c9d3eb] mb-1">
                        Work Email <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        placeholder="you@yourbrand.com"
                        className="field-input w-full px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-[#c9d3eb] mb-1">
                        Brand / Company{" "}
                        <span className="text-[#727e99] font-normal">
                          (optional)
                        </span>
                      </label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="e.g. Ridge Supply Co."
                        className="field-input w-full px-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  {unlockError && (
                    <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                      {unlockError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={unlocking}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-500 shadow-lg shadow-emerald-950/50 transition cursor-pointer disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" />
                    {unlocking
                      ? "Generating Your Personalized Kit..."
                      : "Unlock Free Excel Kit, CFO Report & 5 Dispute Scripts"}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7f8ba6]">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3 w-3 text-indigo-400" />
                      Instant browser unlock + permanent copy emailed to you.
                    </span>
                    <span>Zero spam · 1-click unsubscribe anytime.</span>
                  </div>
                </form>
              </div>
            ) : (
              /* UNLOCKED KIT VAULT */
              <div
                id="kit"
                className="panel p-6 border-emerald-500/50 bg-gradient-to-br from-emerald-950/35 via-[#0f141e] to-indigo-950/30 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#20303a] pb-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Kit Unlocked for {unlockedKit.lead.companyName || unlockedKit.lead.email}
                    </div>
                    <h2 className="mt-1 text-lg font-extrabold text-white">
                      Your Supplier Leakage &amp; Dispute Kit Is Ready
                    </h2>
                    <p className="mt-0.5 text-xs text-[#a5b5cc]">
                      {unlockedKit.isExisting
                        ? "Updated with your latest benchmark inputs."
                        : `Sent permanent links to ${unlockedKit.lead.email}.`}
                    </p>
                  </div>

                  {slidersDirtySinceUnlock && (
                    <button
                      type="button"
                      onClick={() => handleUnlockKit()}
                      disabled={unlocking}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${unlocking ? "animate-spin" : ""}`}
                      />
                      {unlocking
                        ? "Updating..."
                        : "Sync Kit to Updated Sliders"}
                    </button>
                  )}
                </div>

                {/* Primary Deliverable Action Buttons */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => handleDownloadAsset("xlsx")}
                    disabled={downloadingAsset === "xlsx"}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-500/45 bg-emerald-600/20 p-3.5 text-left hover:bg-emerald-600/30 transition cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center justify-between w-full">
                      <FileSpreadsheet className="h-5 w-5 text-emerald-300" />
                      {downloadedAsset === "xlsx" ? (
                        <Check className="h-4 w-4 text-emerald-300" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-emerald-300" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">
                        {downloadingAsset === "xlsx"
                          ? "Generating Excel..."
                          : downloadedAsset === "xlsx"
                            ? "Excel Kit Downloaded ✓"
                            : "Download Excel Kit (.xlsx)"}
                      </div>
                      <div className="text-[11px] text-emerald-200/80">
                        4 formula-driven tabs
                      </div>
                    </div>
                  </button>

                  <Link
                    href={unlockedKit.kitUrls.reportUrl}
                    target="_blank"
                    className="flex flex-col justify-between gap-2 rounded-xl border border-indigo-400/45 bg-indigo-600/20 p-3.5 hover:bg-indigo-600/30 transition"
                  >
                    <div className="flex items-center justify-between">
                      <Printer className="h-5 w-5 text-indigo-300" />
                      <ExternalLink className="h-3.5 w-3.5 text-indigo-300" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">
                        Open CFO Report (PDF)
                      </div>
                      <div className="text-[11px] text-indigo-200/80">
                        Print or forward to team
                      </div>
                    </div>
                  </Link>

                  <button
                    type="button"
                    onClick={() => handleDownloadAsset("scripts")}
                    disabled={downloadingAsset === "scripts"}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 p-3.5 text-left hover:bg-amber-500/25 transition cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center justify-between w-full">
                      <FileText className="h-5 w-5 text-amber-300" />
                      {downloadedAsset === "scripts" ? (
                        <Check className="h-4 w-4 text-emerald-300" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-amber-300" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">
                        {downloadingAsset === "scripts"
                          ? "Downloading Scripts..."
                          : downloadedAsset === "scripts"
                            ? "Scripts Downloaded ✓"
                            : "Download Scripts (.txt)"}
                      </div>
                      <div className="text-[11px] text-amber-200/80">
                        5 emails + 12-pt checklist
                      </div>
                    </div>
                  </button>
                </div>

                {downloadError && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                    {downloadError}
                  </div>
                )}

                {/* Shareable CFO Link Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#243047] bg-[#0a0e17] px-3.5 py-2.5 text-xs">
                  <div className="truncate text-[#9ba8c4]">
                    <span className="font-semibold text-white mr-1.5">
                      Private CFO Share Link:
                    </span>
                    <span className="font-mono text-[11px] text-indigo-300">
                      {unlockedKit.kitUrls.reportUrl}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyShareUrl}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#303d5a] bg-[#141c2d] px-2.5 py-1 text-[11px] font-semibold text-white hover:border-indigo-400 cursor-pointer shrink-0"
                  >
                    {copiedShareLink ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Share2 className="h-3 w-3" />
                    )}
                    {copiedShareLink ? "Copied Link!" : "Copy Share Link"}
                  </button>
                </div>

                {/* Interactive 5 Dispute Email Scripts Tabs */}
                {unlockedKit.scripts && unlockedKit.scripts.length > 0 && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#9db0d1]">
                        5 Copy-Ready Supplier Dispute Scripts
                      </div>
                      {activeScript && (
                        <button
                          type="button"
                          onClick={() => handleCopyScript(activeScript)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-600/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-600/35 cursor-pointer"
                        >
                          {copiedScriptId === activeScript.id ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedScriptId === activeScript.id
                            ? "Copied Email!"
                            : "Copy Script"}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {unlockedKit.scripts.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setActiveScriptIdx(idx)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition ${
                            activeScriptIdx === idx
                              ? "border-indigo-500 bg-indigo-500/20 text-white"
                              : "border-[#252e44] bg-[#0a0d15] text-[#8f9bb4] hover:text-white"
                          }`}
                        >
                          {s.leakType}
                        </button>
                      ))}
                    </div>

                    {activeScript && (
                      <div className="rounded-xl border border-[#222c42] bg-[#090d16] p-4 space-y-2.5">
                        <div className="text-xs font-bold text-white">
                          {activeScript.title}
                        </div>
                        <div className="text-[11px] text-[#8593b0]">
                          {activeScript.whenToUse}
                        </div>
                        <div className="rounded-lg bg-[#111726] border border-[#1f2940] px-3 py-1.5 text-xs font-mono text-indigo-200">
                          Subject: {activeScript.subject}
                        </div>
                        <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#cfd9ee] max-h-56 overflow-y-auto pr-1">
                          {activeScript.body}
                        </pre>
                      </div>
                    )}
                  </div>
                )}

                {/* Seamless Bridge to Core Paid/Free Product */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/40 bg-indigo-950/40 p-4">
                  <div>
                    <div className="text-xs font-bold text-white">
                      Want to skip Excel &amp; audit 1 real supplier invoice in 60 seconds?
                    </div>
                    <div className="text-[11px] text-[#aebbd6]">
                      Your email ({unlockedKit.lead.email}) is already linked to
                      your workspace — upload a real PO + Invoice free.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href="/audit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition"
                    >
                      Test 1 Real Invoice Free
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href="/audit?upgrade=1&plan=founder_annual"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/50 bg-indigo-600/20 px-3.5 py-2 text-xs font-bold text-indigo-200 hover:bg-indigo-600/35 transition"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Automate ($299/yr)
                    </Link>
                  </div>
                </div>
              </div>
            )}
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
                  Aggregated directly from DockCheck SQLite benchmark runs &amp;
                  real supplier audits.
                </p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-300">
              {aggregate?.totalBenchmarksRun || 0} benchmarks ·{" "}
              {aggregate?.totalAuditedInvoicesAllTime || 0} real invoices
              audited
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
                      {fmtUsd(row.totalAnnualLeakage)}/yr (
                      {row.estimatedLeakRatePct}%)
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
