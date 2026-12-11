"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Share2,
} from "lucide-react";

interface Props {
  kitToken: string;
}

export function CfoReportActions({ kitToken }: Props) {
  const [copied, setCopied] = useState(false);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="print:hidden sticky top-0 z-30 border-b border-slate-200 bg-[#080a0f]/95 text-white backdrop-blur">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <Link
          href="/benchmark"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9ba5bc] hover:text-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Benchmark Calculator
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d364d] bg-[#141a29] px-3 py-1.5 text-xs font-semibold text-white hover:border-indigo-400 cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
            {copied ? "Share Link Copied!" : "Copy CFO Share Link"}
          </button>

          <a
            href={`/api/lead-magnet/xlsx?token=${encodeURIComponent(kitToken)}`}
            download="DockCheck-3-Way-Match-Kit.xlsx"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/35 transition"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel Kit (.xlsx)
          </a>

          <a
            href={`/api/lead-magnet/scripts?token=${encodeURIComponent(kitToken)}`}
            download="DockCheck-Supplier-Dispute-Scripts.txt"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d364d] bg-[#141a29] px-3 py-1.5 text-xs font-semibold text-[#d3ddf4] hover:border-indigo-400 transition"
          >
            <FileText className="h-3.5 w-3.5" />
            Scripts (.txt)
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}

export function CfoReportFooterDownload({ kitToken }: Props) {
  return (
    <div className="print:hidden mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
      <div>
        <div className="text-sm font-bold text-slate-900">
          Ready to audit a real supplier invoice in 60 seconds?
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Skip manual spreadsheets. Upload 1 real PO + Supplier Invoice in
          DockCheck free to see your exact overcharge dollars and generate a
          ready-to-send Dispute Proof Packet.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <a
          href={`/api/lead-magnet/xlsx?token=${encodeURIComponent(kitToken)}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition"
        >
          <Download className="h-3.5 w-3.5" />
          Download Excel Template
        </a>
        <Link
          href="/audit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 transition"
        >
          Test 1 Real Invoice Free &rarr;
        </Link>
      </div>
    </div>
  );
}
