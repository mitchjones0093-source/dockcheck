import type { MathWarning, ParsedInvoice } from "../types";

/**
 * Deterministic financial arithmetic verification on extracted invoices.
 * Flags any line-level (qty × unitCost !== lineTotal) or header-level
 * (lines + surcharges !== totalAmount) discrepancy so operators can verify
 * before disputing a supplier.
 */
export function validateInvoiceMath(invoice: ParsedInvoice): MathWarning[] {
  const warnings: MathWarning[] = [];

  for (const line of invoice.lines) {
    const expected = Math.round(line.qtyBilled * line.unitCost * 100) / 100;
    const diff = Math.abs(expected - line.lineTotal);
    if (diff > 0.02) {
      warnings.push({
        field: "line_total",
        sku: line.sku,
        expected,
        actual: line.lineTotal,
        message: `${line.sku}: ${line.qtyBilled} × $${line.unitCost.toFixed(2)} = $${expected.toFixed(2)}, but invoice shows $${line.lineTotal.toFixed(2)}. Please verify before disputing.`,
      });
    }
  }

  const linesSum =
    Math.round(invoice.lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
  const surchargesSum =
    Math.round(invoice.surcharges.reduce((s, f) => s + f.amount, 0) * 100) / 100;
  const expectedTotal = Math.round((linesSum + surchargesSum) * 100) / 100;

  if (invoice.totalAmount > 0 && Math.abs(expectedTotal - invoice.totalAmount) > 0.05) {
    warnings.push({
      field: "invoice_total",
      expected: expectedTotal,
      actual: invoice.totalAmount,
      message: `Sum of lines ($${linesSum.toFixed(2)}) + surcharges ($${surchargesSum.toFixed(2)}) = $${expectedTotal.toFixed(2)}, but header total reads $${invoice.totalAmount.toFixed(2)}.`,
    });
  }

  return warnings;
}
