"use client";

import React, { useState } from "react";
import { CheckCircle2, KeyRound, Lock, Sparkles, X } from "lucide-react";

interface Props {
  open: boolean;
  defaultPlan?: "pro_monthly" | "founder_annual";
  detectedDollars?: number;
  defaultEmail?: string | null;
  onClose: () => void;
  onUnlocked: () => void;
}

export function UpgradeModal({
  open,
  defaultPlan = "founder_annual",
  detectedDollars = 0,
  defaultEmail,
  onClose,
  onUnlocked,
}: Props) {
  const [selectedPlan, setSelectedPlan] = useState<
    "pro_monthly" | "founder_annual"
  >(defaultPlan);
  const [email, setEmail] = useState(defaultEmail || "");
  const [showConcierge, setShowConcierge] = useState(false);
  const [conciergeCode, setConciergeCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleCheckout() {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: selectedPlan,
          email: email.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");

      if (data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.mode === "unconfigured") {
        setMessage(data.message);
        setShowConcierge(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout error");
    } finally {
      setLoading(false);
    }
  }

  async function handleConciergeUnlock(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: selectedPlan,
          email: email.trim() || undefined,
          conciergeCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid unlock code");
      onUnlocked();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unlock failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="panel w-full max-w-xl p-6 shadow-2xl border-indigo-500/40">
        <div className="flex items-start justify-between border-b border-[#202738] pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Unlock Full Supplier Proof &amp; Automated Alerts
            </div>
            <h2 className="mt-1 text-lg font-bold text-white">
              {detectedDollars > 0
                ? `Recover $${detectedDollars.toFixed(2)} in caught supplier overcharges`
                : "Upgrade to DockCheck Founding Operator"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8b96b0] hover:bg-[#1a2030] hover:text-white cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setSelectedPlan("pro_monthly")}
            className={`rounded-xl border p-4 text-left transition cursor-pointer ${
              selectedPlan === "pro_monthly"
                ? "border-indigo-500 bg-indigo-500/12"
                : "border-[#252e44] bg-[#0b0e16] hover:border-[#394666]"
            }`}
          >
            <div className="text-xs font-semibold text-indigo-300">
              Founding Monthly
            </div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-white">
              $49<span className="text-xs font-normal text-[#8d98b3]">/mo</span>
            </div>
            <div className="mt-1 text-[11px] text-[#909bb5]">
              Unlimited audits, Dispute Proof Packets, Clean AP CSVs &amp; cron alerts.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedPlan("founder_annual")}
            className={`rounded-xl border p-4 text-left transition cursor-pointer ${
              selectedPlan === "founder_annual"
                ? "border-emerald-400 bg-emerald-500/10"
                : "border-[#252e44] bg-[#0b0e16] hover:border-[#394666]"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-300">
                Founding Annual Pass
              </span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                SAVE 49%
              </span>
            </div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-white">
              $299<span className="text-xs font-normal text-[#8d98b3]">/yr</span>
            </div>
            <div className="mt-1 text-[11px] text-[#909bb5]">
              Lock in $24.90/mo forever + priority onboarding &amp; full fiscal duplicate memory.
            </div>
          </button>
        </div>

        <div className="mt-4">
          <label className="block text-xs font-semibold text-[#c5cfe8] mb-1">
            Work Email (binds your subscription &amp; receipt)
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ops@yourbrand.com"
            className="field-input w-full px-3 py-2 text-sm"
          />
        </div>

        <ul className="mt-4 grid grid-cols-2 gap-2 text-[11px] text-[#c7d1ea]">
          <li className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Unlocks all blurred SKUs instantly
          </li>
          <li className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Dispute Proof Packets &amp; Claim PDFs
          </li>
          <li className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            QuickBooks / Xero Clean AP CSV
          </li>
          <li className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Slack, Discord &amp; Email cron alerts
          </li>
        </ul>

        {message && (
          <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {message}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleCheckout}
          disabled={loading}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 transition cursor-pointer disabled:opacity-60"
        >
          <Lock className="h-4 w-4" />
          {loading
            ? "Connecting to Stripe..."
            : selectedPlan === "founder_annual"
              ? "Continue to Stripe Checkout — $299/yr"
              : "Continue to Stripe Checkout — $49/mo"}
        </button>

        {/* Concierge / Dev unlock toggle */}
        <div className="mt-4 border-t border-[#1f2637] pt-3">
          <button
            type="button"
            onClick={() => setShowConcierge((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-[#838fa9] hover:text-indigo-300 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Have a Founder / Concierge Unlock Code?
          </button>

          {showConcierge && (
            <form onSubmit={handleConciergeUnlock} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={conciergeCode}
                onChange={(e) => setConciergeCode(e.target.value)}
                placeholder="Enter code (dev default: FOUNDER-VIP-2026)"
                className="field-input flex-1 px-3 py-1.5 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={loading || !conciergeCode.trim()}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-60"
              >
                Unlock
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
