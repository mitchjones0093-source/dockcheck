import type { AuditRunRecord, DiscrepancyCategory } from "../types";

const CATEGORY_LABELS: Record<DiscrepancyCategory, string> = {
  price_overcharge: "Unit Price Overcharge",
  short_ship: "Short-Ship / Over-Billed Qty",
  unordered_sku: "Unordered / Ghost SKU",
  surprise_surcharge: "Unapproved Surcharge",
  duplicate_invoice: "Duplicate Invoice",
};

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface DisputeProofPacket {
  subject: string;
  toEmail: string;
  bodyText: string;
  mailtoUrl: string;
  claimTotal: number;
  netPayable: number;
  claimHtml: string;
  bumpText: string;
}

export function buildDisputeProofPacket(
  run: AuditRunRecord,
  companyName?: string | null
): DisputeProofPacket {
  const activeDiscrepancies = run.discrepancies.filter(
    (d) => d.resolution !== "accepted" && !d.redacted
  );

  const claimTotal =
    Math.round(
      activeDiscrepancies.reduce((s, d) => s + d.overchargeAmount, 0) * 100
    ) / 100;
  const effectiveClaim =
    claimTotal > 0 ? Math.min(claimTotal, run.totalInvoicedAmount) : run.totalOverchargeAmount;
  const netPayable =
    Math.round(Math.max(0, run.totalInvoicedAmount - effectiveClaim) * 100) / 100;

  const sender = companyName?.trim() || "Operations & AP Team";
  const toEmail = run.supplierEmail || "";
  const subject = `Credit Memo Request — Invoice #${run.invoiceNumber} (PO #${run.poNumber}) — $${effectiveClaim.toFixed(2)} Discrepancy`;

  const bulletLines = activeDiscrepancies.map((d, idx) => {
    const label = CATEGORY_LABELS[d.category] || d.category;
    return `${idx + 1}. [${label}] ${d.sku} — ${d.description}: $${d.overchargeAmount.toFixed(2)}\n   Details: ${d.explanation}`;
  });

  const bodyText = [
    `Hi ${run.supplierName} Billing Team,`,
    "",
    `We completed our ${run.matchMode === "3_way" ? "3-way (PO + Warehouse Receiving + Invoice)" : "2-way (PO + Invoice)"} audit for Invoice #${run.invoiceNumber} (PO #${run.poNumber}, dated ${run.invoiceDate}) and found $${effectiveClaim.toFixed(2)} in billing discrepancies:`,
    "",
    ...bulletLines,
    "",
    `Invoice Total Billed: $${run.totalInvoicedAmount.toFixed(2)}`,
    `Credit Memo Requested: -$${effectiveClaim.toFixed(2)}`,
    `Verified Net Payable: $${netPayable.toFixed(2)}`,
    "",
    `Please issue a revised invoice or credit memo for $${effectiveClaim.toFixed(2)} so we can release the verified balance of $${netPayable.toFixed(2)} on schedule.`,
    "",
    `Thank you,`,
    sender,
  ].join("\n");

  const bumpText = [
    `Hi ${run.supplierName} Billing Team,`,
    "",
    `Following up on our credit memo request for Invoice #${run.invoiceNumber} (PO #${run.poNumber}) in the amount of $${effectiveClaim.toFixed(2)}.`,
    `Payment of the verified balance ($${netPayable.toFixed(2)}) is currently on hold pending your updated credit memo.`,
    "",
    `Could you confirm when the revised invoice will be issued?`,
    "",
    `Thanks,`,
    sender,
  ].join("\n");

  const mailtoUrl = `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;

  const rowsHtml = activeDiscrepancies
    .map(
      (d) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;font-family:monospace;font-size:12px;">${escapeHtml(d.sku)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;">
          <div style="font-weight:600;color:#111827;">${escapeHtml(CATEGORY_LABELS[d.category])}</div>
          <div style="font-size:12px;color:#4b5563;margin-top:2px;">${escapeHtml(d.explanation)}</div>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:monospace;">${d.poQty ?? "—"}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:monospace;">${d.receivedQty ?? "—"}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:monospace;">${d.invoicedQty ?? "—"}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:monospace;font-weight:700;color:#b91c1c;">-$${d.overchargeAmount.toFixed(2)}</td>
      </tr>`
    )
    .join("");

  const claimHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Credit Memo Claim — ${escapeHtml(run.invoiceNumber)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 0; padding: 32px; background: #f9fafb; }
  .sheet { max-width: 860px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 32px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 18px; margin-bottom: 24px; }
  .badge { display: inline-block; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #6b7280; background: #f3f4f6; padding: 10px 12px; border-bottom: 1px solid #d1d5db; }
  .totals { margin-top: 24px; margin-left: auto; width: 320px; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; background: #f9fafb; }
  .totals-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 14px; }
  .totals-row.final { border-top: 1px solid #d1d5db; margin-top: 8px; padding-top: 10px; font-weight: 700; font-size: 16px; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; padding: 0; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;color:#4f46e5;text-transform:uppercase;">DockCheck — Supplier Dispute Proof Packet</div>
        <h1 style="margin:6px 0 4px;font-size:24px;">Credit Memo Claim Statement</h1>
        <div style="font-size:13px;color:#4b5563;">Prepared by ${escapeHtml(sender)} · Generated ${new Date().toISOString().slice(0, 10)}</div>
      </div>
      <div style="text-align:right;">
        <span class="badge">CREDIT REQUESTED: $${effectiveClaim.toFixed(2)}</span>
        <div style="font-size:12px;color:#4b5563;margin-top:8px;">Match Type: <strong>${run.matchMode === "3_way" ? "3-Way (PO + 3PL Receiving + Invoice)" : "2-Way (PO + Invoice)"}</strong></div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:24px;font-size:13px;">
      <div><div style="color:#6b7280;font-size:11px;text-transform:uppercase;">Supplier</div><strong>${escapeHtml(run.supplierName)}</strong></div>
      <div><div style="color:#6b7280;font-size:11px;text-transform:uppercase;">Invoice #</div><strong style="font-family:monospace;">${escapeHtml(run.invoiceNumber)}</strong></div>
      <div><div style="color:#6b7280;font-size:11px;text-transform:uppercase;">PO #</div><strong style="font-family:monospace;">${escapeHtml(run.poNumber)}</strong></div>
      <div><div style="color:#6b7280;font-size:11px;text-transform:uppercase;">Invoice Date</div><strong>${escapeHtml(run.invoiceDate)}</strong></div>
    </div>

    <table>
      <thead>
        <tr>
          <th>SKU</th>
          <th>Discrepancy Proof</th>
          <th style="text-align:right;">PO Qty</th>
          <th style="text-align:right;">Recv Qty</th>
          <th style="text-align:right;">Billed Qty</th>
          <th style="text-align:right;">Credit Claim</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals">
      <div class="totals-row"><span>Original Invoice Billed</span><span style="font-family:monospace;">$${run.totalInvoicedAmount.toFixed(2)}</span></div>
      <div class="totals-row" style="color:#b91c1c;"><span>Credit Memo Requested</span><span style="font-family:monospace;">-$${effectiveClaim.toFixed(2)}</span></div>
      <div class="totals-row final"><span>Verified Net Payable</span><span style="font-family:monospace;">$${netPayable.toFixed(2)}</span></div>
    </div>

    <div class="no-print" style="margin-top:24px;text-align:right;">
      <button onclick="window.print()" style="background:#111827;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:600;cursor:pointer;">Print / Save as PDF</button>
    </div>
  </div>
</body>
</html>`;

  return {
    subject,
    toEmail,
    bodyText,
    mailtoUrl,
    claimTotal: effectiveClaim,
    netPayable,
    claimHtml,
    bumpText,
  };
}

export function buildCleanApCsv(runs: AuditRunRecord[]): string {
  const header = [
    "InvoiceNumber",
    "SupplierName",
    "PONumber",
    "InvoiceDate",
    "MatchMode",
    "AuditStatus",
    "OriginalBilledUSD",
    "ApprovedCreditDeductionUSD",
    "CleanNetPayableUSD",
    "Currency",
  ].join(",");

  const rows = runs.map((r) => {
    const deduction =
      r.status === "approved_clean"
        ? 0
        : r.status === "credit_recovered"
          ? r.totalRecoveredAmount
          : r.totalOverchargeAmount;
    const netPayable = Math.max(0, r.totalInvoicedAmount - deduction);

    return [
      csvCell(r.invoiceNumber),
      csvCell(r.supplierName),
      csvCell(r.poNumber),
      csvCell(r.invoiceDate),
      csvCell(r.matchMode),
      csvCell(r.status),
      r.totalInvoicedAmount.toFixed(2),
      deduction.toFixed(2),
      netPayable.toFixed(2),
      csvCell(r.currency),
    ].join(",");
  });

  return [header, ...rows].join("\n");
}

export function buildAuditDiscrepancyCsv(runs: AuditRunRecord[]): string {
  const header = [
    "AuditRunID",
    "SupplierName",
    "PONumber",
    "InvoiceNumber",
    "InvoiceDate",
    "MatchMode",
    "SKU",
    "Category",
    "POQty",
    "ReceivedQty",
    "InvoicedQty",
    "POUnitCost",
    "InvoicedUnitCost",
    "OverchargeUSD",
    "Resolution",
    "Explanation",
  ].join(",");

  const rows: string[] = [];
  for (const r of runs) {
    for (const d of r.discrepancies) {
      rows.push(
        [
          csvCell(r.id),
          csvCell(r.supplierName),
          csvCell(r.poNumber),
          csvCell(r.invoiceNumber),
          csvCell(r.invoiceDate),
          csvCell(r.matchMode),
          csvCell(d.sku),
          csvCell(d.category),
          d.poQty ?? "",
          d.receivedQty ?? "",
          d.invoicedQty ?? "",
          d.poUnitCost !== null ? d.poUnitCost.toFixed(2) : "",
          d.invoicedUnitCost !== null ? d.invoicedUnitCost.toFixed(2) : "",
          d.overchargeAmount.toFixed(2),
          csvCell(d.resolution),
          csvCell(d.explanation),
        ].join(",")
      );
    }
  }

  return [header, ...rows].join("\n");
}
