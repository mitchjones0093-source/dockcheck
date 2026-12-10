export type PlanTier = "free" | "pro_monthly" | "founder_annual";
export type MatchMode = "2_way" | "3_way";
export type AuditStatus =
  | "needs_review"
  | "disputed"
  | "approved_clean"
  | "credit_recovered";

export type DiscrepancyCategory =
  | "price_overcharge"
  | "short_ship"
  | "unordered_sku"
  | "surprise_surcharge"
  | "duplicate_invoice";

export type DiscrepancyResolution =
  | "open"
  | "accepted"
  | "disputed"
  | "recovered";

export type AlertType =
  | "high_dollar"
  | "duplicate"
  | "overdue_dispute"
  | "weekly_digest"
  | "test";

export type FunnelEventType =
  | "landing_view"
  | "benchmark_run"
  | "lead_captured"
  | "kit_downloaded"
  | "sample_run"
  | "real_upload"
  | "checkout_started"
  | "payment_completed"
  | "export_downloaded";

export interface PoLineItem {
  sku: string;
  description: string;
  qtyOrdered: number;
  unitCost: number;
  lineTotal: number;
}

export interface ReceivingLineItem {
  sku: string;
  description?: string;
  qtyReceived: number;
  damagedQty?: number;
  warehouseRef?: string;
}

export interface InvoiceLineItem {
  sku: string;
  description: string;
  qtyBilled: number;
  unitCost: number;
  lineTotal: number;
}

export interface InvoiceSurcharge {
  label: string;
  amount: number;
  approvedOnPo?: boolean;
}

export interface MathWarning {
  field: string;
  message: string;
  expected: number;
  actual: number;
  sku?: string;
}

export interface ParsedInvoice {
  supplierName: string;
  supplierEmail?: string;
  invoiceNumber: string;
  poNumber: string;
  invoiceDate: string;
  currency: string;
  subtotal: number;
  totalAmount: number;
  lines: InvoiceLineItem[];
  surcharges: InvoiceSurcharge[];
  extractionMethod: "ai_gemini" | "ai_openai" | "ai_anthropic" | "deterministic_pdf" | "csv_xlsx" | "sample";
  mathWarnings: MathWarning[];
}

export interface WorkspaceRecord {
  id: string;
  email: string | null;
  companyName: string | null;
  plan: PlanTier;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  freeAuditsUsed: number;
  toleranceDollars: number;
  tolerancePercent: number;
  alertThresholdDollars: number;
  disputeChaseDays: number;
  alertEmail: string | null;
  alertWebhookUrl: string | null;
  weeklyDigestEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiscrepancyRecord {
  id: string;
  auditRunId: string;
  workspaceId: string;
  sku: string;
  description: string;
  category: DiscrepancyCategory;
  poQty: number | null;
  receivedQty: number | null;
  invoicedQty: number | null;
  poUnitCost: number | null;
  invoicedUnitCost: number | null;
  overchargeAmount: number;
  explanation: string;
  resolution: DiscrepancyResolution;
  redacted?: boolean;
  createdAt: string;
}

export interface AuditRunRecord {
  id: string;
  workspaceId: string;
  isSample: boolean;
  matchMode: MatchMode;
  supplierName: string;
  supplierEmail: string | null;
  poNumber: string;
  invoiceNumber: string;
  invoiceDate: string;
  currency: string;
  totalPoAmount: number;
  totalInvoicedAmount: number;
  totalOverchargeAmount: number;
  totalRecoveredAmount: number;
  status: AuditStatus;
  disputedAt: string | null;
  lastNudgeAt: string | null;
  poLines: PoLineItem[];
  receivingLines: ReceivingLineItem[];
  parsedInvoice: ParsedInvoice;
  mathWarnings: MathWarning[];
  unlocked: boolean;
  discrepancies: DiscrepancyRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface AlertLogRecord {
  id: string;
  workspaceId: string;
  auditRunId: string | null;
  alertType: AlertType;
  channel: "email" | "webhook";
  status: "sent" | "skipped" | "failed";
  summary: string;
  payloadJson: string;
  createdAt: string;
}

export interface WorkspaceDashboardSummary {
  totalAuditedInvoices: number;
  totalInvoicedDollars: number;
  cleanApReadyDollars: number;
  openOverchargeDollars: number;
  totalFlaggedDollars: number;
  recoveredDollars: number;
  openDisputesCount: number;
  overdueDisputesCount: number;
}

export interface BenchmarkSubmissionInput {
  monthlyPoSpend: number;
  monthlyInvoices: number;
  fulfillmentModel: "3pl" | "amazon_fba" | "in_house";
  overseasSupplierPct: number;
  manualAuditRatePct: number;
  opsHourlyRate: number;
}

export interface BenchmarkLeakBreakdown {
  priceCreepAnnual: number;
  shortShipAnnual: number;
  surchargeAnnual: number;
  ghostSkuAnnual: number;
  duplicateRiskAnnual: number;
  totalAnnualLeakage: number;
  monthlyLeakage: number;
  hoursWastedMonthly: number;
  laborCostAnnual: number;
  estimatedLeakRatePct: number;
  paybackDaysOnAnnualPlan: number;
  peerPercentile: number;
}

export interface BenchmarkAggregateStats {
  totalBenchmarksRun: number;
  totalAuditedInvoicesAllTime: number;
  medianAnnualLeakage: number;
  avgLeakRatePct: number;
  totalHiddenLeakageExposed: number;
  totalRealOverchargesCaught: number;
  topLeakCategories: Array<{
    category: string;
    sharePct: number;
    avgDollars: number;
  }>;
  recentBenchmarks: Array<{
    id: string;
    fulfillmentModel: string;
    monthlyPoSpend: number;
    totalAnnualLeakage: number;
    estimatedLeakRatePct: number;
    createdAt: string;
  }>;
}

export interface SprintSnapshotRecord {
  id: string;
  dayNumber: number;
  headline: string;
  benchmarkRuns: number;
  sampleRuns: number;
  realUploads: number;
  hiddenLeakageExposed: number;
  realOverchargesDetected: number;
  creditsRecovered: number;
  checkoutStarts: number;
  paidWorkspaces: number;
  cashCollected: number;
  notes: string;
  createdAt: string;
}

export interface LeadCaptureRecord {
  id: string;
  workspaceId: string;
  benchmarkSubmissionId: string | null;
  email: string;
  companyName: string | null;
  kitToken: string;
  unsubscribeToken: string;
  monthlyPoSpend: number;
  monthlyInvoices: number;
  fulfillmentModel: "3pl" | "amazon_fba" | "in_house";
  overseasSupplierPct: number;
  manualAuditRatePct: number;
  opsHourlyRate: number;
  totalAnnualLeakage: number;
  estimatedLeakRatePct: number;
  breakdown: BenchmarkLeakBreakdown;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrer: string | null;
  dripStage: number;
  lastEmailSentAt: string | null;
  unsubscribedAt: string | null;
  downloadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FounderScorecard {
  sprintStartDate: string;
  paidTarget: number;
  totalWorkspaces: number;
  claimedWorkspaces: number;
  paidWorkspaces: number;
  mrrEstimate: number;
  arrCashEstimate: number;
  landingViews: number;
  benchmarkRuns: number;
  totalLeadsCaptured: number;
  totalKitDownloads: number;
  activeDripLeads: number;
  sampleRuns: number;
  realUploads: number;
  checkoutStarts: number;
  exportsDownloaded: number;
  totalHiddenLeakageExposed: number;
  totalOverchargesDetected: number;
  totalCreditsRecovered: number;
  gateStatus: "ON_TRACK" | "VALIDATED" | "NEEDS_DISTRIBUTION";
  snapshots: SprintSnapshotRecord[];
  leads: LeadCaptureRecord[];
  recentEvents: Array<{
    id: string;
    workspaceId: string;
    eventType: FunnelEventType;
    valueDollars: number;
    createdAt: string;
  }>;
}
