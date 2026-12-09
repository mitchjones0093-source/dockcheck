import assert from "node:assert/strict";
import { reconcileSupplierAudit } from "../reconcile";
import { validateInvoiceMath } from "../math-check";
import {
  parseInvoiceSpreadsheet,
  parsePoSpreadsheet,
  parseReceivingSpreadsheet,
} from "../sheet-parser";
import { parseInvoiceTextDeterministically } from "../pdf-extractor";
import {
  SAMPLE_CSV_TEMPLATES,
  SAMPLE_INVOICE,
  SAMPLE_PO_LINES,
  SAMPLE_RECEIVING_LINES,
} from "../sample-data";
import {
  buildAuditDiscrepancyCsv,
  buildCleanApCsv,
  buildDisputeProofPacket,
} from "../../exports/generators";
import { applyPaywallProjection } from "../../db/repositories";
import { calculateSupplierLeakage } from "../../benchmark/calculator";
import type { AuditRunRecord, WorkspaceRecord } from "../../types";

function runTests() {
  // 1. Sample 3-Way Audit exact reconciliation ($1,642.50 across 4 discrepancies)
  const sampleRes = reconcileSupplierAudit({
    poLines: SAMPLE_PO_LINES,
    receivingLines: SAMPLE_RECEIVING_LINES,
    invoice: SAMPLE_INVOICE,
    options: { toleranceDollars: 5, tolerancePercent: 1 },
  });
  assert.equal(sampleRes.matchMode, "3_way");
  assert.equal(sampleRes.discrepancies.length, 4);
  assert.equal(sampleRes.totalOverchargeAmount, 1642.5);
  assert.equal(sampleRes.status, "needs_review");

  // 2. Combined Price Hike + Short-Ship on the SAME SKU (zero double-counting!)
  const combinedRes = reconcileSupplierAudit({
    poLines: [
      { sku: "SKU-A", description: "Widget", qtyOrdered: 500, unitCost: 10, lineTotal: 5000 },
    ],
    receivingLines: [{ sku: "SKU-A", qtyReceived: 470 }],
    invoice: {
      supplierName: "Factory X",
      invoiceNumber: "INV-100",
      poNumber: "PO-100",
      invoiceDate: "2026-12-08",
      currency: "USD",
      subtotal: 5750,
      totalAmount: 5750,
      lines: [
        { sku: "SKU-A", description: "Widget", qtyBilled: 500, unitCost: 11.5, lineTotal: 5750 },
      ],
      surcharges: [],
      extractionMethod: "csv_xlsx",
      mathWarnings: [],
    },
    options: { toleranceDollars: 5, tolerancePercent: 1 },
  });
  // True payable = 470 * $10 = $4,700. Billed = $5,750. Exact overcharge = $1,050.00!
  assert.equal(combinedRes.totalOverchargeAmount, 1050);
  assert.equal(combinedRes.discrepancies.length, 2);
  const priceDisc = combinedRes.discrepancies.find((d) => d.category === "price_overcharge");
  const shortDisc = combinedRes.discrepancies.find((d) => d.category === "short_ship");
  assert.equal(priceDisc?.overchargeAmount, 705); // 470 * $1.50
  assert.equal(shortDisc?.overchargeAmount, 345); // 30 * $11.50

  // 3. 2-Way Match & Tolerance Suppression
  const twoWayClean = reconcileSupplierAudit({
    poLines: [
      { sku: "SKU-B", description: "Cap", qtyOrdered: 100, unitCost: 5.0, lineTotal: 500 },
    ],
    receivingLines: [],
    invoice: {
      supplierName: "Factory Y",
      invoiceNumber: "INV-200",
      poNumber: "PO-200",
      invoiceDate: "2026-12-08",
      currency: "USD",
      subtotal: 503,
      totalAmount: 503,
      lines: [
        { sku: "SKU-B", description: "Cap", qtyBilled: 100, unitCost: 5.03, lineTotal: 503 },
      ],
      surcharges: [],
      extractionMethod: "csv_xlsx",
      mathWarnings: [],
    },
    options: { toleranceDollars: 5, tolerancePercent: 1 },
  });
  assert.equal(twoWayClean.matchMode, "2_way");
  assert.equal(twoWayClean.discrepancies.length, 0);
  assert.equal(twoWayClean.status, "approved_clean");

  // 4. Duplicate Invoice Detection (always flagged regardless of tolerance)
  const dupRes = reconcileSupplierAudit({
    poLines: SAMPLE_PO_LINES,
    receivingLines: [],
    invoice: SAMPLE_INVOICE,
    options: {
      toleranceDollars: 50,
      tolerancePercent: 5,
      duplicateOf: {
        auditRunId: "aud_prev123",
        invoiceNumber: "INV-88291",
        createdAt: "2026-12-01T10:00:00.000Z",
      },
    },
  });
  assert.ok(dupRes.discrepancies.some((d) => d.category === "duplicate_invoice"));
  assert.equal(dupRes.totalOverchargeAmount, SAMPLE_INVOICE.totalAmount);

  // 5. Arithmetic Sanity Validator
  const badMathWarnings = validateInvoiceMath({
    ...SAMPLE_INVOICE,
    totalAmount: 19999.99,
    lines: [
      { sku: "BAD-1", description: "Misread Decimal", qtyBilled: 100, unitCost: 12.5, lineTotal: 125.0 },
    ],
    surcharges: [],
  });
  assert.equal(badMathWarnings.length, 2); // line mismatch + header mismatch

  // 6. CSV Parser Roundtrip on Sample Templates
  const poParsed = parsePoSpreadsheet(Buffer.from(SAMPLE_CSV_TEMPLATES.poCsv, "utf8"));
  const recvParsed = parseReceivingSpreadsheet(
    Buffer.from(SAMPLE_CSV_TEMPLATES.receivingCsv, "utf8")
  );
  const invParsed = parseInvoiceSpreadsheet(
    Buffer.from(SAMPLE_CSV_TEMPLATES.invoiceCsv, "utf8"),
    "sample-invoice.csv"
  );
  assert.equal(poParsed.lines.length, 3);
  assert.equal(recvParsed.lines.length, 3);
  assert.equal(invParsed.lines.length, 4);
  assert.equal(invParsed.surcharges.length, 1);

  const csvReconciled = reconcileSupplierAudit({
    poLines: poParsed.lines,
    receivingLines: recvParsed.lines,
    invoice: invParsed,
    options: { toleranceDollars: 5, tolerancePercent: 1 },
  });
  assert.equal(csvReconciled.totalOverchargeAmount, 1642.5);

  // 7. Deterministic Text-PDF Fallback Parser
  const pdfText = [
    "Supplier: Pacific Knitwear Co",
    "Invoice #: INV-90042",
    "PO #: PO-2026-771",
    "Date: 2026-12-07",
    "SKU-01 | Merino Beanie | 200 | $9.50 | $1,900.00",
    "Tariff Surcharge: $140.00",
    "Total Due: $2,040.00",
  ].join("\n");
  const parsedPdf = parseInvoiceTextDeterministically(pdfText, "inv-90042.pdf");
  assert.equal(parsedPdf.invoiceNumber, "INV-90042");
  assert.equal(parsedPdf.poNumber, "PO-2026-771");
  assert.equal(parsedPdf.lines.length, 1);
  assert.equal(parsedPdf.surcharges.length, 1);
  assert.equal(parsedPdf.mathWarnings.length, 0);

  // 8. Server-Side "Aha-Then-Pay" Redaction Projection
  const freeWs: WorkspaceRecord = {
    id: "ws_test",
    email: null,
    companyName: "Test Brand",
    plan: "free",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    freeAuditsUsed: 1,
    toleranceDollars: 5,
    tolerancePercent: 1,
    alertThresholdDollars: 250,
    disputeChaseDays: 5,
    alertEmail: null,
    alertWebhookUrl: null,
    weeklyDigestEnabled: true,
    createdAt: "2026-12-08T00:00:00Z",
    updatedAt: "2026-12-08T00:00:00Z",
  };
  const realRun: AuditRunRecord = {
    id: "aud_real1",
    workspaceId: "ws_test",
    isSample: false,
    matchMode: "3_way",
    supplierName: SAMPLE_INVOICE.supplierName,
    supplierEmail: SAMPLE_INVOICE.supplierEmail || null,
    poNumber: SAMPLE_INVOICE.poNumber,
    invoiceNumber: SAMPLE_INVOICE.invoiceNumber,
    invoiceDate: SAMPLE_INVOICE.invoiceDate,
    currency: "USD",
    totalPoAmount: sampleRes.totalPoAmount,
    totalInvoicedAmount: sampleRes.totalInvoicedAmount,
    totalOverchargeAmount: sampleRes.totalOverchargeAmount,
    totalRecoveredAmount: 0,
    status: "needs_review",
    disputedAt: null,
    lastNudgeAt: null,
    poLines: SAMPLE_PO_LINES,
    receivingLines: SAMPLE_RECEIVING_LINES,
    parsedInvoice: SAMPLE_INVOICE,
    mathWarnings: [],
    unlocked: false,
    discrepancies: sampleRes.discrepancies.map((d, i) => ({
      ...d,
      id: `disc_${i}`,
      auditRunId: "aud_real1",
      workspaceId: "ws_test",
      createdAt: "2026-12-08T00:00:00Z",
    })),
    createdAt: "2026-12-08T00:00:00Z",
    updatedAt: "2026-12-08T00:00:00Z",
  };

  const projected = applyPaywallProjection(realRun, freeWs);
  assert.equal(projected.unlocked, false);
  assert.equal(projected.totalOverchargeAmount, 1642.5);
  assert.equal(projected.discrepancies[0].redacted, false);
  assert.equal(projected.discrepancies[0].overchargeAmount, 700); // highest-dollar item unlocked
  assert.equal(projected.discrepancies[1].redacted, true);
  assert.equal(projected.discrepancies[1].sku, "LOCKED-SKU");

  // Paid workspace unlocks everything
  const paidProjected = applyPaywallProjection(realRun, {
    ...freeWs,
    plan: "founder_annual",
  });
  assert.equal(paidProjected.unlocked, true);
  assert.ok(paidProjected.discrepancies.every((d) => !d.redacted));

  // 9. Exports & Dispute Proof Packet
  const packet = buildDisputeProofPacket(realRun, "Northstar Goods");
  assert.equal(packet.claimTotal, 1642.5);
  assert.equal(packet.netPayable, 16215);
  assert.ok(packet.bodyText.includes("INV-88291"));
  assert.ok(packet.claimHtml.includes("Credit Memo Claim Statement"));

  const cleanApCsv = buildCleanApCsv([realRun]);
  assert.ok(cleanApCsv.includes("16215.00"));

  const auditCsv = buildAuditDiscrepancyCsv([realRun]);
  assert.ok(auditCsv.includes("HOOD-NVY-L"));
  assert.ok(auditCsv.includes("JOG-GRY-S"));

  // 10. Hidden Margin Leakage Benchmark Calculator
  const bmk = calculateSupplierLeakage({
    monthlyPoSpend: 125000,
    monthlyInvoices: 28,
    fulfillmentModel: "3pl",
    overseasSupplierPct: 65,
    manualAuditRatePct: 20,
    opsHourlyRate: 45,
  });
  assert.ok(bmk.totalAnnualLeakage > 15000 && bmk.totalAnnualLeakage < 80000);
  assert.ok(bmk.estimatedLeakRatePct > 1 && bmk.estimatedLeakRatePct < 5);
  assert.ok(bmk.paybackDaysOnAnnualPlan >= 1 && bmk.paybackDaysOnAnnualPlan <= 30);

  console.log("ALL 10 DOCKCHECK ENGINE, BENCHMARK & PAYWALL TEST SUITES PASSED.");
}

runTests();
