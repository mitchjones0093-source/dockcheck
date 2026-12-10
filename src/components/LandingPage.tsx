"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  PackageX,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";

const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "mitchjones0093@gmail.com";

export function LandingPage() {
  const router = useRouter();
  const [poFile, setPoFile] = useState<File | null>(null);
  const [receivingFile, setReceivingFile] = useState<File | null>(null);
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/funnel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventType: "landing_view" }),
    }).catch(() => {});
  }, []);

  async function handleRunSample() {
    setSampleLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/audits/sample", { method: "POST" });
      if (!res.ok) throw new Error("Could not load sample audit");
      router.push("/audit?sample=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sample failed");
      setSampleLoading(false);
    }
  }

  async function handleQuickAudit(e: React.FormEvent) {
    e.preventDefault();
    if (!poFile || !invoiceFile) {
      setError(
        "Attach at least a PO (CSV/XLSX) and a Supplier Invoice (PDF/CSV/XLSX) to run your free audit."
      );
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("poFile", poFile);
      if (receivingFile) fd.append("receivingFile", receivingFile);
      fd.append("invoiceFile", invoiceFile);

      const res = await fetch("/api/audits", { method: "POST", body: fd });
      const data = await res.json();
      if (res.status === 402) {
        router.push("/audit?upgrade=1");
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || "Audit failed");
      }
      router.push(`/audit?run=${encodeURIComponent(data.run.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setRunning(false);
    }
  }

  const leakTypes = [
    {
      icon: Receipt,
      title: "Silent Unit-Price Hikes",
      desc: "Factory bills $19.75/unit when your signed PO locked $18.00 — caught to the penny across every SKU.",
      example: "+$700.00 caught",
    },
    {
      icon: PackageX,
      title: "3PL & FBA Short-Ships",
      desc: "Attach ShipBob, ShipMonk, or Amazon FBA receiving CSVs to catch billed units that never hit the dock.",
      example: "30 units missing",
    },
    {
      icon: ShieldAlert,
      title: "Unordered / Ghost SKUs",
      desc: "Instant flag when a supplier bills extra SKUs or substitutions that were never authorized on your PO.",
      example: "Zero blind approvals",
    },
    {
      icon: AlertTriangle,
      title: "Surprise Surcharges",
      desc: "Surfaces unapproved air-freight, tariff, pallet, fuel, and rush fees buried at the bottom of PDF invoices.",
      example: "PDF + CSV parsed",
    },
    {
      icon: Copy,
      title: "Duplicate Invoices",
      desc: "Persistent SQLite audit history automatically blocks double-billing across weeks and accounting closes.",
      example: "100% blocked",
    },
    {
      icon: Bell,
      title: "Auto-Chase & Clean AP",
      desc: "1-click Dispute Proof Packets, Clean AP CSVs for QuickBooks/Xero, and Slack/Email overdue credit nudges.",
      example: "5-day chase alerts",
    },
  ];

  return (
    <div className="min-h-screen bg-[#080a0f] text-[#f4f6fb]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#1d2333] bg-[#080a0f]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-300">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">DockCheck</span>
              <span className="ml-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                E-Com AP Audit
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-[#9ba5bc] md:flex">
            <Link
              href="/benchmark"
              className="font-semibold text-rose-300 hover:text-rose-200 transition"
            >
              Free Leakage Benchmark
            </Link>
            <a href="#leaks" className="hover:text-white transition">
              What It Catches
            </a>
            <a href="#pricing" className="hover:text-white transition">
              Founding Pricing
            </a>
            <Link href="/audit" className="hover:text-white transition">
              Open Workspace
            </Link>
            <Link
              href="/founder"
              className="text-xs text-[#68738c] hover:text-[#9ba5bc] transition"
            >
              Founder
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleRunSample}
              disabled={sampleLoading}
              className="rounded-lg border border-[#2b344b] bg-[#131824] px-3.5 py-2 text-xs font-semibold text-white hover:border-indigo-400/60 hover:bg-[#192030] transition cursor-pointer disabled:opacity-60"
            >
              {sampleLoading ? "Loading..." : "Try Sample Audit"}
            </button>
            <Link
              href="/audit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
            >
              Launch App
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero + Above-the-Fold Live Dropzone */}
      <section className="mx-auto max-w-6xl px-5 pt-14 pb-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left copy */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Built for Shopify, Amazon &amp; 3PL Ops Teams ($1M–$25M GMV)
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight leading-[1.08] sm:text-5xl">
              Stop paying supplier{" "}
              <span className="bg-gradient-to-r from-rose-400 via-amber-300 to-emerald-300 bg-clip-text text-transparent">
                overcharges &amp; short-ships
              </span>
              .
            </h1>

            <p className="text-base leading-relaxed text-[#9ba5bc]">
              Drop your Purchase Order, optional 3PL/FBA Receiving report, and
              messy PDF supplier invoice. DockCheck runs penny-exact{" "}
              <strong className="text-white">2-way &amp; 3-way reconciliation</strong>{" "}
              in 30 seconds — flagging price hikes, missing units, ghost SKUs,
              surprise surcharges, and duplicates — then drafts the credit memo
              proof packet automatically.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={handleRunSample}
                disabled={sampleLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-900/30 hover:bg-emerald-500 transition cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {sampleLoading
                  ? "Opening Sample..."
                  : "Run 1-Click Sample Audit ($1,642.50 Caught)"}
              </button>
              <Link
                href="/benchmark"
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-200 hover:bg-rose-500/20 transition"
              >
                Free Leakage Calculator (No Upload)
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[#1b2232]">
              <div>
                <div className="text-xl font-bold tabular-nums text-white">30 sec</div>
                <div className="text-xs text-[#7d88a2]">PDF + CSV 3-way audit</div>
              </div>
              <div>
                <div className="text-xl font-bold tabular-nums text-emerald-400">
                  1 Free Audit
                </div>
                <div className="text-xs text-[#7d88a2]">See exact $ before paying</div>
              </div>
              <div>
                <div className="text-xl font-bold tabular-nums text-indigo-300">
                  Zero ERP Lock-in
                </div>
                <div className="text-xs text-[#7d88a2]">No OAuth or 6-week setup</div>
              </div>
            </div>
          </div>

          {/* Right Above-the-Fold Dropzone Card */}
          <div className="lg:col-span-6">
            <form
              onSubmit={handleQuickAudit}
              className="panel p-6 shadow-2xl shadow-black/50 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">
                    Audit Your First Supplier Invoice Free
                  </h2>
                  <p className="text-xs text-[#8b96b0]">
                    No signup required. See your exact overcharge dollars in seconds.
                  </p>
                </div>
                <span className="rounded-md bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 border border-indigo-500/25">
                  2-Way / 3-Way
                </span>
              </div>

              {/* PO File */}
              <label className="block cursor-pointer rounded-xl border border-dashed border-[#2f3952] bg-[#0a0d14] p-3.5 hover:border-indigo-400/70 transition">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                      <FileSpreadsheet className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">
                        1. Purchase Order (CSV / XLSX){" "}
                        <span className="text-rose-400">*</span>
                      </div>
                      <div className="truncate text-xs text-[#7c87a1]">
                        {poFile
                          ? `${poFile.name} (${(poFile.size / 1024).toFixed(1)} KB)`
                          : "Export from Shopify, Cin7, Inventory Planner, or Sheets"}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#161d2d] px-2.5 py-1 text-[11px] font-medium text-[#b9c3db]">
                    {poFile ? "Change" : "Choose"}
                  </span>
                </div>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,.tsv"
                  className="hidden"
                  onChange={(e) => setPoFile(e.target.files?.[0] || null)}
                />
              </label>

              {/* Receiving File (Optional) */}
              <label className="block cursor-pointer rounded-xl border border-dashed border-[#252e42] bg-[#0a0d14] p-3.5 hover:border-emerald-400/60 transition">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                      <PackageX className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">
                        2. 3PL / FBA Receiving Log (CSV / XLSX){" "}
                        <span className="text-[#68738c] font-normal">
                          (Optional — enables 3-Way Match)
                        </span>
                      </div>
                      <div className="truncate text-xs text-[#7c87a1]">
                        {receivingFile
                          ? `${receivingFile.name} (${(receivingFile.size / 1024).toFixed(1)} KB)`
                          : "ShipBob, ShipMonk, Extensiv, or Amazon FBA receipt CSV"}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#161d2d] px-2.5 py-1 text-[11px] font-medium text-[#b9c3db]">
                    {receivingFile ? "Change" : "Optional"}
                  </span>
                </div>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,.tsv"
                  className="hidden"
                  onChange={(e) => setReceivingFile(e.target.files?.[0] || null)}
                />
              </label>

              {/* Supplier Invoice File */}
              <label className="block cursor-pointer rounded-xl border border-dashed border-[#2f3952] bg-[#0a0d14] p-3.5 hover:border-amber-400/70 transition">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                      <FileText className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">
                        3. Supplier Invoice (PDF / CSV / XLSX){" "}
                        <span className="text-rose-400">*</span>
                      </div>
                      <div className="truncate text-xs text-[#7c87a1]">
                        {invoiceFile
                          ? `${invoiceFile.name} (${(invoiceFile.size / 1024).toFixed(1)} KB)`
                          : "AI multimodal extraction + automatic arithmetic sanity check"}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#161d2d] px-2.5 py-1 text-[11px] font-medium text-[#b9c3db]">
                    {invoiceFile ? "Change" : "Choose"}
                  </span>
                </div>
                <input
                  type="file"
                  accept=".pdf,.csv,.xlsx,.xls,.tsv"
                  className="hidden"
                  onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
                />
              </label>

              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={running}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 transition cursor-pointer disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                {running
                  ? "Extracting & Reconciling..."
                  : "Audit My Invoice Free →"}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#78839e]">
                <span>Need test files?</span>
                <div className="flex items-center gap-3">
                  <a
                    href="/api/exports?type=sample_po"
                    className="text-indigo-300 hover:underline"
                  >
                    PO CSV
                  </a>
                  <a
                    href="/api/exports?type=sample_receiving"
                    className="text-indigo-300 hover:underline"
                  >
                    3PL Receiving CSV
                  </a>
                  <a
                    href="/api/exports?type=sample_invoice"
                    className="text-indigo-300 hover:underline"
                  >
                    Invoice CSV
                  </a>
                </div>
              </div>

              {/* Founder & Data Privacy Trust Strip */}
              <div className="flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[11px] leading-relaxed text-[#9aa8c4]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#dce4f5]">Private by default:</strong>{" "}
                  Isolated workspace · Your supplier pricing is never shared or
                  used to train AI models. Built by Mitch — questions?{" "}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="text-indigo-300 hover:underline"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                </span>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Free Lead Magnet Callout — Capture Non-Ready Visitors */}
      <section className="border-t border-[#181f2e] bg-gradient-to-r from-indigo-950/35 via-[#0d1220] to-emerald-950/25 py-8">
        <div className="mx-auto max-w-6xl px-5">
          <div className="panel border-indigo-500/40 bg-[#0d121f]/90 p-5 sm:p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
                <Sparkles className="h-3 w-3" />
                Free Resource · No Invoice Upload Needed
              </div>
              <h2 className="text-lg font-extrabold text-white sm:text-xl">
                Not ready to upload a real invoice yet? Get the Free Supplier Leakage &amp; Dispute Kit.
              </h2>
              <p className="text-xs leading-relaxed text-[#a8b3cc]">
                Calculate your hidden annual billing leakage in 30 seconds and unlock a personalized{" "}
                <strong className="text-white">4-Tab Excel 3-Way Match Workbook</strong> (live formulas),{" "}
                <strong className="text-white">Printable CFO Leakage Report</strong>, and{" "}
                <strong className="text-white">5 Copy-Ready Supplier Dispute Scripts</strong>.
              </p>
            </div>

            <div className="shrink-0">
              <Link
                href="/benchmark#kit"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white hover:bg-emerald-500 shadow-lg shadow-emerald-950/40 transition"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Calculate Leak &amp; Unlock Free Kit
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5+ Leak Types */}
      <section
        id="leaks"
        className="border-t border-[#181f2e] bg-[#0b0e15] py-16"
      >
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-indigo-400">
              Penny-Exact 2-Way &amp; 3-Way Audit Engine
            </div>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
              Every silent margin leak caught before you wire money.
            </h2>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {leakTypes.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="panel p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#161c2b] border border-[#27314a] text-indigo-300">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <span className="rounded-full bg-[#151b29] border border-[#252f46] px-2.5 py-0.5 text-[11px] font-mono text-emerald-300">
                      {item.example}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-[#95a0b8]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Founding Operator Pricing */}
      <section id="pricing" className="border-t border-[#181f2e] py-16">
        <div className="mx-auto max-w-5xl px-5">
          <div className="text-center max-w-xl mx-auto">
            <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Aha-Then-Pay Pricing
            </div>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
              One caught short-ship pays for the entire year.
            </h2>
            <p className="mt-2 text-sm text-[#95a0b8]">
              Run 1 real invoice audit free to see your exact overcharge dollars
              before you ever pull out a credit card.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {/* Monthly */}
            <div className="panel p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Founding Operator Monthly
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold tabular-nums">
                    $49
                  </span>
                  <span className="text-sm text-[#8a95af]">/month</span>
                </div>
                <p className="mt-2 text-xs text-[#95a0b8]">
                  Cancel anytime. Built for lean Shopify, Amazon &amp; 3PL ops
                  teams who hate $500+/mo enterprise AP bloat.
                </p>

                <ul className="mt-5 space-y-2.5 text-xs text-[#d2daf0]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Unlimited 2-Way &amp; 3-Way PDF/CSV/XLSX audits
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Full line-item Dispute Proof Packets &amp; printable claim sheets
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Clean AP CSV (QuickBooks/Xero/NetSuite) + Audit CSV exports
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Slack/Discord/Telegram &amp; Email instant + overdue dispute alerts
                  </li>
                </ul>
              </div>

              <Link
                href="/audit?upgrade=1&plan=pro_monthly"
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-[#2f3a54] bg-[#161c2c] px-4 py-3 text-sm font-semibold text-white hover:border-indigo-400 hover:bg-[#1c2438] transition"
              >
                Start Founding Monthly
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Annual */}
            <div className="panel p-6 flex flex-col justify-between border-indigo-500/60 bg-gradient-to-b from-indigo-950/35 to-[#0f131c]">
              <div>
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Founding Annual Pass
                  </div>
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    SAVE 49%
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold tabular-nums">
                    $299
                  </span>
                  <span className="text-sm text-[#8a95af]">/year</span>
                  <span className="text-xs text-[#6e7994] line-through">
                    $588
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#b5bfd8]">
                  Lock in founding operator pricing forever — equivalent to{" "}
                  <strong className="text-white">$24.90/mo</strong>. Includes
                  everything in Monthly plus priority onboarding &amp; custom ERP
                  column presets.
                </p>

                <ul className="mt-5 space-y-2.5 text-xs text-[#e0e6f7]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Everything in Founding Monthly — unlimited invoices &amp; SKUs
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Persistent duplicate-invoice memory across the full fiscal year
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Weekly Recovery Digest + automated overdue credit chase alerts
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    Direct founder Slack/email support during rollout
                  </li>
                </ul>
              </div>

              <Link
                href="/audit?upgrade=1&plan=founder_annual"
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 shadow-lg shadow-indigo-950/50 transition"
              >
                Claim $299 Founding Pass
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#181f2e] py-8 text-center text-xs text-[#68738c]">
        <div className="mx-auto max-w-6xl px-5 flex flex-wrap items-center justify-between gap-4">
          <span>
            © {new Date().getFullYear()} DockCheck · Built by Mitch · Private workspace isolation (zero AI model training)
          </span>
          <div className="flex items-center gap-5">
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="text-indigo-300 hover:text-white transition"
            >
              {SUPPORT_EMAIL}
            </a>
            <Link href="/benchmark" className="hover:text-white transition">
              Free Benchmark
            </Link>
            <Link href="/audit" className="hover:text-white transition">
              Audit Workspace
            </Link>
            <Link href="/founder" className="hover:text-white transition">
              Founder Scorecard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
