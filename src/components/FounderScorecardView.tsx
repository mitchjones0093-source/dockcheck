"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Bell,
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import type { FounderScorecard } from "@/lib/types";

const CADENCE_DAYS = [1, 3, 6, 9, 12, 14] as const;

function deltaStr(curr: number, prev: number, money = false): string {
  const diff = curr - prev;
  const sign = diff >= 0 ? "+" : "-";
  const abs = Math.abs(diff);
  return money
    ? `${sign}$${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
    : `${sign}${abs}`;
}

export function FounderScorecardView() {
  const [passphrase, setPassphrase] = useState("");
  const [scorecard, setScorecard] = useState<FounderScorecard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [cronResult, setCronResult] = useState<string | null>(null);

  // Every-3-Days Snapshot Logger
  const [snapDay, setSnapDay] = useState<number>(1);
  const [snapHeadline, setSnapHeadline] = useState("");
  const [snapNotes, setSnapNotes] = useState("");
  const [savingSnap, setSavingSnap] = useState(false);

  async function loadScorecard(pass: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/founder/scorecard", {
        headers: { "x-founder-passphrase": pass },
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unauthorized");
      setScorecard(data.scorecard);

      // Auto-advance suggested next 3-day cadence checkpoint
      const existingDays = (data.scorecard.snapshots || []).map(
        (s: { dayNumber: number }) => s.dayNumber
      );
      const nextDay =
        CADENCE_DAYS.find((d) => !existingDays.includes(d)) || 14;
      setSnapDay(nextDay);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
      setScorecard(null);
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    await loadScorecard(passphrase);
  }

  async function handleRecordSnapshot(e: React.FormEvent) {
    e.preventDefault();
    setSavingSnap(true);
    try {
      const res = await fetch("/api/founder/scorecard", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-founder-passphrase": passphrase,
        },
        body: JSON.stringify({
          action: "record_snapshot",
          dayNumber: snapDay,
          headline: snapHeadline || `Day ${snapDay} Public Check-In`,
          notes: snapNotes,
        }),
      });
      const data = await res.json();
      if (res.ok && data.scorecard) {
        setScorecard(data.scorecard);
        setSnapHeadline("");
        setSnapNotes("");
        const existingDays = (data.scorecard.snapshots || []).map(
          (s: { dayNumber: number }) => s.dayNumber
        );
        const nextDay =
          CADENCE_DAYS.find((d) => !existingDays.includes(d)) || 14;
        setSnapDay(nextDay);
      }
    } finally {
      setSavingSnap(false);
    }
  }

  async function triggerCron(
    action: "overdue_sweep" | "weekly_digest" | "lead_drip_sweep"
  ) {
    setCronResult(null);
    const res = await fetch("/api/founder/scorecard", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-founder-passphrase": passphrase,
      },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (res.ok) {
      setCronResult(`${action}: ${JSON.stringify(data.result)}`);
      if (action === "lead_drip_sweep") {
        await loadScorecard(passphrase);
      }
    } else {
      setCronResult(data.error || "Failed");
    }
  }

  async function handleExportLeadsCsv() {
    try {
      const res = await fetch("/api/founder/leads/csv", {
        headers: { "x-founder-passphrase": passphrase },
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dockcheck-leads-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download error
    }
  }

  async function copyBeforeAfterPost() {
    if (!scorecard) return;
    const latest = scorecard.snapshots[0];
    const prev = scorecard.snapshots[1];

    const header = latest
      ? `DockCheck — Day ${latest.dayNumber} of 14 Build-in-Public Log (${latest.headline})`
      : `DockCheck — 14-Day Payment Validation Update (Start: ${scorecard.sprintStartDate})`;

    const lines = [
      header,
      ``,
      `Transparent Before -> After Metrics (direct from SQLite):`,
      prev && latest
        ? `• Free Leakage Benchmarks Run: ${prev.benchmarkRuns} -> ${latest.benchmarkRuns} (${deltaStr(latest.benchmarkRuns, prev.benchmarkRuns)})`
        : `• Free Leakage Benchmarks Run: ${scorecard.benchmarkRuns} ($${Math.round(scorecard.totalHiddenLeakageExposed).toLocaleString("en-US")} hidden cost exposed)`,
      prev && latest
        ? `• Real Supplier Invoices Audited: ${prev.realUploads} -> ${latest.realUploads} (${deltaStr(latest.realUploads, prev.realUploads)})`
        : `• Real Supplier Invoices Audited: ${scorecard.realUploads} (${scorecard.sampleRuns} sample audits)`,
      prev && latest
        ? `• Real Overcharges Caught: $${Math.round(prev.realOverchargesDetected).toLocaleString("en-US")} -> $${Math.round(latest.realOverchargesDetected).toLocaleString("en-US")} (${deltaStr(latest.realOverchargesDetected, prev.realOverchargesDetected, true)})`
        : `• Real Overcharges Caught: $${scorecard.totalOverchargesDetected.toFixed(2)}`,
      prev && latest
        ? `• Stripe Checkouts -> Paid Customers: ${prev.paidWorkspaces} -> ${latest.paidWorkspaces} / ${scorecard.paidTarget} target ($${latest.cashCollected.toFixed(0)} cash collected)`
        : `• Stripe Checkouts: ${scorecard.checkoutStarts} | Paid Customers: ${scorecard.paidWorkspaces} / ${scorecard.paidTarget} ($${scorecard.arrCashEstimate.toFixed(0)} cash)`,
      `• Day-14 Keep-or-Kill Status: ${scorecard.gateStatus}`,
    ];

    if (latest?.notes) {
      lines.push(``, `Raw learnings: ${latest.notes}`);
    }

    lines.push(
      ``,
      `Free zero-signup Supplier Margin Leakage Calculator: /benchmark`
    );

    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const pct = scorecard
    ? Math.min(
        100,
        Math.round((scorecard.paidWorkspaces / scorecard.paidTarget) * 100)
      )
    : 0;

  const latestSnap = scorecard?.snapshots[0] || null;
  const prevSnap = scorecard?.snapshots[1] || null;

  return (
    <div className="min-h-screen bg-[#080a0f] text-[#f4f6fb]">
      <header className="border-b border-[#1d2333] bg-[#080a0f]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/audit"
              className="inline-flex items-center gap-1.5 text-xs text-[#919cb5] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Workspace
            </Link>
            <span className="text-[#2c354c]">/</span>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4.5 w-4.5 text-indigo-400" />
              <span className="text-sm font-bold">
                DockCheck Founder Kill-Gate &amp; 3-Day Public Log
              </span>
            </div>
          </div>

          {scorecard && (
            <div className="flex items-center gap-2">
              <button
                onClick={copyBeforeAfterPost}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "Copied Post!" : "Copy Before/After Public Post"}
              </button>
              <button
                onClick={() => loadScorecard(passphrase)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8">
        {!scorecard ? (
          <form
            onSubmit={handleUnlock}
            className="panel mx-auto max-w-md p-6 space-y-4 mt-10"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                <KeyRound className="h-4.5 w-4.5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-white">
                  Founder Kill-Gate Scorecard
                </h1>
                <p className="text-xs text-[#8893ad]">
                  Enter your `FOUNDER_PASSPHRASE` (dev default: `dockcheck-founder`).
                </p>
              </div>
            </div>

            <input
              type="password"
              required
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Passphrase"
              className="field-input w-full px-3 py-2.5 text-sm"
            />

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
            >
              {loading ? "Checking..." : "Unlock Scorecard"}
            </button>
          </form>
        ) : (
          <div className="space-y-6">
            {/* Gate Progress Banner */}
            <div className="panel p-6 border-indigo-500/40">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                    Day-14 Keep-or-Kill Gate (OKR okr_de77f1383a2d)
                  </div>
                  <h1 className="mt-1 text-2xl font-extrabold tabular-nums">
                    {scorecard.paidWorkspaces} / {scorecard.paidTarget} Paying Customers
                  </h1>
                  <p className="mt-1 text-xs text-[#919cb5]">
                    Kill rule: If &lt;3 paying customers after 14 days of direct Reddit/HN/X distribution &amp; 20 buyer conversations, kill cleanly.
                  </p>
                </div>

                <span
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider ${
                    scorecard.gateStatus === "VALIDATED"
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                      : scorecard.gateStatus === "ON_TRACK"
                        ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-300"
                        : "border-amber-500/50 bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {scorecard.gateStatus.replace(/_/g, " ")}
                </span>
              </div>

              <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#151b29]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            {/* Revenue & Funnel Grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="panel p-4">
                <div className="text-[11px] uppercase font-bold text-emerald-300">
                  Cash Collected
                </div>
                <div className="mt-1 text-2xl font-extrabold tabular-nums">
                  ${scorecard.arrCashEstimate.toFixed(2)}
                </div>
                <div className="text-xs text-[#7d88a2]">
                  Est MRR: ${scorecard.mrrEstimate.toFixed(2)}/mo
                </div>
              </div>

              <div className="panel p-4">
                <div className="text-[11px] uppercase font-bold text-rose-300">
                  Lead Magnet &amp; Benchmark
                </div>
                <div className="mt-1 text-2xl font-extrabold tabular-nums">
                  {scorecard.totalLeadsCaptured} leads
                </div>
                <div className="text-xs text-[#7d88a2]">
                  {scorecard.benchmarkRuns} benchmarks · {scorecard.totalKitDownloads} kit downloads
                </div>
              </div>

              <div className="panel p-4">
                <div className="text-[11px] uppercase font-bold text-indigo-300">
                  Real Invoice Audits
                </div>
                <div className="mt-1 text-2xl font-extrabold tabular-nums">
                  {scorecard.realUploads} uploads
                </div>
                <div className="text-xs text-[#7d88a2]">
                  ${scorecard.totalOverchargesDetected.toFixed(2)} caught · {scorecard.sampleRuns} samples
                </div>
              </div>

              <div className="panel p-4">
                <div className="text-[11px] uppercase font-bold text-amber-300">
                  Checkout Intent
                </div>
                <div className="mt-1 text-2xl font-extrabold tabular-nums">
                  {scorecard.checkoutStarts} clicks
                </div>
                <div className="text-xs text-[#7d88a2]">
                  {scorecard.claimedWorkspaces} / {scorecard.totalWorkspaces} workspaces claimed
                </div>
              </div>
            </div>

            {/* Every-3-Days Transparent Before/After Public Sprint Log */}
            <div className="panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2638] pb-3">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4.5 w-4.5 text-emerald-400" />
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Every-3-Days Transparent Before/After Sprint Log
                    </h2>
                    <p className="text-xs text-[#8692ac]">
                      Snapshot live SQLite metrics on Day 1, 3, 6, 9, 12, and 14 to auto-generate public before/after updates.
                    </p>
                  </div>
                </div>
              </div>

              {/* Log New Snapshot Form */}
              <form
                onSubmit={handleRecordSnapshot}
                className="grid gap-3 md:grid-cols-12 items-end rounded-xl border border-[#202738] bg-[#0a0d15] p-3.5"
              >
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-[#8490aa] mb-1">
                    Sprint Day
                  </label>
                  <select
                    value={snapDay}
                    onChange={(e) => setSnapDay(Number(e.target.value))}
                    className="field-input w-full px-2.5 py-2 text-xs font-mono"
                  >
                    {CADENCE_DAYS.map((d) => (
                      <option key={d} value={d}>
                        Day {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-[10px] font-bold uppercase text-[#8490aa] mb-1">
                    Checkpoint Headline
                  </label>
                  <input
                    type="text"
                    value={snapHeadline}
                    onChange={(e) => setSnapHeadline(e.target.value)}
                    placeholder="e.g. Launched /benchmark on r/shopify"
                    className="field-input w-full px-2.5 py-2 text-xs"
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-[10px] font-bold uppercase text-[#8490aa] mb-1">
                    Raw Notes (Objections / Wins)
                  </label>
                  <input
                    type="text"
                    value={snapNotes}
                    onChange={(e) => setSnapNotes(e.target.value)}
                    placeholder="e.g. 12 DM convos, 2 asked for ShipBob CSV preset"
                    className="field-input w-full px-2.5 py-2 text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={savingSnap}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {savingSnap ? "Saving..." : "Log Day"}
                  </button>
                </div>
              </form>

              {/* Before vs After Delta Strip */}
              {latestSnap && prevSnap && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-2">
                    Latest Before → After Delta (Day {prevSnap.dayNumber} → Day {latestSnap.dayNumber})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                    <div>
                      <div className="text-[#95a4c2]">Benchmarks</div>
                      <div className="text-white font-bold">
                        {prevSnap.benchmarkRuns} → {latestSnap.benchmarkRuns} ({deltaStr(latestSnap.benchmarkRuns, prevSnap.benchmarkRuns)})
                      </div>
                    </div>
                    <div>
                      <div className="text-[#95a4c2]">Real Audits</div>
                      <div className="text-white font-bold">
                        {prevSnap.realUploads} → {latestSnap.realUploads} ({deltaStr(latestSnap.realUploads, prevSnap.realUploads)})
                      </div>
                    </div>
                    <div>
                      <div className="text-[#95a4c2]">Caught $</div>
                      <div className="text-white font-bold">
                        ${Math.round(prevSnap.realOverchargesDetected)} → ${Math.round(latestSnap.realOverchargesDetected)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#95a4c2]">Paid / Cash</div>
                      <div className="text-emerald-300 font-bold">
                        {prevSnap.paidWorkspaces} → {latestSnap.paidWorkspaces} (${latestSnap.cashCollected.toFixed(0)})
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Logged Snapshots Table */}
              {scorecard.snapshots.length === 0 ? (
                <p className="text-xs text-[#737f99]">
                  No sprint snapshots logged yet. Log Day 1 baseline now so Day 3 automatically computes your Before → After deltas!
                </p>
              ) : (
                <div className="space-y-2">
                  {scorecard.snapshots.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1f2638] bg-[#0a0d15] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-300 mr-2">
                          DAY {s.dayNumber}
                        </span>
                        <span className="font-semibold text-white">
                          {s.headline}
                        </span>
                        {s.notes && (
                          <span className="ml-2 text-[#8692ac]">— {s.notes}</span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#a7b2cb]">
                        <span>Bmk: {s.benchmarkRuns}</span>
                        <span>Audits: {s.realUploads}</span>
                        <span className="text-rose-300">
                          Caught: ${Math.round(s.realOverchargesDetected)}
                        </span>
                        <span className="text-emerald-300 font-bold">
                          Paid: {s.paidWorkspaces} (${s.cashCollected})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Captured Leads & Kit Pipeline */}
            <div className="panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2638] pb-3">
                <div className="flex items-center gap-2.5">
                  <Mail className="h-4.5 w-4.5 text-emerald-400" />
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Captured Leads &amp; Kit Pipeline ({scorecard.totalLeadsCaptured})
                    </h2>
                    <p className="text-xs text-[#8692ac]">
                      {scorecard.totalKitDownloads} total kit downloads ·{" "}
                      {scorecard.activeDripLeads} active in 2h Concierge / Day-2 / Day-5 drip sequence.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExportLeadsCsv}
                  disabled={scorecard.totalLeadsCaptured === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Leads CSV
                </button>
              </div>

              {scorecard.leads.length === 0 ? (
                <p className="text-xs text-[#737f99]">
                  No leads captured yet. Share <span className="font-mono text-indigo-300">/benchmark</span> to start capturing e-commerce ops/finance emails.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#1f2638] text-[10px] uppercase tracking-wider text-[#7e8aa6]">
                      <tr>
                        <th className="py-2 pr-3">Lead / Brand</th>
                        <th className="py-2 pr-3">Modeled Leak</th>
                        <th className="py-2 pr-3">Stack / Spend</th>
                        <th className="py-2 pr-3">Source</th>
                        <th className="py-2 pr-3">Drip Stage</th>
                        <th className="py-2 pr-3">Downloads</th>
                        <th className="py-2 text-right">Report</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#181f2f]">
                      {scorecard.leads.map((lead) => {
                        const dripLabel = lead.unsubscribedAt
                          ? "Unsubscribed"
                          : lead.dripStage === 0
                            ? "Day 0 Sent"
                            : lead.dripStage === 1
                              ? "2h Concierge Sent"
                              : lead.dripStage === 2
                                ? "Day 2 Sent"
                                : "Day 5 Done";
                        const utm = [lead.utmSource, lead.utmCampaign]
                          .filter(Boolean)
                          .join(" / ");
                        return (
                          <tr key={lead.id} className="hover:bg-[#0d121d]">
                            <td className="py-2.5 pr-3">
                              <div className="font-semibold text-white">
                                {lead.email}
                              </div>
                              <div className="text-[11px] text-[#7c88a3]">
                                {lead.companyName || "—"} ·{" "}
                                {lead.createdAt.slice(0, 10)}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono font-bold text-rose-300 tabular-nums">
                              ${Math.round(lead.totalAnnualLeakage).toLocaleString("en-US")}/yr
                              <div className="text-[10px] font-normal text-[#7c88a3]">
                                {lead.estimatedLeakRatePct}% of PO
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[11px] text-[#b4c0d9]">
                              <span className="uppercase text-indigo-300">
                                {lead.fulfillmentModel}
                              </span>
                              <div className="text-[10px] text-[#7c88a3]">
                                ${Math.round(lead.monthlyPoSpend / 1000)}k/mo ·{" "}
                                {lead.monthlyInvoices} inv
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[11px] text-[#9aa6c0]">
                              {utm || "direct"}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                  lead.unsubscribedAt
                                    ? "bg-rose-500/15 text-rose-300"
                                    : lead.dripStage >= 3
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : "bg-indigo-500/15 text-indigo-300"
                                }`}
                              >
                                {dripLabel}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[#c5d0e8]">
                              {lead.downloadCount}
                            </td>
                            <td className="py-2.5 text-right">
                              <Link
                                href={`/benchmark/report/${encodeURIComponent(lead.kitToken)}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 rounded border border-[#2b3650] bg-[#131a2a] px-2 py-1 text-[11px] font-semibold text-indigo-300 hover:border-indigo-400"
                              >
                                View
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Cron Controls */}
            <div className="panel p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Bell className="h-4.5 w-4.5 text-indigo-400" />
                <div>
                  <div className="text-sm font-bold text-white">
                    Automated Cron Alert &amp; Drip Worker Controls
                  </div>
                  <div className="text-xs text-[#8692ac]">
                    Manually fire an overdue dispute sweep, weekly digest, or lead follow-up drip right now.
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => triggerCron("lead_drip_sweep")}
                  className="rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25 cursor-pointer"
                >
                  Run Lead Drip Sweep
                </button>
                <button
                  onClick={() => triggerCron("overdue_sweep")}
                  className="rounded-lg border border-[#2a344d] bg-[#141a28] px-3 py-1.5 text-xs font-semibold text-white hover:border-amber-400 cursor-pointer"
                >
                  Run Overdue Dispute Sweep
                </button>
                <button
                  onClick={() => triggerCron("weekly_digest")}
                  className="rounded-lg border border-[#2a344d] bg-[#141a28] px-3 py-1.5 text-xs font-semibold text-white hover:border-emerald-400 cursor-pointer"
                >
                  Run Weekly Digest Now
                </button>
              </div>
              {cronResult && (
                <div className="w-full rounded-lg bg-[#0a0d15] border border-[#202738] px-3 py-2 font-mono text-xs text-emerald-300">
                  {cronResult}
                </div>
              )}
            </div>

            {/* Recent Funnel Events */}
            <div className="panel p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8e9ab4]">
                <Activity className="h-4 w-4 text-indigo-400" />
                Recent Funnel Telemetry ({scorecard.recentEvents.length})
              </div>
              {scorecard.recentEvents.length === 0 ? (
                <p className="text-xs text-[#727e98]">No events recorded yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {scorecard.recentEvents.map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between rounded-lg bg-[#0a0d15] border border-[#1d2436] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <TrendingUp className="h-3.5 w-3.5 text-indigo-400" />
                        <span className="font-mono font-semibold text-white">
                          {e.eventType}
                        </span>
                        <span className="font-mono text-[11px] text-[#7c87a1]">
                          {e.workspaceId}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 font-mono text-[11px]">
                        {e.valueDollars > 0 && (
                          <span className="text-emerald-300">
                            ${e.valueDollars.toFixed(2)}
                          </span>
                        )}
                        <span className="text-[#727e98]">
                          {e.createdAt.slice(0, 19).replace("T", " ")}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
