"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  Printer,
  Send,
  X,
} from "lucide-react";
import type { AuditRunRecord } from "@/lib/types";

interface PacketData {
  subject: string;
  toEmail: string;
  bodyText: string;
  mailtoUrl: string;
  claimTotal: number;
  netPayable: number;
  bumpText: string;
}

interface Props {
  run: AuditRunRecord | null;
  onClose: () => void;
  onMarkDisputed: (runId: string) => void;
  onPaywall: () => void;
}

export function DisputePacketModal({
  run,
  onClose,
  onMarkDisputed,
  onPaywall,
}: Props) {
  const [packet, setPacket] = useState<PacketData | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"initial" | "bump">("initial");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!run) return;
    let active = true;
    setLoading(true);
    setError(null);
    setPacket(null);

    fetch(`/api/audits/${encodeURIComponent(run.id)}/packet`)
      .then(async (res) => {
        if (res.status === 402) {
          onClose();
          onPaywall();
          return null;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load packet");
        return data.packet as PacketData;
      })
      .then((p) => {
        if (active && p) setPacket(p);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [run, onClose, onPaywall]);

  if (!run) return null;

  const activeText = packet
    ? tab === "initial"
      ? `Subject: ${packet.subject}\n\n${packet.bodyText}`
      : packet.bumpText
    : "";

  async function handleCopy() {
    if (!activeText) return;
    await navigator.clipboard.writeText(activeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="panel w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#202738] pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
              Dispute Proof Packet · {run.supplierName}
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-white">
              Invoice #{run.invoiceNumber} (PO #{run.poNumber})
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8b96b0] hover:bg-[#1a2030] hover:text-white cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {loading && (
          <div className="py-12 text-center text-sm text-[#8b96b0]">
            Building line-item dispute proof packet...
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {packet && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="panel-elevated p-3">
                <div className="text-[11px] text-[#838fa9]">Billed Total</div>
                <div className="mt-0.5 text-base font-bold tabular-nums text-white">
                  ${run.totalInvoicedAmount.toFixed(2)}
                </div>
              </div>
              <div className="panel-elevated p-3 border-rose-500/30">
                <div className="text-[11px] text-rose-300">Credit Requested</div>
                <div className="mt-0.5 text-base font-bold tabular-nums text-rose-300">
                  -${packet.claimTotal.toFixed(2)}
                </div>
              </div>
              <div className="panel-elevated p-3 border-emerald-500/30">
                <div className="text-[11px] text-emerald-300">Verified Net Payable</div>
                <div className="mt-0.5 text-base font-bold tabular-nums text-emerald-300">
                  ${packet.netPayable.toFixed(2)}
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab("initial")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  tab === "initial"
                    ? "bg-indigo-600 text-white"
                    : "bg-[#151b29] text-[#9aa5be] hover:text-white"
                }`}
              >
                Initial Credit Memo Claim
              </button>
              <button
                type="button"
                onClick={() => setTab("bump")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  tab === "bump"
                    ? "bg-indigo-600 text-white"
                    : "bg-[#151b29] text-[#9aa5be] hover:text-white"
                }`}
              >
                Overdue Follow-Up Bump
              </button>
            </div>

            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#232b3e] bg-[#080a0f] p-4 font-mono text-xs leading-relaxed text-[#d7dff2]">
              {activeText}
            </pre>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3750] bg-[#141a29] px-3.5 py-2 text-xs font-semibold text-white hover:border-indigo-400 cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied!" : "Copy Draft"}
                </button>

                <a
                  href={packet.mailtoUrl}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3750] bg-[#141a29] px-3.5 py-2 text-xs font-semibold text-white hover:border-indigo-400"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Open in Email Client
                </a>

                <a
                  href={`/api/audits/${encodeURIComponent(run.id)}/packet?format=html`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3750] bg-[#141a29] px-3.5 py-2 text-xs font-semibold text-white hover:border-emerald-400"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Printable Claim Sheet (PDF)
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
              </div>

              {run.status !== "disputed" && run.status !== "credit_recovered" && (
                <button
                  type="button"
                  onClick={() => {
                    onMarkDisputed(run.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Mark Disputed &amp; Start Chase Timer
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
