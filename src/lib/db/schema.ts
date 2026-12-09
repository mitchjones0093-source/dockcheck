import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const workspacesTable = sqliteTable("workspaces", {
  id: text("id").primaryKey(),
  email: text("email"),
  companyName: text("company_name"),
  plan: text("plan").notNull().default("free"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  freeAuditsUsed: integer("free_audits_used").notNull().default(0),
  toleranceDollars: real("tolerance_dollars").notNull().default(5),
  tolerancePercent: real("tolerance_percent").notNull().default(1),
  alertThresholdDollars: real("alert_threshold_dollars").notNull().default(250),
  disputeChaseDays: integer("dispute_chase_days").notNull().default(5),
  alertEmail: text("alert_email"),
  alertWebhookUrl: text("alert_webhook_url"),
  weeklyDigestEnabled: integer("weekly_digest_enabled").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const authCodesTable = sqliteTable("auth_codes", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  email: text("email").notNull(),
  codeHash: text("code_hash").notNull(),
  expiresAt: text("expires_at").notNull(),
  consumedAt: text("consumed_at"),
  createdAt: text("created_at").notNull(),
});

export const auditRunsTable = sqliteTable("audit_runs", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  isSample: integer("is_sample").notNull().default(0),
  matchMode: text("match_mode").notNull().default("2_way"),
  supplierName: text("supplier_name").notNull(),
  supplierEmail: text("supplier_email"),
  poNumber: text("po_number").notNull(),
  invoiceNumber: text("invoice_number").notNull(),
  invoiceDate: text("invoice_date").notNull(),
  currency: text("currency").notNull().default("USD"),
  totalPoAmount: real("total_po_amount").notNull().default(0),
  totalInvoicedAmount: real("total_invoiced_amount").notNull().default(0),
  totalOverchargeAmount: real("total_overcharge_amount").notNull().default(0),
  totalRecoveredAmount: real("total_recovered_amount").notNull().default(0),
  status: text("status").notNull().default("needs_review"),
  disputedAt: text("disputed_at"),
  lastNudgeAt: text("last_nudge_at"),
  poLinesJson: text("po_lines_json").notNull(),
  receivingLinesJson: text("receiving_lines_json").notNull(),
  parsedInvoiceJson: text("parsed_invoice_json").notNull(),
  mathWarningsJson: text("math_warnings_json").notNull(),
  unlocked: integer("unlocked").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const discrepanciesTable = sqliteTable("discrepancies", {
  id: text("id").primaryKey(),
  auditRunId: text("audit_run_id").notNull(),
  workspaceId: text("workspace_id").notNull(),
  sku: text("sku").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  poQty: real("po_qty"),
  receivedQty: real("received_qty"),
  invoicedQty: real("invoiced_qty"),
  poUnitCost: real("po_unit_cost"),
  invoicedUnitCost: real("invoiced_unit_cost"),
  overchargeAmount: real("overcharge_amount").notNull().default(0),
  explanation: text("explanation").notNull(),
  resolution: text("resolution").notNull().default("open"),
  createdAt: text("created_at").notNull(),
});

export const alertLogsTable = sqliteTable("alert_logs", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  auditRunId: text("audit_run_id"),
  alertType: text("alert_type").notNull(),
  channel: text("channel").notNull(),
  status: text("status").notNull(),
  summary: text("summary").notNull(),
  payloadJson: text("payload_json").notNull(),
  createdAt: text("created_at").notNull(),
});

export const funnelEventsTable = sqliteTable("funnel_events", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  eventType: text("event_type").notNull(),
  valueDollars: real("value_dollars").notNull().default(0),
  metadataJson: text("metadata_json").notNull(),
  createdAt: text("created_at").notNull(),
});

export const benchmarkSubmissionsTable = sqliteTable("benchmark_submissions", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  monthlyPoSpend: real("monthly_po_spend").notNull(),
  monthlyInvoices: integer("monthly_invoices").notNull(),
  fulfillmentModel: text("fulfillment_model").notNull(),
  overseasSupplierPct: real("overseas_supplier_pct").notNull(),
  manualAuditRatePct: real("manual_audit_rate_pct").notNull(),
  opsHourlyRate: real("ops_hourly_rate").notNull(),
  totalAnnualLeakage: real("total_annual_leakage").notNull(),
  estimatedLeakRatePct: real("estimated_leak_rate_pct").notNull(),
  hoursWastedMonthly: real("hours_wasted_monthly").notNull(),
  breakdownJson: text("breakdown_json").notNull(),
  createdAt: text("created_at").notNull(),
});

export const sprintSnapshotsTable = sqliteTable("sprint_snapshots", {
  id: text("id").primaryKey(),
  dayNumber: integer("day_number").notNull(),
  headline: text("headline").notNull(),
  benchmarkRuns: integer("benchmark_runs").notNull().default(0),
  sampleRuns: integer("sample_runs").notNull().default(0),
  realUploads: integer("real_uploads").notNull().default(0),
  hiddenLeakageExposed: real("hidden_leakage_exposed").notNull().default(0),
  realOverchargesDetected: real("real_overcharges_detected").notNull().default(0),
  creditsRecovered: real("credits_recovered").notNull().default(0),
  checkoutStarts: integer("checkout_starts").notNull().default(0),
  paidWorkspaces: integer("paid_workspaces").notNull().default(0),
  cashCollected: real("cash_collected").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
});
