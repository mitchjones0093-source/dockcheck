import type {
  AuditStatus,
  DiscrepancyCategory,
  DiscrepancyRecord,
  MatchMode,
  ParsedInvoice,
  PoLineItem,
  ReceivingLineItem,
} from "../types";
import { normalizeSku } from "./sheet-parser";

export interface ReconcileOptions {
  toleranceDollars: number;
  tolerancePercent: number;
  duplicateOf?: {
    auditRunId: string;
    invoiceNumber: string;
    createdAt: string;
  } | null;
}

export interface ReconcileResult {
  matchMode: MatchMode;
  totalPoAmount: number;
  totalInvoicedAmount: number;
  totalOverchargeAmount: number;
  status: AuditStatus;
  discrepancies: Array<
    Omit<DiscrepancyRecord, "id" | "auditRunId" | "workspaceId" | "createdAt">
  >;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function shouldFlagVariance(
  overchargeAmount: number,
  baselineAmount: number,
  toleranceDollars: number,
  tolerancePercent: number,
  isPriceVariance = false
): boolean {
  if (overchargeAmount < 0.01) return false;
  if (overchargeAmount <= toleranceDollars) return false;

  if (isPriceVariance && baselineAmount > 0 && tolerancePercent > 0) {
    const pct = (overchargeAmount / baselineAmount) * 100;
    // If percentage variance is within tolerance AND dollar variance is modest (< 5x dollar floor), suppress
    if (pct <= tolerancePercent && overchargeAmount <= Math.max(toleranceDollars * 5, 25)) {
      return false;
    }
  }

  return true;
}

/**
 * Deterministic 2-Way / 3-Way Supplier Invoice Reconciliation Engine.
 *
 * Guarantees penny-exact attribution without double-counting when a line has
 * BOTH a unit price hike and a short-ship:
 *   - Price overcharge applies to valid received/ordered units: validQty × (invPrice - poPrice)
 *   - Short-ship applies to missing/excess billed units at billed price: shortQty × invPrice
 *   Sum = exact dollar overcharge over true payable amount!
 */
export function reconcileSupplierAudit(input: {
  poLines: PoLineItem[];
  receivingLines: ReceivingLineItem[];
  invoice: ParsedInvoice;
  options: ReconcileOptions;
}): ReconcileResult {
  const { poLines, receivingLines, invoice, options } = input;
  const matchMode: MatchMode = receivingLines.length > 0 ? "3_way" : "2_way";

  const poMap = new Map<string, PoLineItem>();
  for (const p of poLines) {
    poMap.set(normalizeSku(p.sku), { ...p, sku: normalizeSku(p.sku) });
  }

  const recvMap = new Map<string, ReceivingLineItem>();
  for (const r of receivingLines) {
    recvMap.set(normalizeSku(r.sku), { ...r, sku: normalizeSku(r.sku) });
  }

  const totalPoAmount = round2(
    poLines.reduce((s, p) => s + (p.lineTotal || p.qtyOrdered * p.unitCost), 0)
  );
  const linesInvoiceSum = round2(
    invoice.lines.reduce(
      (s, l) => s + (l.lineTotal || l.qtyBilled * l.unitCost),
      0
    )
  );
  const surchargesSum = round2(
    invoice.surcharges.reduce((s, f) => s + f.amount, 0)
  );
  const totalInvoicedAmount =
    invoice.totalAmount > 0
      ? round2(invoice.totalAmount)
      : round2(linesInvoiceSum + surchargesSum);

  const discrepancies: Array<
    Omit<DiscrepancyRecord, "id" | "auditRunId" | "workspaceId" | "createdAt">
  > = [];

  // 1) Duplicate Invoice check (always flagged regardless of tolerance)
  if (options.duplicateOf) {
    discrepancies.push({
      sku: "DUPLICATE-INV",
      description: `Duplicate Invoice #${invoice.invoiceNumber}`,
      category: "duplicate_invoice" as DiscrepancyCategory,
      poQty: null,
      receivedQty: null,
      invoicedQty: null,
      poUnitCost: null,
      invoicedUnitCost: null,
      overchargeAmount: totalInvoicedAmount,
      explanation: `Invoice #${invoice.invoiceNumber} from ${invoice.supplierName} was already audited on ${options.duplicateOf.createdAt.slice(0, 10)} (Run ${options.duplicateOf.auditRunId}). Hold payment to prevent double-paying $${totalInvoicedAmount.toFixed(2)}.`,
      resolution: "open",
    });
  }

  // 2) Line-item 2-Way / 3-Way reconciliation
  for (const invLine of invoice.lines) {
    const sku = normalizeSku(invLine.sku);
    const poLine = poMap.get(sku);
    const recvLine = matchMode === "3_way" ? recvMap.get(sku) : undefined;
    const invLineTotal = round2(
      invLine.lineTotal || invLine.qtyBilled * invLine.unitCost
    );

    // 2a) Unordered / Ghost SKU (billed on invoice, never on PO)
    if (!poLine) {
      if (
        shouldFlagVariance(
          invLineTotal,
          0,
          options.toleranceDollars,
          options.tolerancePercent
        )
      ) {
        discrepancies.push({
          sku,
          description: invLine.description || sku,
          category: "unordered_sku",
          poQty: 0,
          receivedQty: recvLine ? recvLine.qtyReceived : null,
          invoicedQty: invLine.qtyBilled,
          poUnitCost: 0,
          invoicedUnitCost: invLine.unitCost,
          overchargeAmount: invLineTotal,
          explanation: `Ghost/unordered SKU: billed ${invLine.qtyBilled} units @ $${invLine.unitCost.toFixed(2)} ($${invLineTotal.toFixed(2)}), but ${sku} does not exist on PO ${invoice.poNumber || "record"}.`,
          resolution: "open",
        });
      }
      continue;
    }

    // Determine valid payable quantity benchmark
    const receivedQty =
      matchMode === "3_way" ? (recvLine ? recvLine.qtyReceived : 0) : null;
    const benchmarkQty =
      matchMode === "3_way"
        ? Math.min(poLine.qtyOrdered, receivedQty ?? 0)
        : poLine.qtyOrdered;

    const validQtyForPriceCheck = Math.min(invLine.qtyBilled, benchmarkQty);

    // 2b) Unit Price Overcharge (applied only to valid received/ordered qty)
    const unitPriceDiff = invLine.unitCost - poLine.unitCost;
    if (unitPriceDiff > 0.004 && validQtyForPriceCheck > 0) {
      const priceOvercharge = round2(validQtyForPriceCheck * unitPriceDiff);
      const baseline = round2(validQtyForPriceCheck * poLine.unitCost);
      if (
        shouldFlagVariance(
          priceOvercharge,
          baseline,
          options.toleranceDollars,
          options.tolerancePercent,
          true
        )
      ) {
        const pct =
          poLine.unitCost > 0
            ? ((unitPriceDiff / poLine.unitCost) * 100).toFixed(1)
            : "100";
        discrepancies.push({
          sku,
          description: invLine.description || poLine.description,
          category: "price_overcharge",
          poQty: poLine.qtyOrdered,
          receivedQty,
          invoicedQty: invLine.qtyBilled,
          poUnitCost: poLine.unitCost,
          invoicedUnitCost: invLine.unitCost,
          overchargeAmount: priceOvercharge,
          explanation: `Unit price hike (+${pct}%): PO agreed at $${poLine.unitCost.toFixed(2)}, invoiced at $${invLine.unitCost.toFixed(2)} across ${validQtyForPriceCheck} units = +$${priceOvercharge.toFixed(2)} overcharge.`,
          resolution: "open",
        });
      }
    }

    // 2c) Short-Ship (3-way) or Over-Billed Qty (2-way)
    if (invLine.qtyBilled > benchmarkQty) {
      const excessQty = invLine.qtyBilled - benchmarkQty;
      const qtyOvercharge = round2(excessQty * invLine.unitCost);
      const baseline = round2(benchmarkQty * invLine.unitCost);
      if (
        shouldFlagVariance(
          qtyOvercharge,
          baseline,
          options.toleranceDollars,
          options.tolerancePercent
        )
      ) {
        const detail =
          matchMode === "3_way"
            ? `3PL receiving logged ${receivedQty} units (PO ordered ${poLine.qtyOrdered}), but supplier billed ${invLine.qtyBilled} units — ${excessQty} short-shipped units @ $${invLine.unitCost.toFixed(2)} = +$${qtyOvercharge.toFixed(2)}.`
            : `PO ordered ${poLine.qtyOrdered} units, but supplier billed ${invLine.qtyBilled} units — ${excessQty} over-billed units @ $${invLine.unitCost.toFixed(2)} = +$${qtyOvercharge.toFixed(2)}.`;

        discrepancies.push({
          sku,
          description: invLine.description || poLine.description,
          category: "short_ship",
          poQty: poLine.qtyOrdered,
          receivedQty,
          invoicedQty: invLine.qtyBilled,
          poUnitCost: poLine.unitCost,
          invoicedUnitCost: invLine.unitCost,
          overchargeAmount: qtyOvercharge,
          explanation: detail,
          resolution: "open",
        });
      }
    }
  }

  // 3) Unapproved / Surprise Surcharges
  for (const fee of invoice.surcharges) {
    if (fee.approvedOnPo) continue;
    const feeAmt = round2(fee.amount);
    if (
      shouldFlagVariance(
        feeAmt,
        totalPoAmount,
        options.toleranceDollars,
        options.tolerancePercent
      )
    ) {
      discrepancies.push({
        sku: "SURCHARGE",
        description: fee.label,
        category: "surprise_surcharge",
        poQty: null,
        receivedQty: null,
        invoicedQty: 1,
        poUnitCost: 0,
        invoicedUnitCost: feeAmt,
        overchargeAmount: feeAmt,
        explanation: `Surprise surcharge "${fee.label}" ($${feeAmt.toFixed(2)}) was not authorized on PO ${invoice.poNumber || "terms"}.`,
        resolution: "open",
      });
    }
  }

  // Compute total overcharge (if duplicate invoice is flagged, avoid summing duplicate + line diffs above total)
  const hasDuplicate = discrepancies.some(
    (d) => d.category === "duplicate_invoice"
  );
  const rawOvercharge = round2(
    discrepancies.reduce((s, d) => s + d.overchargeAmount, 0)
  );
  const totalOverchargeAmount = hasDuplicate
    ? totalInvoicedAmount
    : rawOvercharge;

  const status: AuditStatus =
    discrepancies.length > 0 ? "needs_review" : "approved_clean";

  return {
    matchMode,
    totalPoAmount,
    totalInvoicedAmount,
    totalOverchargeAmount,
    status,
    discrepancies,
  };
}
