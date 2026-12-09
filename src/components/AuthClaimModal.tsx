"use client";

import React, { useState } from "react";
import { CheckCircle2, Mail, ShieldCheck, X } from "lucide-react";

interface Props {
  open: boolean;
  currentEmail: string | null;
  onClose: () => void;
  onClaimed: () => void;
}

export function AuthClaimModal({
  open,
  currentEmail,
  onClose,
  onClaimed,
}: Props) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState(currentEmail || "");
  const [code, setCode] = useState("");
  const [devCodePreview, setDevCodePreview] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  async function handleRequestCode(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send code");
      setDevCodePreview(data.devCodePreview || null);
      setInfo(data.message);
      setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification failed");
      onClaimed();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="panel w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#202738] pb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                {currentEmail ? "Switch or Verify Workspace" : "Claim / Sign In to Workspace"}
              </h2>
              <p className="text-xs text-[#8b96b0]">
                Link your work email to access your audit history from any browser.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8b96b0] hover:bg-[#1a2030] hover:text-white cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {step === "email" ? (
          <form onSubmit={handleRequestCode} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#c5cfe8] mb-1">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ops@yourbrand.com"
                className="field-input w-full px-3 py-2 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
            >
              <Mail className="h-3.5 w-3.5" />
              {loading ? "Sending 6-Digit Code..." : "Send 6-Digit Login Code"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyCode} className="mt-5 space-y-4">
            {info && (
              <div className="rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-200">
                {info}
              </div>
            )}

            {devCodePreview && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200 flex items-center justify-between">
                <span>Local Dev Code:</span>
                <button
                  type="button"
                  onClick={() => setCode(devCodePreview)}
                  className="font-mono text-sm font-bold tracking-widest text-white underline cursor-pointer"
                >
                  {devCodePreview}
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#c5cfe8] mb-1">
                Enter 6-Digit Verification Code
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="field-input w-full px-3 py-2.5 text-center font-mono text-lg tracking-[0.35em]"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep("email")}
                className="rounded-xl border border-[#2a334a] px-3.5 py-2.5 text-xs font-semibold text-[#a8b3cc] hover:text-white cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading || code.length !== 6}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {loading ? "Verifying..." : "Verify & Claim Workspace"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
