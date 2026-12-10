"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from "lucide-react";
import type {
  AlertLogRecord,
  AuditRunRecord,
  AuditStatus,
  DiscrepancyCategory,
  DiscrepancyResolution,
  InvoiceLineItem,
  InvoiceSurcharge,
  WorkspaceDashboardSummary,
  WorkspaceRecord,
} from "@/lib/types";
import { UploadAuditModal } from "./UploadAuditModal";
import { SettingsModal } from "./SettingsModal";
import { UpgradeModal } from "./UpgradeModal";
import { AuthClaimModal } from "./AuthClaimModal";
import { DisputePacketModal } from "./DisputePacketModal";

const STATUS_META: Record<
  AuditStatus,
  { label: string; badgeClass: string }
> = {
  needs_review: {
    label: "Needs Review",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/35",
  },
  disputed: {
    label: "Disputed",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  },
  approved_clean: {
    label: "Clean AP",
    badgeClass: "bg-indigo-500/15 text-indigo-300 border-indigo-500/35",
  },
  credit_recovered: {
    label: "Credit Recovered",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  },
};

const CATEGORY_META: Record<
  DiscrepancyCategory,
  { label: string; cls: string }
> = {
  price_overcharge: {
    label: "Unit Price Hike",
    cls: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
  short_ship: {
    label: "3PL Short-Ship / Qty",
    cls: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  unordered_sku: {
    label: "Ghost / Unordered SKU",
    cls: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30",
  },
  surprise_surcharge: {
    label: "Surprise Surcharge",
    cls: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  },
  duplicate_invoice: {
    label: "Duplicate Invoice",
    cls: "bg-red-600/25 text-red-200 border-red-500/50",
  },
};

const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "mitchjones0093@gmail.com";

function fmtMoney(n: number): string {
  return `$${n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function AuditWorkstation() {
  const searchParams = useSearchParams();

  const [workspace, setWorkspace] = useState<WorkspaceRecord | null>(null);
  const [isPaid, setIsPaid] = useState(false);
  const [summary, setSummary] = useState<WorkspaceDashboardSummary | null>(null);
  const [runs, setRuns] = useState<AuditRunRecord[]>([]);
  const [alertLogs, setAlertLogs] = useState<AlertLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | AuditStatus>("all");
  const [query, setQuery] = useState("");

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeDefaultPlan, setUpgradeDefaultPlan] = useState<
    "pro_monthly" | "founder_annual"
  >("founder_annual");
  const [authOpen, setAuthOpen] = useState(false);
  const [packetRun, setPacketRun] = useState<AuditRunRecord | null>(null);

  // Inline extracted invoice editor (for math sanity verification)
  const [editingInvoice, setEditingInvoice] = useState(false);
  const [editLines, setEditLines] = useState<InvoiceLineItem[]>([]);
  const [editSurcharges, setEditSurcharges] = useState<InvoiceSurcharge[]>([]);
  const [editTotal, setEditTotal] = useState("0");
  const [savingEdit, setSavingEdit] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [sampleLoading, setSampleLoading] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadWorkspace = useCallback(async (selectRunId?: string) => {
    try {
      const res = await fetch("/api/workspace", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load workspace");
      const data = await res.json();
      setWorkspace(data.workspace);
      setIsPaid(Boolean(data.isPaid));
      setSummary(data.summary);
      setRuns(data.runs || []);
      setAlertLogs(data.alertLogs || []);

      if (selectRunId) {
        setSelectedId(selectRunId);
      } else {
        setSelectedId((prev) => {
          if (prev && (data.runs || []).some((r: AuditRunRecord) => r.id === prev)) {
            return prev;
          }
          return data.runs?.[0]?.id || null;
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const runParam = searchParams.get("run") || undefined;
    loadWorkspace(runParam);

    if (searchParams.get("upgrade") === "1") {
      const p = searchParams.get("plan");
      if (p === "pro_monthly" || p === "founder_annual") {
        setUpgradeDefaultPlan(p);
      }
      setUpgradeOpen(true);
    }
    if (searchParams.get("checkout") === "success") {
      showToast("Subscription active! All audits, exports & alerts are unlocked.");
    }
  }, [searchParams, loadWorkspace, showToast]);

  const filteredRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return runs.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.supplierName.toLowerCase().includes(q) ||
        r.invoiceNumber.toLowerCase().includes(q) ||
        r.poNumber.toLowerCase().includes(q)
      );
    });
  }, [runs, statusFilter, query]);

  const selectedRun = useMemo(
    () => runs.find((r) => r.id === selectedId) || filteredRuns[0] || null,
    [runs, selectedId, filteredRuns]
  );

  // Sync inline editor state when switching selected run
  useEffect(() => {
    setEditingInvoice(false);
    if (selectedRun) {
      setEditLines(selectedRun.parsedInvoice.lines.map((l) => ({ ...l })));
      setEditSurcharges(
        selectedRun.parsedInvoice.surcharges.map((s) => ({ ...s }))
      );
      setEditTotal(String(selectedRun.parsedInvoice.totalAmount));
    }
  }, [selectedRun]);

  async function handleLoadSample() {
    setSampleLoading(true);
    try {
      const res = await fetch("/api/audits/sample", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sample load failed");
      await loadWorkspace(data.run.id);
      showToast(
        "Loaded Sample 3-Way Audit: Apex Apparel Factory ($1,642.50 caught)."
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load sample");
    } finally {
      setSampleLoading(false);
    }
  }

  async function handleRunStatus(runId: string, status: AuditStatus) {
    const res = await fetch(`/api/audits/${encodeURIComponent(runId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.status === 402) {
      setUpgradeOpen(true);
      return;
    }
    if (res.ok) {
      await loadWorkspace(runId);
      showToast(`Invoice marked as ${STATUS_META[status].label}.`);
    }
  }

  async function handleDiscrepancyResolution(
    runId: string,
    discrepancyId: string,
    resolution: DiscrepancyResolution
  ) {
    const res = await fetch(`/api/audits/${encodeURIComponent(runId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ discrepancyId, resolution }),
    });
    if (res.status === 402) {
      setUpgradeOpen(true);
      return;
    }
    if (res.ok) {
      await loadWorkspace(runId);
    }
  }

  async function handleSaveInlineInvoice() {
    if (!selectedRun) return;
    setSavingEdit(true);
    try {
      const normalizedLines = editLines.map((l) => ({
        ...l,
        qtyBilled: Number(l.qtyBilled) || 0,
        unitCost: Number(l.unitCost) || 0,
        lineTotal: Number(l.lineTotal) || 0,
      }));
      const normalizedSurcharges = editSurcharges.map((s) => ({
        ...s,
        amount: Number(s.amount) || 0,
      }));

      const res = await fetch(
        `/api/audits/${encodeURIComponent(selectedRun.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            editedInvoice: {
              supplierName: selectedRun.parsedInvoice.supplierName,
              supplierEmail: selectedRun.parsedInvoice.supplierEmail,
              invoiceNumber: selectedRun.parsedInvoice.invoiceNumber,
              poNumber: selectedRun.parsedInvoice.poNumber,
              invoiceDate: selectedRun.parsedInvoice.invoiceDate,
              totalAmount: Number(editTotal) || 0,
              lines: normalizedLines,
              surcharges: normalizedSurcharges,
            },
          }),
        }
      );
      if (res.status === 402) {
        setUpgradeOpen(true);
        return;
      }
      if (!res.ok) throw new Error("Failed to re-reconcile");
      setEditingInvoice(false);
      await loadWorkspace(selectedRun.id);
      showToast("Re-reconciled invoice with updated line items.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteRun(runId: string) {
    const res = await fetch(`/api/audits/${encodeURIComponent(runId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadWorkspace();
      showToast("Audit run deleted.");
    }
  }

  async function handleExport(type: "clean_ap" | "audit_csv") {
    const res = await fetch(`/api/exports?type=${type}`);
    if (res.status === 402) {
      setUpgradeOpen(true);
      return;
    }
    if (!res.ok) {
      showToast("No unlocked audits available to export yet.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      type === "clean_ap"
        ? "dockcheck-clean-ap.csv"
        : "dockcheck-discrepancies.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(
      type === "clean_ap"
        ? "Exported Accountant-Ready Clean AP CSV."
        : "Exported Full Discrepancy Audit CSV."
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080a0f] text-sm text-[#8b96b0]">
        Loading DockCheck workstation...
      </div>
    );
  }

  const maxOverchargeDetected = Math.max(
    selectedRun?.totalOverchargeAmount || 0,
    summary?.totalFlaggedDollars || 0
  );

  return (
    <div className="min-h-screen bg-[#080a0f] text-[#f4f6fb] flex flex-col">
      {/* Top Workstation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1d2333] bg-[#080a0f]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-300">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <span className="text-base font-bold tracking-tight">
                DockCheck
              </span>
            </Link>

            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                isPaid
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              {workspace?.plan === "founder_annual"
                ? "Founder Annual"
                : workspace?.plan === "pro_monthly"
                  ? "Founding Monthly"
                  : "Free Teaser"}
            </span>

            <Link
              href="/benchmark"
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              Leakage Benchmark
            </Link>

            <button
              onClick={() => setAuthOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#242c40] bg-[#10141f] px-2.5 py-1 text-xs text-[#9ba6be] hover:border-indigo-400/60 hover:text-white cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5 text-indigo-400" />
              {workspace?.email || "Save / Sign In"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleExport("clean_ap")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263046] bg-[#111623] px-3 py-1.5 text-xs font-semibold text-[#d2dcf2] hover:border-emerald-400/60 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
              Clean AP CSV
            </button>

            <button
              onClick={() => handleExport("audit_csv")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263046] bg-[#111623] px-3 py-1.5 text-xs font-semibold text-[#d2dcf2] hover:border-indigo-400/60 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-indigo-400" />
              Audit CSV
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263046] bg-[#111623] px-3 py-1.5 text-xs font-semibold text-[#d2dcf2] hover:border-indigo-400/60 cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              Rules &amp; Alerts
            </button>

            {!isPaid && (
              <button
                onClick={() => setUpgradeOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Upgrade ($49/mo)
              </button>
            )}

            <button
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New Audit
            </button>
          </div>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-indigo-400/50 bg-[#121828] px-4 py-3 text-xs font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-5 space-y-5">
        {/* Top 4-Card KPI Strip */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="panel p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8490aa]">
              Audited Supplier Spend
            </div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-white">
              {fmtMoney(summary?.totalInvoicedDollars || 0)}
            </div>
            <div className="mt-1 text-xs text-[#7d88a2]">
              {summary?.totalAuditedInvoices || 0} invoices reconciled
            </div>
          </div>

          <div className="panel p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
              Clean AP Ready to Pay
            </div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-indigo-200">
              {fmtMoney(summary?.cleanApReadyDollars || 0)}
            </div>
            <div className="mt-1 text-xs text-[#7d88a2]">
              Verified for QuickBooks / Xero
            </div>
          </div>

          <div className="panel p-4 border-rose-500/30">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
              Open Overcharges Caught
            </div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-rose-300">
              {fmtMoney(summary?.openOverchargeDollars || 0)}
            </div>
            <div className="mt-1 text-xs text-rose-200/70">
              {summary?.openDisputesCount || 0} active disputes
              {(summary?.overdueDisputesCount || 0) > 0
                ? ` · ${summary?.overdueDisputesCount} overdue`
                : ""}
            </div>
          </div>

          <div className="panel p-4 border-emerald-500/30">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              Supplier Credits Recovered
            </div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-emerald-300">
              {fmtMoney(summary?.recoveredDollars || 0)}
            </div>
            <div className="mt-1 text-xs text-emerald-200/70">
              Hard cash saved via credit memos
            </div>
          </div>
        </div>

        {/* Main Split-Pane Audit Queue + Action Drawer */}
        <div className="grid gap-5 lg:grid-cols-12 items-start">
          {/* Left Queue Pane */}
          <div className="lg:col-span-5 panel p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#6d7894]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search supplier, PO #, or invoice #..."
                  className="field-input w-full pl-8 pr-3 py-2 text-xs"
                />
              </div>
              <button
                onClick={handleLoadSample}
                disabled={sampleLoading}
                className="shrink-0 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-2 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer disabled:opacity-60"
              >
                {sampleLoading ? "..." : "Load Sample"}
              </button>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "All"],
                  ["needs_review", "Needs Review"],
                  ["disputed", "Disputed"],
                  ["approved_clean", "Clean AP"],
                  ["credit_recovered", "Recovered"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
                    statusFilter === key
                      ? "bg-indigo-600 text-white"
                      : "bg-[#151b29] text-[#8f9bb4] hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Audit List */}
            {filteredRuns.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#273048] bg-[#0a0d14] p-8 text-center space-y-3">
                <ShieldAlert className="mx-auto h-8 w-8 text-indigo-400" />
                <div className="text-sm font-bold text-white">
                  No supplier audits yet
                </div>
                <p className="text-xs text-[#8692ac]">
                  Upload your PO + Supplier Invoice (and optional 3PL Receiving
                  CSV), or load our realistic 3-way sample catching{" "}
                  <strong className="text-emerald-300">$1,642.50</strong>.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    onClick={handleLoadSample}
                    disabled={sampleLoading}
                    className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    Load 1-Click Sample Audit
                  </button>
                  <button
                    onClick={() => setUploadOpen(true)}
                    className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    Upload Real Files
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
                {filteredRuns.map((run) => {
                  const active = selectedRun?.id === run.id;
                  const meta = STATUS_META[run.status];
                  return (
                    <button
                      key={run.id}
                      onClick={() => setSelectedId(run.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition cursor-pointer ${
                        active
                          ? "border-indigo-500 bg-indigo-500/10"
                          : "border-[#1f2638] bg-[#0b0f17] hover:border-[#313c56]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-white">
                              {run.supplierName}
                            </span>
                            {run.isSample && (
                              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-indigo-300">
                                Sample
                              </span>
                            )}
                            {!run.unlocked && (
                              <Lock className="h-3 w-3 text-amber-400 shrink-0" />
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-[#838fa9]">
                            {run.invoiceNumber} · {run.poNumber} ·{" "}
                            {run.matchMode === "3_way" ? "3-WAY" : "2-WAY"}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs tabular-nums">
                        <span className="text-[#8e9ab4]">
                          Billed: <strong className="text-white">{fmtMoney(run.totalInvoicedAmount)}</strong>
                        </span>
                        {run.totalOverchargeAmount > 0 ? (
                          <span className="font-bold text-rose-300">
                            +{fmtMoney(run.totalOverchargeAmount)} ({run.discrepancies.length}{" "}
                            {run.discrepancies.length === 1 ? "flag" : "flags"})
                          </span>
                        ) : (
                          <span className="font-semibold text-emerald-300">
                            100% Clean Match
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Inspection & Action Drawer */}
          <div className="lg:col-span-7 panel p-5">
            {!selectedRun ? (
              <div className="py-20 text-center text-sm text-[#7f8aa5]">
                Select an audit run on the left or start a new reconciliation.
              </div>
            ) : (
              <div className="space-y-5">
                {/* Detail Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1f2638] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-white">
                        {selectedRun.supplierName}
                      </h2>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${STATUS_META[selectedRun.status].badgeClass}`}
                      >
                        {STATUS_META[selectedRun.status].label}
                      </span>
                      <span className="rounded-md bg-[#161c2c] border border-[#28324a] px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                        {selectedRun.matchMode === "3_way"
                          ? "3-WAY (PO + 3PL + INV)"
                          : "2-WAY (PO + INV)"}
                      </span>
                      <span className="rounded-md bg-[#131824] px-2 py-0.5 font-mono text-[10px] text-[#838fa9]">
                        {selectedRun.parsedInvoice.extractionMethod}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-[#8e9ab4]">
                      Invoice #{selectedRun.invoiceNumber} · PO #{selectedRun.poNumber} · Dated{" "}
                      {selectedRun.invoiceDate}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedRun.unlocked && (
                      <button
                        onClick={() => setEditingInvoice((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a344d] bg-[#141a28] px-2.5 py-1.5 text-xs font-semibold text-[#cdd7ef] hover:border-indigo-400 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {editingInvoice ? "Close Editor" : "Verify / Edit Lines"}
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteRun(selectedRun.id)}
                      title="Delete audit run"
                      className="rounded-lg border border-[#2a344d] p-1.5 text-[#8792ac] hover:border-rose-500/60 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Amber Math Sanity Warning */}
                {selectedRun.mathWarnings.length > 0 && (
                  <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Arithmetic Sanity Warning ({selectedRun.mathWarnings.length}) — Verify PDF extraction before disputing
                      </div>
                      {selectedRun.unlocked && !editingInvoice && (
                        <button
                          onClick={() => setEditingInvoice(true)}
                          className="rounded-md bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
                        >
                          Edit Extracted Lines
                        </button>
                      )}
                    </div>
                    <ul className="list-disc pl-5 text-xs text-amber-100/90 space-y-0.5">
                      {selectedRun.mathWarnings.map((w, i) => (
                        <li key={i}>{w.message}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Inline Invoice Verification Editor */}
                {editingInvoice && (
                  <div className="rounded-xl border border-indigo-500/40 bg-[#0a0d15] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                        Verify &amp; Edit Extracted Invoice Lines
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-[#8b96b0]">Invoice Header Total ($):</span>
                        <input
                          type="number"
                          step="0.01"
                          value={editTotal}
                          onChange={(e) => setEditTotal(e.target.value)}
                          className="field-input w-28 px-2 py-1 text-right font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {editLines.map((line, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-12 gap-2 items-center text-xs"
                        >
                          <input
                            value={line.sku}
                            onChange={(e) => {
                              const next = [...editLines];
                              next[idx] = { ...next[idx], sku: e.target.value };
                              setEditLines(next);
                            }}
                            className="field-input col-span-3 px-2 py-1 font-mono text-xs"
                            placeholder="SKU"
                          />
                          <input
                            type="number"
                            value={line.qtyBilled}
                            onChange={(e) => {
                              const q = Number(e.target.value) || 0;
                              const next = [...editLines];
                              next[idx] = {
                                ...next[idx],
                                qtyBilled: q,
                                lineTotal: Math.round(q * next[idx].unitCost * 100) / 100,
                              };
                              setEditLines(next);
                            }}
                            className="field-input col-span-2 px-2 py-1 text-right font-mono text-xs"
                            placeholder="Qty"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={line.unitCost}
                            onChange={(e) => {
                              const c = Number(e.target.value) || 0;
                              const next = [...editLines];
                              next[idx] = {
                                ...next[idx],
                                unitCost: c,
                                lineTotal: Math.round(next[idx].qtyBilled * c * 100) / 100,
                              };
                              setEditLines(next);
                            }}
                            className="field-input col-span-3 px-2 py-1 text-right font-mono text-xs"
                            placeholder="Unit $"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={line.lineTotal}
                            onChange={(e) => {
                              const next = [...editLines];
                              next[idx] = {
                                ...next[idx],
                                lineTotal: Number(e.target.value) || 0,
                              };
                              setEditLines(next);
                            }}
                            className="field-input col-span-4 px-2 py-1 text-right font-mono text-xs"
                            placeholder="Line Total $"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#1e2537]">
                      <button
                        type="button"
                        onClick={() => setEditingInvoice(false)}
                        className="rounded-lg border border-[#2a344c] px-3 py-1.5 text-xs text-[#9ca7c0] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveInlineInvoice}
                        disabled={savingEdit}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {savingEdit ? "Recalculating..." : "Save & Re-Reconcile"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Money Summary Strip */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="panel-elevated p-3">
                    <div className="text-[11px] text-[#838fa9]">PO Value</div>
                    <div className="mt-0.5 text-base font-bold tabular-nums text-white">
                      {fmtMoney(selectedRun.totalPoAmount)}
                    </div>
                  </div>
                  <div className="panel-elevated p-3">
                    <div className="text-[11px] text-[#838fa9]">Supplier Billed</div>
                    <div className="mt-0.5 text-base font-bold tabular-nums text-white">
                      {fmtMoney(selectedRun.totalInvoicedAmount)}
                    </div>
                  </div>
                  <div className="panel-elevated p-3 border-rose-500/30">
                    <div className="text-[11px] text-rose-300">Overcharge Caught</div>
                    <div className="mt-0.5 text-base font-bold tabular-nums text-rose-300">
                      {fmtMoney(selectedRun.totalOverchargeAmount)}
                    </div>
                  </div>
                </div>

                {/* Aha-Then-Pay Teaser Unlock Banner */}
                {!selectedRun.unlocked && (
                  <div className="rounded-xl border border-emerald-400/50 bg-gradient-to-r from-emerald-950/60 via-indigo-950/50 to-[#111623] p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        Free Audit Teaser — {fmtMoney(selectedRun.totalOverchargeAmount)} Found
                      </div>
                      <p className="mt-1 text-xs text-[#d1dbf2]">
                        Your top discrepancy is unlocked below. Subscribe ($49/mo
                        or $299/yr Founding Pass) to reveal all locked SKUs,
                        generate your Dispute Proof Packet, and export Clean AP CSVs.
                      </p>
                    </div>
                    <button
                      onClick={() => setUpgradeOpen(true)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 shadow-lg cursor-pointer"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Unlock All SKUs &amp; Claim Packet
                    </button>
                  </div>
                )}

                {/* Discrepancy Findings List */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#8e9ab4]">
                      Reconciliation Findings ({selectedRun.discrepancies.length})
                    </h3>
                  </div>

                  {selectedRun.discrepancies.length === 0 ? (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 flex items-center gap-3">
                      <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0" />
                      <div>
                        <div className="text-sm font-bold text-emerald-200">
                          Zero Discrepancies — Verified Clean AP
                        </div>
                        <div className="text-xs text-emerald-200/80">
                          Every invoiced SKU, unit cost, and received quantity matched within your workspace tolerance (${workspace?.toleranceDollars} / {workspace?.tolerancePercent}%).
                        </div>
                      </div>
                    </div>
                  ) : (
                    selectedRun.discrepancies.map((d) => {
                      const cat = CATEGORY_META[d.category];
                      if (d.redacted) {
                        return (
                          <div
                            key={d.id}
                            className="rounded-xl border border-amber-500/25 bg-[#0c1018] p-4 flex items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${cat.cls}`}
                                >
                                  {cat.label}
                                </span>
                                <span className="font-mono text-xs text-amber-300 blur-[3px] select-none">
                                  SKU-LOCKED-991
                                </span>
                              </div>
                              <p className="text-xs text-[#919cb5]">
                                {d.explanation}
                              </p>
                            </div>
                            <div className="text-right shrink-0 space-y-1.5">
                              <div className="font-mono text-sm font-bold text-rose-300">
                                +{fmtMoney(d.overchargeAmount)}
                              </div>
                              <button
                                onClick={() => setUpgradeOpen(true)}
                                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                              >
                                <Lock className="h-3 w-3" />
                                Unlock
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={d.id}
                          className="rounded-xl border border-[#222a3e] bg-[#0b0f17] p-4 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${cat.cls}`}
                                >
                                  {cat.label}
                                </span>
                                <span className="font-mono text-xs font-bold text-white">
                                  {d.sku}
                                </span>
                                <span className="text-xs text-[#9aa5be]">
                                  {d.description}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-[#c6d0e8]">
                                {d.explanation}
                              </p>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-mono text-base font-extrabold text-rose-300 tabular-nums">
                                +{fmtMoney(d.overchargeAmount)}
                              </div>
                              <div className="text-[10px] uppercase font-bold tracking-wider text-[#7f8aa5]">
                                {d.resolution}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1a2132] pt-2.5 text-[11px]">
                            <div className="flex flex-wrap gap-3 font-mono text-[#8692ac]">
                              {d.poQty !== null && <span>PO Qty: {d.poQty}</span>}
                              {d.receivedQty !== null && (
                                <span className="text-emerald-300">
                                  3PL Recv: {d.receivedQty}
                                </span>
                              )}
                              {d.invoicedQty !== null && (
                                <span>Billed Qty: {d.invoicedQty}</span>
                              )}
                              {d.poUnitCost !== null && (
                                <span>PO $: {fmtMoney(d.poUnitCost)}</span>
                              )}
                              {d.invoicedUnitCost !== null && (
                                <span className="text-rose-300">
                                  Inv $: {fmtMoney(d.invoicedUnitCost)}
                                </span>
                              )}
                            </div>

                            {selectedRun.unlocked && (
                              <div className="flex items-center gap-1.5">
                                {(
                                  [
                                    ["accepted", "Accept"],
                                    ["disputed", "Dispute"],
                                    ["recovered", "Recovered"],
                                  ] as const
                                ).map(([resKey, label]) => (
                                  <button
                                    key={resKey}
                                    onClick={() =>
                                      handleDiscrepancyResolution(
                                        selectedRun.id,
                                        d.id,
                                        resKey
                                      )
                                    }
                                    className={`rounded-md px-2 py-1 text-[10px] font-semibold cursor-pointer transition ${
                                      d.resolution === resKey
                                        ? resKey === "recovered"
                                          ? "bg-emerald-600 text-white"
                                          : resKey === "disputed"
                                            ? "bg-amber-600 text-white"
                                            : "bg-indigo-600 text-white"
                                        : "bg-[#151c2b] text-[#9aa5be] hover:text-white"
                                    }`}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Primary Bottom Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#1f2638] pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => {
                        if (!selectedRun.unlocked) {
                          setUpgradeOpen(true);
                          return;
                        }
                        setPacketRun(selectedRun);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Generate Dispute Proof Packet
                    </button>

                    <button
                      onClick={() =>
                        handleRunStatus(selectedRun.id, "credit_recovered")
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Credit Recovered
                    </button>
                  </div>

                  <button
                    onClick={() =>
                      handleRunStatus(selectedRun.id, "approved_clean")
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#2c3752] bg-[#141a28] px-3.5 py-2.5 text-xs font-semibold text-[#d2dcf4] hover:border-indigo-400 cursor-pointer"
                  >
                    Approve Clean AP
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Modals */}
      <UploadAuditModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onCreated={async (run) => {
          await loadWorkspace(run.id);
          showToast(
            run.totalOverchargeAmount > 0
              ? `Audit complete — ${fmtMoney(run.totalOverchargeAmount)} overcharge detected!`
              : "Audit complete — 100% clean match!"
          );
        }}
        onPaywall={() => setUpgradeOpen(true)}
      />

      {workspace && (
        <SettingsModal
          open={settingsOpen}
          workspace={workspace}
          isPaid={isPaid}
          alertLogs={alertLogs}
          onClose={() => setSettingsOpen(false)}
          onSaved={(ws) => setWorkspace(ws)}
          onRefreshLogs={() => loadWorkspace(selectedRun?.id)}
          onUpgrade={() => setUpgradeOpen(true)}
        />
      )}

      <UpgradeModal
        open={upgradeOpen}
        defaultPlan={upgradeDefaultPlan}
        detectedDollars={maxOverchargeDetected}
        defaultEmail={workspace?.email}
        onClose={() => setUpgradeOpen(false)}
        onUnlocked={async () => {
          await loadWorkspace(selectedRun?.id);
          showToast("Workspace unlocked! Full line-item proof, exports & alerts enabled.");
        }}
      />

      <AuthClaimModal
        open={authOpen}
        currentEmail={workspace?.email || null}
        onClose={() => setAuthOpen(false)}
        onClaimed={async () => {
          await loadWorkspace();
          showToast("Workspace claimed & synced.");
        }}
      />

      <DisputePacketModal
        run={packetRun}
        onClose={() => setPacketRun(null)}
        onMarkDisputed={(runId) => handleRunStatus(runId, "disputed")}
        onPaywall={() => setUpgradeOpen(true)}
      />

      <footer className="border-t border-[#181f2e] px-5 py-3.5 text-[11px] text-[#75819c]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Private isolated workspace · Supplier invoices are never shared or used to train AI models
          </span>
          <span>
            Built by Mitch · Weird 3PL CSV or PDF format? Email{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="text-indigo-300 hover:underline"
            >
              {SUPPORT_EMAIL}
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
