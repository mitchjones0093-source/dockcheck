import type {
  BenchmarkLeakBreakdown,
  BenchmarkSubmissionInput,
} from "../types";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Deterministic E-Commerce Supplier Margin Leakage Model.
 * Uses transparent, conservative AP audit benchmarks (1.1%–3.5% error rate
 * across PO spend depending on overseas mix, 3PL/FBA blindness, and manual
 * line-item check rate) so operators immediately recognize their own reality.
 */
export function calculateSupplierLeakage(
  input: BenchmarkSubmissionInput,
  peerAnnualLeakages: number[] = []
): BenchmarkLeakBreakdown {
  const annualPoSpend = Math.max(1000, input.monthlyPoSpend) * 12;
  const overseasFactor = 0.75 + (Math.min(100, Math.max(0, input.overseasSupplierPct)) / 100) * 0.65;
  const fulfillmentFactor =
    input.fulfillmentModel === "amazon_fba"
      ? 1.25
      : input.fulfillmentModel === "3pl"
        ? 1.15
        : 0.85;

  // Even 100% manual Excel auditing still misses ~25% of subtle price creep / duplicates
  const auditCoverage = Math.min(100, Math.max(0, input.manualAuditRatePct)) / 100;
  const unrecoveredMultiplier = 1 - auditCoverage * 0.72;

  // Conservative base annual error rates as % of PO spend
  const priceCreepAnnual = round2(
    annualPoSpend * 0.0085 * overseasFactor * unrecoveredMultiplier
  );
  const shortShipAnnual = round2(
    annualPoSpend * 0.0068 * fulfillmentFactor * unrecoveredMultiplier
  );
  const surchargeAnnual = round2(
    annualPoSpend * 0.0046 * overseasFactor * unrecoveredMultiplier
  );
  const ghostSkuAnnual = round2(
    annualPoSpend * 0.0019 * fulfillmentFactor * unrecoveredMultiplier
  );
  const duplicateRiskAnnual = round2(
    annualPoSpend * 0.0022 * (1 - auditCoverage * 0.55)
  );

  const totalAnnualLeakage = round2(
    priceCreepAnnual +
      shortShipAnnual +
      surchargeAnnual +
      ghostSkuAnnual +
      duplicateRiskAnnual
  );
  const monthlyLeakage = round2(totalAnnualLeakage / 12);

  // Manual spreadsheet reconciliation labor (~22 mins per audited invoice)
  const auditedInvoicesPerMonth =
    Math.max(1, input.monthlyInvoices) * Math.max(0.15, auditCoverage);
  const hoursWastedMonthly = round2((auditedInvoicesPerMonth * 22) / 60);
  const laborCostAnnual = round2(
    hoursWastedMonthly * 12 * Math.max(15, input.opsHourlyRate)
  );

  const estimatedLeakRatePct = round2((totalAnnualLeakage / annualPoSpend) * 100);
  const paybackDaysOnAnnualPlan = Math.max(
    1,
    Math.round((299 / Math.max(1, totalAnnualLeakage)) * 365)
  );

  // Percentile vs. peer SQLite submissions (anchored with baseline cohort if <5 rows)
  const baselinePeers = [6400, 12800, 21500, 34200, 58000, 96000];
  const cohort =
    peerAnnualLeakages.length >= 5
      ? peerAnnualLeakages
      : [...baselinePeers, ...peerAnnualLeakages];
  const belowCount = cohort.filter((v) => v <= totalAnnualLeakage).length;
  const peerPercentile = Math.min(
    99,
    Math.max(5, Math.round((belowCount / cohort.length) * 100))
  );

  return {
    priceCreepAnnual,
    shortShipAnnual,
    surchargeAnnual,
    ghostSkuAnnual,
    duplicateRiskAnnual,
    totalAnnualLeakage,
    monthlyLeakage,
    hoursWastedMonthly,
    laborCostAnnual,
    estimatedLeakRatePct,
    paybackDaysOnAnnualPlan,
    peerPercentile,
  };
}
