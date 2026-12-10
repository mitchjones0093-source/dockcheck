"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  PackageX,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import type { AuditRunRecord } from "@/lib/types";

interface MappingState {
  sku?: string;
  description?: string;
  qty?: string;
  unitCost?: string;
  lineTotal?: string;
}

interface InspectionState {
  headers: string[];
  rowCount: number;
  suggestedMapping: MappingState;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (run: AuditRunRecord) => void;
  onPaywall: () => void;
}

export function UploadAuditModal({
  open,
  onClose,
  onCreated,
  onPaywall,
}: Props) {
  const [poFile, setPoFile] = useState<File | null>(null);
  const [receivingFile, setReceivingFile] = useState<File | null>(null);
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

  const [showMapping, setShowMapping] = useState(false);
  const [poInspect, setPoInspect] = useState<InspectionState | null>(null);
  const [recvInspect, setRecvInspect] = useState<InspectionState | null>(null);
  const [poMapping, setPoMapping] = useState<MappingState>({});
  const [recvMapping, setRecvMapping] = useState<MappingState>({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function inspectSelected(file: File, kind: "po" | "receiving") {
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", kind);
      const res = await fetch("/api/audits/inspect", {
        method: "POST",
        body: fd,
      });
      if (!res.ok) return;
      const data = (await res.json()) as InspectionState;
      if (kind === "po") {
        setPoInspect(data);
        setPoMapping(data.suggestedMapping || {});
      } else {
        setRecvInspect(data);
        setRecvMapping(data.suggestedMapping || {});
      }
    } catch {
      // Optional inspection failure shouldn't block upload
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!poFile || !invoiceFile) {
      setError("Attach both a Purchase Order (CSV/XLSX) and a Supplier Invoice (PDF/CSV/XLSX).");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("poFile", poFile);
      if (receivingFile) fd.append("receivingFile", receivingFile);
      fd.append("invoiceFile", invoiceFile);

      if (showMapping && Object.keys(poMapping).length > 0) {
        fd.append("poMapping", JSON.stringify(poMapping));
      }
      if (showMapping && receivingFile && Object.keys(recvMapping).length > 0) {
        fd.append("receivingMapping", JSON.stringify(recvMapping));
      }

      const res = await fetch("/api/audits", { method: "POST", body: fd });
      const data = await res.json();

      if (res.status === 402) {
        onClose();
        onPaywall();
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || "Audit failed");
      }

      onCreated(data.run);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="panel w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#202738] pb-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              Run New Supplier Audit
            </h2>
            <p className="text-xs text-[#8b96b0] mt-0.5">
              2-Way Match (PO + Invoice) auto-upgrades to 3-Way Match when you attach a 3PL/FBA Receiving log.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8b96b0] hover:bg-[#1a2030] hover:text-white cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* PO */}
          <label className="block cursor-pointer rounded-xl border border-dashed border-[#303b55] bg-[#0a0d14] p-4 hover:border-indigo-400 transition">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                  <FileSpreadsheet className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    Purchase Order (CSV / XLSX) <span className="text-rose-400">*</span>
                  </div>
                  <div className="truncate text-xs text-[#7c87a1]">
                    {poFile
                      ? `${poFile.name}${poInspect ? ` · ${poInspect.rowCount} rows detected` : ""}`
                      : "SKU, Qty Ordered, Unit Cost"}
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-[#161d2d] px-2.5 py-1 text-[11px] font-medium text-[#b9c3db]">
                {poFile ? "Replace" : "Browse"}
              </span>
            </div>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.tsv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setPoFile(f);
                if (f) inspectSelected(f, "po");
              }}
            />
          </label>

          {/* Receiving */}
          <label className="block cursor-pointer rounded-xl border border-dashed border-[#263046] bg-[#0a0d14] p-4 hover:border-emerald-400 transition">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                  <PackageX className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    3PL / FBA Receiving CSV/XLSX{" "}
                    <span className="text-[#6d7894] font-normal">(Optional · 3-Way Match)</span>
                  </div>
                  <div className="truncate text-xs text-[#7c87a1]">
                    {receivingFile
                      ? `${receivingFile.name}${recvInspect ? ` · ${recvInspect.rowCount} rows detected` : ""}`
                      : "ShipBob, ShipMonk, Extensiv, or Amazon FBA received units"}
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-[#161d2d] px-2.5 py-1 text-[11px] font-medium text-[#b9c3db]">
                {receivingFile ? "Replace" : "Optional"}
              </span>
            </div>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.tsv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setReceivingFile(f);
                if (f) inspectSelected(f, "receiving");
              }}
            />
          </label>

          {/* Supplier Invoice */}
          <label className="block cursor-pointer rounded-xl border border-dashed border-[#303b55] bg-[#0a0d14] p-4 hover:border-amber-400 transition">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                  <FileText className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    Supplier Invoice (PDF / CSV / XLSX) <span className="text-rose-400">*</span>
                  </div>
                  <div className="truncate text-xs text-[#7c87a1]">
                    {invoiceFile
                      ? `${invoiceFile.name} (${(invoiceFile.size / 1024).toFixed(1)} KB)`
                      : "Multimodal AI PDF parser + deterministic math sanity checks"}
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-[#161d2d] px-2.5 py-1 text-[11px] font-medium text-[#b9c3db]">
                {invoiceFile ? "Replace" : "Browse"}
              </span>
            </div>
            <input
              type="file"
              accept=".pdf,.csv,.xlsx,.xls,.tsv"
              className="hidden"
              onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
            />
          </label>

          {/* Optional Column Mapping Override */}
          {(poInspect || recvInspect) && (
            <div className="rounded-xl border border-[#222a3d] bg-[#0b0f17] p-3">
              <button
                type="button"
                onClick={() => setShowMapping((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-semibold text-[#b9c4dc] cursor-pointer"
              >
                <span>Column Mapping Override (Auto-Detected)</span>
                {showMapping ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              {showMapping && (
                <div className="mt-3 space-y-3 border-t border-[#1e2537] pt-3">
                  {poInspect && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                        PO Columns
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(["sku", "qty", "unitCost"] as const).map((field) => (
                          <div key={field}>
                            <label className="block text-[10px] uppercase text-[#7f8aa5] mb-1">
                              {field}
                            </label>
                            <select
                              value={poMapping[field] || ""}
                              onChange={(e) =>
                                setPoMapping((m) => ({
                                  ...m,
                                  [field]: e.target.value,
                                }))
                              }
                              className="field-input w-full px-2 py-1.5 text-xs"
                            >
                              <option value="">Auto</option>
                              {poInspect.headers.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {recvInspect && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        3PL Receiving Columns
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(["sku", "qty"] as const).map((field) => (
                          <div key={field}>
                            <label className="block text-[10px] uppercase text-[#7f8aa5] mb-1">
                              {field}
                            </label>
                            <select
                              value={recvMapping[field] || ""}
                              onChange={(e) =>
                                setRecvMapping((m) => ({
                                  ...m,
                                  [field]: e.target.value,
                                }))
                              }
                              className="field-input w-full px-2 py-1.5 text-xs"
                            >
                              <option value="">Auto</option>
                              {recvInspect.headers.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Sample templates helper */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0c1018] border border-[#1d2436] px-3 py-2 text-[11px] text-[#838fa9]">
            <span className="inline-flex items-center gap-1.5">
              <Download className="h-3.5 w-3.5 text-indigo-400" />
              Test with sample CSVs:
            </span>
            <div className="flex items-center gap-3">
              <a
                href="/api/exports?type=sample_po"
                className="text-indigo-300 hover:underline"
              >
                sample-po.csv
              </a>
              <a
                href="/api/exports?type=sample_receiving"
                className="text-indigo-300 hover:underline"
              >
                sample-3pl.csv
              </a>
              <a
                href="/api/exports?type=sample_invoice"
                className="text-indigo-300 hover:underline"
              >
                sample-invoice.csv
              </a>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[11px] text-[#9aa8c4]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>
              Private &amp; isolated to your workspace — supplier pricing is never
              shared or used to train AI models.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2a334a] px-4 py-2 text-xs font-semibold text-[#b4bfd8] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {submitting ? "Reconciling..." : "Run Reconciliation Audit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
