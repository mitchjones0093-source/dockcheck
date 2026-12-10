import crypto from "node:crypto";
import { and, desc, eq, ne } from "drizzle-orm";
import { db, newId, nowIso } from "./client";
import {
  alertLogsTable,
  auditRunsTable,
  authCodesTable,
  benchmarkSubmissionsTable,
  discrepanciesTable,
  funnelEventsTable,
  leadCapturesTable,
  sprintSnapshotsTable,
  workspacesTable,
} from "./schema";
import type {
  AlertLogRecord,
  AlertType,
  AuditRunRecord,
  AuditStatus,
  BenchmarkAggregateStats,
  BenchmarkLeakBreakdown,
  BenchmarkSubmissionInput,
  DiscrepancyCategory,
  DiscrepancyRecord,
  DiscrepancyResolution,
  FounderScorecard,
  FunnelEventType,
  LeadCaptureRecord,
  MatchMode,
  MathWarning,
  ParsedInvoice,
  PlanTier,
  PoLineItem,
  ReceivingLineItem,
  SprintSnapshotRecord,
  WorkspaceDashboardSummary,
  WorkspaceRecord,
} from "../types";

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapWorkspace(row: typeof workspacesTable.$inferSelect): WorkspaceRecord {
  return {
    id: row.id,
    email: row.email ?? null,
    companyName: row.companyName ?? null,
    plan: (row.plan as PlanTier) || "free",
    stripeCustomerId: row.stripeCustomerId ?? null,
    stripeSubscriptionId: row.stripeSubscriptionId ?? null,
    freeAuditsUsed: row.freeAuditsUsed,
    toleranceDollars: row.toleranceDollars,
    tolerancePercent: row.tolerancePercent,
    alertThresholdDollars: row.alertThresholdDollars,
    disputeChaseDays: row.disputeChaseDays,
    alertEmail: row.alertEmail ?? null,
    alertWebhookUrl: row.alertWebhookUrl ?? null,
    weeklyDigestEnabled: Boolean(row.weeklyDigestEnabled),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapDiscrepancy(
  row: typeof discrepanciesTable.$inferSelect
): DiscrepancyRecord {
  return {
    id: row.id,
    auditRunId: row.auditRunId,
    workspaceId: row.workspaceId,
    sku: row.sku,
    description: row.description,
    category: row.category as DiscrepancyCategory,
    poQty: row.poQty ?? null,
    receivedQty: row.receivedQty ?? null,
    invoicedQty: row.invoicedQty ?? null,
    poUnitCost: row.poUnitCost ?? null,
    invoicedUnitCost: row.invoicedUnitCost ?? null,
    overchargeAmount: row.overchargeAmount,
    explanation: row.explanation,
    resolution: row.resolution as DiscrepancyResolution,
    createdAt: row.createdAt,
  };
}

function mapAuditRun(
  row: typeof auditRunsTable.$inferSelect,
  discrepancies: DiscrepancyRecord[]
): AuditRunRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    isSample: Boolean(row.isSample),
    matchMode: (row.matchMode as MatchMode) || "2_way",
    supplierName: row.supplierName,
    supplierEmail: row.supplierEmail ?? null,
    poNumber: row.poNumber,
    invoiceNumber: row.invoiceNumber,
    invoiceDate: row.invoiceDate,
    currency: row.currency,
    totalPoAmount: row.totalPoAmount,
    totalInvoicedAmount: row.totalInvoicedAmount,
    totalOverchargeAmount: row.totalOverchargeAmount,
    totalRecoveredAmount: row.totalRecoveredAmount,
    status: (row.status as AuditStatus) || "needs_review",
    disputedAt: row.disputedAt ?? null,
    lastNudgeAt: row.lastNudgeAt ?? null,
    poLines: safeParseJson<PoLineItem[]>(row.poLinesJson, []),
    receivingLines: safeParseJson<ReceivingLineItem[]>(
      row.receivingLinesJson,
      []
    ),
    parsedInvoice: safeParseJson<ParsedInvoice>(row.parsedInvoiceJson, {
      supplierName: row.supplierName,
      invoiceNumber: row.invoiceNumber,
      poNumber: row.poNumber,
      invoiceDate: row.invoiceDate,
      currency: row.currency,
      subtotal: row.totalInvoicedAmount,
      totalAmount: row.totalInvoicedAmount,
      lines: [],
      surcharges: [],
      extractionMethod: "csv_xlsx",
      mathWarnings: [],
    }),
    mathWarnings: safeParseJson<MathWarning[]>(row.mathWarningsJson, []),
    unlocked: Boolean(row.unlocked),
    discrepancies,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function isWorkspacePaid(workspace: WorkspaceRecord): boolean {
  return workspace.plan === "pro_monthly" || workspace.plan === "founder_annual";
}

export async function createWorkspace(
  partial?: Partial<Pick<WorkspaceRecord, "email" | "companyName">>
): Promise<WorkspaceRecord> {
  const now = nowIso();
  const id = newId("ws");
  await db.insert(workspacesTable).values({
    id,
    email: partial?.email ?? null,
    companyName: partial?.companyName ?? null,
    plan: "free",
    freeAuditsUsed: 0,
    toleranceDollars: 5,
    tolerancePercent: 1,
    alertThresholdDollars: 250,
    disputeChaseDays: 5,
    alertEmail: partial?.email ?? null,
    alertWebhookUrl: null,
    weeklyDigestEnabled: 1,
    createdAt: now,
    updatedAt: now,
  });
  const created = await getWorkspaceById(id);
  if (!created) throw new Error("Failed to create workspace");
  return created;
}

export async function getWorkspaceById(
  id: string
): Promise<WorkspaceRecord | null> {
  const rows = await db
    .select()
    .from(workspacesTable)
    .where(eq(workspacesTable.id, id))
    .limit(1);
  return rows[0] ? mapWorkspace(rows[0]) : null;
}

export async function getWorkspaceByEmail(
  email: string
): Promise<WorkspaceRecord | null> {
  const normalized = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(workspacesTable)
    .where(eq(workspacesTable.email, normalized))
    .limit(1);
  return rows[0] ? mapWorkspace(rows[0]) : null;
}

export async function listAllWorkspaces(): Promise<WorkspaceRecord[]> {
  const rows = await db.select().from(workspacesTable);
  return rows.map(mapWorkspace);
}

export async function updateWorkspaceSettings(
  workspaceId: string,
  updates: Partial<{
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
  }>
): Promise<WorkspaceRecord> {
  const payload: Record<string, unknown> = { updatedAt: nowIso() };
  if (updates.email !== undefined)
    payload.email = updates.email ? updates.email.trim().toLowerCase() : null;
  if (updates.companyName !== undefined) payload.companyName = updates.companyName;
  if (updates.plan !== undefined) payload.plan = updates.plan;
  if (updates.stripeCustomerId !== undefined)
    payload.stripeCustomerId = updates.stripeCustomerId;
  if (updates.stripeSubscriptionId !== undefined)
    payload.stripeSubscriptionId = updates.stripeSubscriptionId;
  if (updates.freeAuditsUsed !== undefined)
    payload.freeAuditsUsed = updates.freeAuditsUsed;
  if (updates.toleranceDollars !== undefined)
    payload.toleranceDollars = updates.toleranceDollars;
  if (updates.tolerancePercent !== undefined)
    payload.tolerancePercent = updates.tolerancePercent;
  if (updates.alertThresholdDollars !== undefined)
    payload.alertThresholdDollars = updates.alertThresholdDollars;
  if (updates.disputeChaseDays !== undefined)
    payload.disputeChaseDays = updates.disputeChaseDays;
  if (updates.alertEmail !== undefined)
    payload.alertEmail = updates.alertEmail?.trim() || null;
  if (updates.alertWebhookUrl !== undefined)
    payload.alertWebhookUrl = updates.alertWebhookUrl?.trim() || null;
  if (updates.weeklyDigestEnabled !== undefined)
    payload.weeklyDigestEnabled = updates.weeklyDigestEnabled ? 1 : 0;

  await db
    .update(workspacesTable)
    .set(payload)
    .where(eq(workspacesTable.id, workspaceId));

  // If upgrading to paid, unlock all existing audit runs in this workspace
  if (updates.plan === "pro_monthly" || updates.plan === "founder_annual") {
    await db
      .update(auditRunsTable)
      .set({ unlocked: 1, updatedAt: nowIso() })
      .where(eq(auditRunsTable.workspaceId, workspaceId));
  }

  const refreshed = await getWorkspaceById(workspaceId);
  if (!refreshed) throw new Error("Workspace not found after update");
  return refreshed;
}

export async function saveAuthCode(input: {
  workspaceId: string;
  email: string;
  codeHash: string;
  expiresAt: string;
}) {
  const id = newId("code");
  await db.insert(authCodesTable).values({
    id,
    workspaceId: input.workspaceId,
    email: input.email.trim().toLowerCase(),
    codeHash: input.codeHash,
    expiresAt: input.expiresAt,
    consumedAt: null,
    createdAt: nowIso(),
  });
  return id;
}

export async function consumeAuthCode(email: string, codeHash: string) {
  const normalized = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(authCodesTable)
    .where(
      and(
        eq(authCodesTable.email, normalized),
        eq(authCodesTable.codeHash, codeHash)
      )
    )
    .orderBy(desc(authCodesTable.createdAt))
    .limit(1);

  const record = rows[0];
  if (!record) return null;
  if (record.consumedAt) return null;
  if (new Date(record.expiresAt).getTime() < Date.now()) return null;

  await db
    .update(authCodesTable)
    .set({ consumedAt: nowIso() })
    .where(eq(authCodesTable.id, record.id));

  return record;
}

export async function findDuplicateInvoiceRun(
  workspaceId: string,
  invoiceNumber: string,
  supplierName: string,
  excludeAuditId?: string
): Promise<AuditRunRecord | null> {
  const rows = await db
    .select()
    .from(auditRunsTable)
    .where(eq(auditRunsTable.workspaceId, workspaceId));

  const targetInv = invoiceNumber.trim().toLowerCase();
  const targetSup = supplierName.trim().toLowerCase();

  const match = rows.find((r) => {
    if (excludeAuditId && r.id === excludeAuditId) return false;
    if (r.isSample) return false;
    return (
      r.invoiceNumber.trim().toLowerCase() === targetInv &&
      (r.supplierName.trim().toLowerCase() === targetSup || targetInv.length >= 4)
    );
  });

  if (!match) return null;
  return mapAuditRun(match, []);
}

export async function createAuditRun(input: {
  workspaceId: string;
  isSample: boolean;
  matchMode: MatchMode;
  supplierName: string;
  supplierEmail?: string | null;
  poNumber: string;
  invoiceNumber: string;
  invoiceDate: string;
  currency: string;
  totalPoAmount: number;
  totalInvoicedAmount: number;
  totalOverchargeAmount: number;
  status: AuditStatus;
  poLines: PoLineItem[];
  receivingLines: ReceivingLineItem[];
  parsedInvoice: ParsedInvoice;
  mathWarnings: MathWarning[];
  unlocked: boolean;
  discrepancies: Array<
    Omit<DiscrepancyRecord, "id" | "auditRunId" | "workspaceId" | "createdAt">
  >;
}): Promise<AuditRunRecord> {
  const id = newId("aud");
  const now = nowIso();

  await db.insert(auditRunsTable).values({
    id,
    workspaceId: input.workspaceId,
    isSample: input.isSample ? 1 : 0,
    matchMode: input.matchMode,
    supplierName: input.supplierName,
    supplierEmail: input.supplierEmail ?? null,
    poNumber: input.poNumber,
    invoiceNumber: input.invoiceNumber,
    invoiceDate: input.invoiceDate,
    currency: input.currency,
    totalPoAmount: input.totalPoAmount,
    totalInvoicedAmount: input.totalInvoicedAmount,
    totalOverchargeAmount: input.totalOverchargeAmount,
    totalRecoveredAmount: 0,
    status: input.status,
    disputedAt: null,
    lastNudgeAt: null,
    poLinesJson: JSON.stringify(input.poLines),
    receivingLinesJson: JSON.stringify(input.receivingLines),
    parsedInvoiceJson: JSON.stringify(input.parsedInvoice),
    mathWarningsJson: JSON.stringify(input.mathWarnings),
    unlocked: input.unlocked ? 1 : 0,
    createdAt: now,
    updatedAt: now,
  });

  for (const d of input.discrepancies) {
    await db.insert(discrepanciesTable).values({
      id: newId("disc"),
      auditRunId: id,
      workspaceId: input.workspaceId,
      sku: d.sku,
      description: d.description,
      category: d.category,
      poQty: d.poQty,
      receivedQty: d.receivedQty,
      invoicedQty: d.invoicedQty,
      poUnitCost: d.poUnitCost,
      invoicedUnitCost: d.invoicedUnitCost,
      overchargeAmount: d.overchargeAmount,
      explanation: d.explanation,
      resolution: d.resolution || "open",
      createdAt: now,
    });
  }

  const created = await getAuditRunById(input.workspaceId, id);
  if (!created) throw new Error("Failed to load created audit run");
  return created;
}

export async function replaceAuditDiscrepanciesAndInvoice(input: {
  workspaceId: string;
  auditRunId: string;
  parsedInvoice: ParsedInvoice;
  mathWarnings: MathWarning[];
  totalPoAmount: number;
  totalInvoicedAmount: number;
  totalOverchargeAmount: number;
  status: AuditStatus;
  discrepancies: Array<
    Omit<DiscrepancyRecord, "id" | "auditRunId" | "workspaceId" | "createdAt">
  >;
}): Promise<AuditRunRecord> {
  const now = nowIso();
  await db
    .delete(discrepanciesTable)
    .where(eq(discrepanciesTable.auditRunId, input.auditRunId));

  await db
    .update(auditRunsTable)
    .set({
      supplierName: input.parsedInvoice.supplierName,
      supplierEmail: input.parsedInvoice.supplierEmail ?? null,
      poNumber: input.parsedInvoice.poNumber,
      invoiceNumber: input.parsedInvoice.invoiceNumber,
      invoiceDate: input.parsedInvoice.invoiceDate,
      currency: input.parsedInvoice.currency,
      totalPoAmount: input.totalPoAmount,
      totalInvoicedAmount: input.totalInvoicedAmount,
      totalOverchargeAmount: input.totalOverchargeAmount,
      status: input.status,
      parsedInvoiceJson: JSON.stringify(input.parsedInvoice),
      mathWarningsJson: JSON.stringify(input.mathWarnings),
      updatedAt: now,
    })
    .where(
      and(
        eq(auditRunsTable.id, input.auditRunId),
        eq(auditRunsTable.workspaceId, input.workspaceId)
      )
    );

  for (const d of input.discrepancies) {
    await db.insert(discrepanciesTable).values({
      id: newId("disc"),
      auditRunId: input.auditRunId,
      workspaceId: input.workspaceId,
      sku: d.sku,
      description: d.description,
      category: d.category,
      poQty: d.poQty,
      receivedQty: d.receivedQty,
      invoicedQty: d.invoicedQty,
      poUnitCost: d.poUnitCost,
      invoicedUnitCost: d.invoicedUnitCost,
      overchargeAmount: d.overchargeAmount,
      explanation: d.explanation,
      resolution: d.resolution || "open",
      createdAt: now,
    });
  }

  const updated = await getAuditRunById(input.workspaceId, input.auditRunId);
  if (!updated) throw new Error("Audit run not found");
  return updated;
}

export async function getAuditRunById(
  workspaceId: string,
  auditRunId: string
): Promise<AuditRunRecord | null> {
  const rows = await db
    .select()
    .from(auditRunsTable)
    .where(
      and(
        eq(auditRunsTable.id, auditRunId),
        eq(auditRunsTable.workspaceId, workspaceId)
      )
    )
    .limit(1);

  if (!rows[0]) return null;
  const discRows = await db
    .select()
    .from(discrepanciesTable)
    .where(eq(discrepanciesTable.auditRunId, auditRunId));

  return mapAuditRun(rows[0], discRows.map(mapDiscrepancy));
}

export async function listAuditRuns(
  workspaceId: string
): Promise<AuditRunRecord[]> {
  const runs = await db
    .select()
    .from(auditRunsTable)
    .where(eq(auditRunsTable.workspaceId, workspaceId))
    .orderBy(desc(auditRunsTable.createdAt));

  if (runs.length === 0) return [];

  const allDiscs = await db
    .select()
    .from(discrepanciesTable)
    .where(eq(discrepanciesTable.workspaceId, workspaceId));

  const byRun = new Map<string, DiscrepancyRecord[]>();
  for (const row of allDiscs) {
    const mapped = mapDiscrepancy(row);
    const list = byRun.get(mapped.auditRunId) || [];
    list.push(mapped);
    byRun.set(mapped.auditRunId, list);
  }

  return runs.map((r) => mapAuditRun(r, byRun.get(r.id) || []));
}

export async function updateAuditRunStatus(input: {
  workspaceId: string;
  auditRunId: string;
  status: AuditStatus;
  recoveredAmount?: number;
  lastNudgeAt?: string;
}): Promise<AuditRunRecord> {
  const existing = await getAuditRunById(input.workspaceId, input.auditRunId);
  if (!existing) throw new Error("Audit run not found");

  const now = nowIso();
  const payload: Record<string, unknown> = {
    status: input.status,
    updatedAt: now,
  };

  if (input.status === "disputed" && !existing.disputedAt) {
    payload.disputedAt = now;
  }
  if (input.status === "credit_recovered") {
    payload.totalRecoveredAmount =
      input.recoveredAmount ?? existing.totalOverchargeAmount;
  }
  if (input.lastNudgeAt) {
    payload.lastNudgeAt = input.lastNudgeAt;
  }

  await db
    .update(auditRunsTable)
    .set(payload)
    .where(
      and(
        eq(auditRunsTable.id, input.auditRunId),
        eq(auditRunsTable.workspaceId, input.workspaceId)
      )
    );

  // Sync discrepancy resolutions with run-level status transitions
  if (
    input.status === "approved_clean" ||
    input.status === "disputed" ||
    input.status === "credit_recovered"
  ) {
    const targetRes: DiscrepancyResolution =
      input.status === "approved_clean"
        ? "accepted"
        : input.status === "disputed"
          ? "disputed"
          : "recovered";
    await db
      .update(discrepanciesTable)
      .set({ resolution: targetRes })
      .where(eq(discrepanciesTable.auditRunId, input.auditRunId));
  }

  const refreshed = await getAuditRunById(input.workspaceId, input.auditRunId);
  if (!refreshed) throw new Error("Audit run missing after update");
  return refreshed;
}

export async function updateDiscrepancyResolution(input: {
  workspaceId: string;
  auditRunId: string;
  discrepancyId: string;
  resolution: DiscrepancyResolution;
}): Promise<AuditRunRecord> {
  await db
    .update(discrepanciesTable)
    .set({ resolution: input.resolution })
    .where(
      and(
        eq(discrepanciesTable.id, input.discrepancyId),
        eq(discrepanciesTable.auditRunId, input.auditRunId),
        eq(discrepanciesTable.workspaceId, input.workspaceId)
      )
    );

  const run = await getAuditRunById(input.workspaceId, input.auditRunId);
  if (!run) throw new Error("Audit run not found");

  // Recompute recovered total & derived status
  const recovered = run.discrepancies
    .filter((d) => d.resolution === "recovered")
    .reduce((sum, d) => sum + d.overchargeAmount, 0);

  const allAccepted =
    run.discrepancies.length > 0 &&
    run.discrepancies.every((d) => d.resolution === "accepted");
  const allRecoveredOrAccepted =
    run.discrepancies.length > 0 &&
    run.discrepancies.every(
      (d) => d.resolution === "recovered" || d.resolution === "accepted"
    );
  const anyDisputed = run.discrepancies.some((d) => d.resolution === "disputed");

  let nextStatus: AuditStatus = "needs_review";
  if (allAccepted) nextStatus = "approved_clean";
  else if (allRecoveredOrAccepted && recovered > 0) nextStatus = "credit_recovered";
  else if (anyDisputed) nextStatus = "disputed";

  const now = nowIso();
  await db
    .update(auditRunsTable)
    .set({
      status: nextStatus,
      totalRecoveredAmount: Math.round(recovered * 100) / 100,
      disputedAt:
        nextStatus === "disputed" && !run.disputedAt ? now : run.disputedAt,
      updatedAt: now,
    })
    .where(eq(auditRunsTable.id, run.id));

  const refreshed = await getAuditRunById(input.workspaceId, input.auditRunId);
  if (!refreshed) throw new Error("Audit run missing");
  return refreshed;
}

export async function deleteAuditRun(workspaceId: string, auditRunId: string) {
  await db
    .delete(discrepanciesTable)
    .where(
      and(
        eq(discrepanciesTable.auditRunId, auditRunId),
        eq(discrepanciesTable.workspaceId, workspaceId)
      )
    );
  await db
    .delete(auditRunsTable)
    .where(
      and(
        eq(auditRunsTable.id, auditRunId),
        eq(auditRunsTable.workspaceId, workspaceId)
      )
    );
}

/**
 * Enforces the server-side "Aha-Then-Pay" teaser redaction:
 * - Sample audits are always 100% unlocked so visitors see the full experience.
 * - Paid workspaces see everything unlocked.
 * - Unpaid real audits keep totalOverchargeAmount + the highest-dollar discrepancy visible,
 *   and redact remaining discrepancies + raw proof details until Stripe Checkout unlocks them.
 */
export function applyPaywallProjection(
  run: AuditRunRecord,
  workspace: WorkspaceRecord
): AuditRunRecord {
  const fullAccess = run.isSample || run.unlocked || isWorkspacePaid(workspace);
  if (fullAccess) {
    return { ...run, unlocked: true };
  }

  const sorted = [...run.discrepancies].sort(
    (a, b) => b.overchargeAmount - a.overchargeAmount
  );

  const projectedDiscrepancies: DiscrepancyRecord[] = sorted.map((d, idx) => {
    if (idx === 0) return { ...d, redacted: false };
    return {
      ...d,
      sku: "LOCKED-SKU",
      description: "Upgrade to unlock full line-item proof & dispute draft",
      explanation: `Locked overcharge finding ($${d.overchargeAmount.toFixed(2)}). Subscribe to reveal exact SKU math and generate your Dispute Proof Packet.`,
      redacted: true,
    };
  });

  return {
    ...run,
    unlocked: false,
    discrepancies: projectedDiscrepancies,
  };
}

export function computeDashboardSummary(
  runs: AuditRunRecord[],
  disputeChaseDays: number
): WorkspaceDashboardSummary {
  let totalInvoicedDollars = 0;
  let cleanApReadyDollars = 0;
  let openOverchargeDollars = 0;
  let totalFlaggedDollars = 0;
  let recoveredDollars = 0;
  let openDisputesCount = 0;
  let overdueDisputesCount = 0;

  const cutoffMs = Date.now() - disputeChaseDays * 24 * 60 * 60 * 1000;

  for (const run of runs) {
    totalInvoicedDollars += run.totalInvoicedAmount;
    totalFlaggedDollars += run.totalOverchargeAmount;
    recoveredDollars += run.totalRecoveredAmount;

    if (run.status === "approved_clean") {
      cleanApReadyDollars += run.totalInvoicedAmount;
    } else if (run.status === "credit_recovered") {
      cleanApReadyDollars += Math.max(
        0,
        run.totalInvoicedAmount - run.totalRecoveredAmount
      );
    } else {
      openOverchargeDollars += Math.max(
        0,
        run.totalOverchargeAmount - run.totalRecoveredAmount
      );
    }

    if (run.status === "disputed") {
      openDisputesCount += 1;
      if (run.disputedAt && new Date(run.disputedAt).getTime() <= cutoffMs) {
        overdueDisputesCount += 1;
      }
    }
  }

  return {
    totalAuditedInvoices: runs.length,
    totalInvoicedDollars: Math.round(totalInvoicedDollars * 100) / 100,
    cleanApReadyDollars: Math.round(cleanApReadyDollars * 100) / 100,
    openOverchargeDollars: Math.round(openOverchargeDollars * 100) / 100,
    totalFlaggedDollars: Math.round(totalFlaggedDollars * 100) / 100,
    recoveredDollars: Math.round(recoveredDollars * 100) / 100,
    openDisputesCount,
    overdueDisputesCount,
  };
}

export async function logAlert(input: {
  workspaceId: string;
  auditRunId?: string | null;
  alertType: AlertType;
  channel: "email" | "webhook";
  status: "sent" | "skipped" | "failed";
  summary: string;
  payload: unknown;
}) {
  await db.insert(alertLogsTable).values({
    id: newId("alt"),
    workspaceId: input.workspaceId,
    auditRunId: input.auditRunId ?? null,
    alertType: input.alertType,
    channel: input.channel,
    status: input.status,
    summary: input.summary,
    payloadJson: JSON.stringify(input.payload),
    createdAt: nowIso(),
  });
}

export async function listAlertLogs(
  workspaceId: string,
  limit = 25
): Promise<AlertLogRecord[]> {
  const rows = await db
    .select()
    .from(alertLogsTable)
    .where(eq(alertLogsTable.workspaceId, workspaceId))
    .orderBy(desc(alertLogsTable.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    workspaceId: r.workspaceId,
    auditRunId: r.auditRunId ?? null,
    alertType: r.alertType as AlertType,
    channel: r.channel as "email" | "webhook",
    status: r.status as "sent" | "skipped" | "failed",
    summary: r.summary,
    payloadJson: r.payloadJson,
    createdAt: r.createdAt,
  }));
}

export async function recordFunnelEvent(input: {
  workspaceId: string;
  eventType: FunnelEventType;
  valueDollars?: number;
  metadata?: Record<string, unknown>;
}) {
  await db.insert(funnelEventsTable).values({
    id: newId("evt"),
    workspaceId: input.workspaceId,
    eventType: input.eventType,
    valueDollars: input.valueDollars ?? 0,
    metadataJson: JSON.stringify(input.metadata ?? {}),
    createdAt: nowIso(),
  });
}

export async function saveBenchmarkSubmission(input: {
  workspaceId: string;
  params: BenchmarkSubmissionInput;
  breakdown: BenchmarkLeakBreakdown;
}) {
  const id = newId("bmk");
  const now = nowIso();
  await db.insert(benchmarkSubmissionsTable).values({
    id,
    workspaceId: input.workspaceId,
    monthlyPoSpend: input.params.monthlyPoSpend,
    monthlyInvoices: input.params.monthlyInvoices,
    fulfillmentModel: input.params.fulfillmentModel,
    overseasSupplierPct: input.params.overseasSupplierPct,
    manualAuditRatePct: input.params.manualAuditRatePct,
    opsHourlyRate: input.params.opsHourlyRate,
    totalAnnualLeakage: input.breakdown.totalAnnualLeakage,
    estimatedLeakRatePct: input.breakdown.estimatedLeakRatePct,
    hoursWastedMonthly: input.breakdown.hoursWastedMonthly,
    breakdownJson: JSON.stringify(input.breakdown),
    createdAt: now,
  });
  return id;
}

export async function getBenchmarkAggregateStats(): Promise<BenchmarkAggregateStats> {
  const submissions = await db
    .select()
    .from(benchmarkSubmissionsTable)
    .orderBy(desc(benchmarkSubmissionsTable.createdAt));

  const realRuns = await db
    .select()
    .from(auditRunsTable)
    .where(ne(auditRunsTable.isSample, 1));

  const leakages = submissions
    .map((s) => s.totalAnnualLeakage)
    .sort((a, b) => a - b);

  const medianAnnualLeakage =
    leakages.length > 0
      ? leakages[Math.floor(leakages.length / 2)]
      : 28450;

  const avgLeakRatePct =
    submissions.length > 0
      ? Math.round(
          (submissions.reduce((s, r) => s + r.estimatedLeakRatePct, 0) /
            submissions.length) *
            100
        ) / 100
      : 2.15;

  const totalHiddenLeakageExposed =
    Math.round(
      submissions.reduce((s, r) => s + r.totalAnnualLeakage, 0) * 100
    ) / 100;

  const totalRealOverchargesCaught =
    Math.round(
      realRuns.reduce((s, r) => s + r.totalOverchargeAmount, 0) * 100
    ) / 100;

  // Aggregate leak category averages from real submissions (or realistic baseline if 0 yet)
  let priceSum = 0;
  let shortSum = 0;
  let surchargeSum = 0;
  let ghostSum = 0;
  let dupSum = 0;

  for (const sub of submissions) {
    const b = safeParseJson<BenchmarkLeakBreakdown | null>(
      sub.breakdownJson,
      null
    );
    if (!b) continue;
    priceSum += b.priceCreepAnnual;
    shortSum += b.shortShipAnnual;
    surchargeSum += b.surchargeAnnual;
    ghostSum += b.ghostSkuAnnual;
    dupSum += b.duplicateRiskAnnual;
  }

  const grandCatSum = priceSum + shortSum + surchargeSum + ghostSum + dupSum;
  const count = Math.max(1, submissions.length);

  const topLeakCategories =
    grandCatSum > 0
      ? [
          {
            category: "Unit-Price Creep",
            sharePct: Math.round((priceSum / grandCatSum) * 100),
            avgDollars: Math.round(priceSum / count),
          },
          {
            category: "3PL / FBA Short-Ships",
            sharePct: Math.round((shortSum / grandCatSum) * 100),
            avgDollars: Math.round(shortSum / count),
          },
          {
            category: "Unapproved Surcharges",
            sharePct: Math.round((surchargeSum / grandCatSum) * 100),
            avgDollars: Math.round(surchargeSum / count),
          },
          {
            category: "Duplicate Invoice Risk",
            sharePct: Math.round((dupSum / grandCatSum) * 100),
            avgDollars: Math.round(dupSum / count),
          },
          {
            category: "Ghost / Unordered SKUs",
            sharePct: Math.round((ghostSum / grandCatSum) * 100),
            avgDollars: Math.round(ghostSum / count),
          },
        ].sort((a, b) => b.sharePct - a.sharePct)
      : [
          { category: "Unit-Price Creep", sharePct: 36, avgDollars: 10240 },
          { category: "3PL / FBA Short-Ships", sharePct: 28, avgDollars: 7960 },
          { category: "Unapproved Surcharges", sharePct: 19, avgDollars: 5410 },
          { category: "Duplicate Invoice Risk", sharePct: 10, avgDollars: 2845 },
          { category: "Ghost / Unordered SKUs", sharePct: 7, avgDollars: 1995 },
        ];

  return {
    totalBenchmarksRun: submissions.length,
    totalAuditedInvoicesAllTime: realRuns.length,
    medianAnnualLeakage: Math.round(medianAnnualLeakage),
    avgLeakRatePct,
    totalHiddenLeakageExposed,
    totalRealOverchargesCaught,
    topLeakCategories,
    recentBenchmarks: submissions.slice(0, 8).map((s) => ({
      id: s.id,
      fulfillmentModel: s.fulfillmentModel,
      monthlyPoSpend: s.monthlyPoSpend,
      totalAnnualLeakage: s.totalAnnualLeakage,
      estimatedLeakRatePct: s.estimatedLeakRatePct,
      createdAt: s.createdAt,
    })),
  };
}

export async function createSprintSnapshot(input: {
  dayNumber: number;
  headline: string;
  notes?: string;
}): Promise<SprintSnapshotRecord> {
  const scorecard = await getFounderScorecard();
  const id = newId("snap");
  const now = nowIso();

  await db.insert(sprintSnapshotsTable).values({
    id,
    dayNumber: input.dayNumber,
    headline: input.headline,
    benchmarkRuns: scorecard.benchmarkRuns,
    sampleRuns: scorecard.sampleRuns,
    realUploads: scorecard.realUploads,
    hiddenLeakageExposed: scorecard.totalHiddenLeakageExposed,
    realOverchargesDetected: scorecard.totalOverchargesDetected,
    creditsRecovered: scorecard.totalCreditsRecovered,
    checkoutStarts: scorecard.checkoutStarts,
    paidWorkspaces: scorecard.paidWorkspaces,
    cashCollected: scorecard.arrCashEstimate,
    notes: input.notes || "",
    createdAt: now,
  });

  return {
    id,
    dayNumber: input.dayNumber,
    headline: input.headline,
    benchmarkRuns: scorecard.benchmarkRuns,
    sampleRuns: scorecard.sampleRuns,
    realUploads: scorecard.realUploads,
    hiddenLeakageExposed: scorecard.totalHiddenLeakageExposed,
    realOverchargesDetected: scorecard.totalOverchargesDetected,
    creditsRecovered: scorecard.totalCreditsRecovered,
    checkoutStarts: scorecard.checkoutStarts,
    paidWorkspaces: scorecard.paidWorkspaces,
    cashCollected: scorecard.arrCashEstimate,
    notes: input.notes || "",
    createdAt: now,
  };
}

function mapLeadCapture(
  row: typeof leadCapturesTable.$inferSelect
): LeadCaptureRecord {
  const defaultBreakdown: BenchmarkLeakBreakdown = {
    priceCreepAnnual: 0,
    shortShipAnnual: 0,
    surchargeAnnual: 0,
    ghostSkuAnnual: 0,
    duplicateRiskAnnual: 0,
    totalAnnualLeakage: row.totalAnnualLeakage,
    monthlyLeakage: Math.round((row.totalAnnualLeakage / 12) * 100) / 100,
    hoursWastedMonthly: 0,
    laborCostAnnual: 0,
    estimatedLeakRatePct: row.estimatedLeakRatePct,
    paybackDaysOnAnnualPlan: 1,
    peerPercentile: 50,
  };
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    benchmarkSubmissionId: row.benchmarkSubmissionId ?? null,
    email: row.email,
    companyName: row.companyName ?? null,
    kitToken: row.kitToken,
    unsubscribeToken: row.unsubscribeToken,
    monthlyPoSpend: row.monthlyPoSpend,
    monthlyInvoices: row.monthlyInvoices,
    fulfillmentModel:
      (row.fulfillmentModel as "3pl" | "amazon_fba" | "in_house") || "3pl",
    overseasSupplierPct: row.overseasSupplierPct,
    manualAuditRatePct: row.manualAuditRatePct,
    opsHourlyRate: row.opsHourlyRate,
    totalAnnualLeakage: row.totalAnnualLeakage,
    estimatedLeakRatePct: row.estimatedLeakRatePct,
    breakdown: safeParseJson<BenchmarkLeakBreakdown>(
      row.breakdownJson,
      defaultBreakdown
    ),
    utmSource: row.utmSource ?? null,
    utmMedium: row.utmMedium ?? null,
    utmCampaign: row.utmCampaign ?? null,
    referrer: row.referrer ?? null,
    dripStage: row.dripStage,
    lastEmailSentAt: row.lastEmailSentAt ?? null,
    unsubscribedAt: row.unsubscribedAt ?? null,
    downloadCount: row.downloadCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getLeadByEmail(
  email: string
): Promise<LeadCaptureRecord | null> {
  const normalized = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(leadCapturesTable)
    .where(eq(leadCapturesTable.email, normalized))
    .limit(1);
  return rows[0] ? mapLeadCapture(rows[0]) : null;
}

export async function getLeadByKitToken(
  kitToken: string
): Promise<LeadCaptureRecord | null> {
  const cleaned = kitToken.trim();
  if (!cleaned) return null;
  const rows = await db
    .select()
    .from(leadCapturesTable)
    .where(eq(leadCapturesTable.kitToken, cleaned))
    .limit(1);
  return rows[0] ? mapLeadCapture(rows[0]) : null;
}

export async function getLeadByUnsubscribeToken(
  unsubscribeToken: string
): Promise<LeadCaptureRecord | null> {
  const cleaned = unsubscribeToken.trim();
  if (!cleaned) return null;
  const rows = await db
    .select()
    .from(leadCapturesTable)
    .where(eq(leadCapturesTable.unsubscribeToken, cleaned))
    .limit(1);
  return rows[0] ? mapLeadCapture(rows[0]) : null;
}

export async function listLeadCaptures(): Promise<LeadCaptureRecord[]> {
  const rows = await db
    .select()
    .from(leadCapturesTable)
    .orderBy(desc(leadCapturesTable.createdAt));
  return rows.map(mapLeadCapture);
}

export async function upsertLeadCapture(input: {
  workspaceId: string;
  benchmarkSubmissionId: string | null;
  email: string;
  companyName?: string | null;
  params: BenchmarkSubmissionInput;
  breakdown: BenchmarkLeakBreakdown;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  referrer?: string | null;
}): Promise<{ lead: LeadCaptureRecord; isExisting: boolean }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanedCompany = input.companyName?.trim() || null;
  const now = nowIso();
  const existing = await getLeadByEmail(normalizedEmail);

  if (existing) {
    // Repeat submission: update benchmark & company without restarting drip or changing kitToken
    await db
      .update(leadCapturesTable)
      .set({
        benchmarkSubmissionId:
          input.benchmarkSubmissionId ?? existing.benchmarkSubmissionId,
        companyName: cleanedCompany ?? existing.companyName,
        monthlyPoSpend: input.params.monthlyPoSpend,
        monthlyInvoices: input.params.monthlyInvoices,
        fulfillmentModel: input.params.fulfillmentModel,
        overseasSupplierPct: input.params.overseasSupplierPct,
        manualAuditRatePct: input.params.manualAuditRatePct,
        opsHourlyRate: input.params.opsHourlyRate,
        totalAnnualLeakage: input.breakdown.totalAnnualLeakage,
        estimatedLeakRatePct: input.breakdown.estimatedLeakRatePct,
        breakdownJson: JSON.stringify(input.breakdown),
        utmSource: existing.utmSource ?? input.utmSource?.trim() ?? null,
        utmMedium: existing.utmMedium ?? input.utmMedium?.trim() ?? null,
        utmCampaign: existing.utmCampaign ?? input.utmCampaign?.trim() ?? null,
        referrer: existing.referrer ?? input.referrer?.trim() ?? null,
        updatedAt: now,
      })
      .where(eq(leadCapturesTable.id, existing.id));

    const refreshed = await getLeadByEmail(normalizedEmail);
    if (!refreshed) throw new Error("Failed to reload updated lead capture");
    return { lead: refreshed, isExisting: true };
  }

  const id = newId("lead");
  const kitToken = crypto.randomBytes(16).toString("hex");
  const unsubscribeToken = crypto.randomBytes(16).toString("hex");

  await db.insert(leadCapturesTable).values({
    id,
    workspaceId: input.workspaceId,
    benchmarkSubmissionId: input.benchmarkSubmissionId,
    email: normalizedEmail,
    companyName: cleanedCompany,
    kitToken,
    unsubscribeToken,
    monthlyPoSpend: input.params.monthlyPoSpend,
    monthlyInvoices: input.params.monthlyInvoices,
    fulfillmentModel: input.params.fulfillmentModel,
    overseasSupplierPct: input.params.overseasSupplierPct,
    manualAuditRatePct: input.params.manualAuditRatePct,
    opsHourlyRate: input.params.opsHourlyRate,
    totalAnnualLeakage: input.breakdown.totalAnnualLeakage,
    estimatedLeakRatePct: input.breakdown.estimatedLeakRatePct,
    breakdownJson: JSON.stringify(input.breakdown),
    utmSource: input.utmSource?.trim() || null,
    utmMedium: input.utmMedium?.trim() || null,
    utmCampaign: input.utmCampaign?.trim() || null,
    referrer: input.referrer?.trim() || null,
    dripStage: 0,
    lastEmailSentAt: null,
    unsubscribedAt: null,
    downloadCount: 0,
    createdAt: now,
    updatedAt: now,
  });

  const created = await getLeadByEmail(normalizedEmail);
  if (!created) throw new Error("Failed to create lead capture");
  return { lead: created, isExisting: false };
}

export async function incrementLeadDownloadCount(
  leadId: string
): Promise<void> {
  const rows = await db
    .select()
    .from(leadCapturesTable)
    .where(eq(leadCapturesTable.id, leadId))
    .limit(1);
  if (!rows[0]) return;
  await db
    .update(leadCapturesTable)
    .set({
      downloadCount: (rows[0].downloadCount || 0) + 1,
      updatedAt: nowIso(),
    })
    .where(eq(leadCapturesTable.id, leadId));
}

export async function markLeadDripSent(input: {
  leadId: string;
  dripStage: number;
}): Promise<void> {
  const now = nowIso();
  await db
    .update(leadCapturesTable)
    .set({
      dripStage: input.dripStage,
      lastEmailSentAt: now,
      updatedAt: now,
    })
    .where(eq(leadCapturesTable.id, input.leadId));
}

export async function markLeadUnsubscribed(
  unsubscribeToken: string
): Promise<LeadCaptureRecord | null> {
  const lead = await getLeadByUnsubscribeToken(unsubscribeToken);
  if (!lead) return null;
  if (!lead.unsubscribedAt) {
    const now = nowIso();
    await db
      .update(leadCapturesTable)
      .set({
        unsubscribedAt: now,
        updatedAt: now,
      })
      .where(eq(leadCapturesTable.id, lead.id));
  }
  return getLeadByUnsubscribeToken(unsubscribeToken);
}

export async function getFounderScorecard(): Promise<FounderScorecard> {
  const workspaces = await db.select().from(workspacesTable);
  const runs = await db
    .select()
    .from(auditRunsTable)
    .where(ne(auditRunsTable.isSample, 1));
  const benchmarks = await db.select().from(benchmarkSubmissionsTable);
  const leadRows = await db
    .select()
    .from(leadCapturesTable)
    .orderBy(desc(leadCapturesTable.createdAt));
  const leads = leadRows.map(mapLeadCapture);
  const snapshots = await db
    .select()
    .from(sprintSnapshotsTable)
    .orderBy(desc(sprintSnapshotsTable.dayNumber), desc(sprintSnapshotsTable.createdAt));
  const events = await db
    .select()
    .from(funnelEventsTable)
    .orderBy(desc(funnelEventsTable.createdAt));

  let paidWorkspaces = 0;
  let mrrEstimate = 0;
  let arrCashEstimate = 0;
  let claimedWorkspaces = 0;

  for (const ws of workspaces) {
    if (ws.email) claimedWorkspaces += 1;
    if (ws.plan === "pro_monthly") {
      paidWorkspaces += 1;
      mrrEstimate += 49;
      arrCashEstimate += 49;
    } else if (ws.plan === "founder_annual") {
      paidWorkspaces += 1;
      mrrEstimate += 25; // ~$299/12
      arrCashEstimate += 299;
    }
  }

  let landingViews = 0;
  const benchmarkRuns = benchmarks.length;
  let sampleRuns = 0;
  let realUploads = 0;
  let checkoutStarts = 0;
  let exportsDownloaded = 0;

  for (const e of events) {
    if (e.eventType === "landing_view") landingViews += 1;
    if (e.eventType === "sample_run") sampleRuns += 1;
    if (e.eventType === "real_upload") realUploads += 1;
    if (e.eventType === "checkout_started") checkoutStarts += 1;
    if (e.eventType === "export_downloaded") exportsDownloaded += 1;
  }

  const totalLeadsCaptured = leads.length;
  const totalKitDownloads = leads.reduce((s, l) => s + l.downloadCount, 0);
  const activeDripLeads = leads.filter(
    (l) => !l.unsubscribedAt && l.dripStage < 2
  ).length;

  const totalHiddenLeakageExposed = benchmarks.reduce(
    (s, b) => s + b.totalAnnualLeakage,
    0
  );
  const totalOverchargesDetected = runs.reduce(
    (s, r) => s + r.totalOverchargeAmount,
    0
  );
  const totalCreditsRecovered = runs.reduce(
    (s, r) => s + r.totalRecoveredAmount,
    0
  );

  const paidTarget = 3;
  const gateStatus =
    paidWorkspaces >= paidTarget
      ? "VALIDATED"
      : realUploads > 0 ||
          checkoutStarts > 0 ||
          benchmarkRuns > 0 ||
          totalLeadsCaptured > 0
        ? "ON_TRACK"
        : "NEEDS_DISTRIBUTION";

  return {
    sprintStartDate: "2026-12-09",
    paidTarget,
    totalWorkspaces: workspaces.length,
    claimedWorkspaces,
    paidWorkspaces,
    mrrEstimate: Math.round(mrrEstimate * 100) / 100,
    arrCashEstimate: Math.round(arrCashEstimate * 100) / 100,
    landingViews,
    benchmarkRuns,
    totalLeadsCaptured,
    totalKitDownloads,
    activeDripLeads,
    sampleRuns,
    realUploads,
    checkoutStarts,
    exportsDownloaded,
    totalHiddenLeakageExposed: Math.round(totalHiddenLeakageExposed * 100) / 100,
    totalOverchargesDetected: Math.round(totalOverchargesDetected * 100) / 100,
    totalCreditsRecovered: Math.round(totalCreditsRecovered * 100) / 100,
    gateStatus,
    snapshots: snapshots.map((s) => ({
      id: s.id,
      dayNumber: s.dayNumber,
      headline: s.headline,
      benchmarkRuns: s.benchmarkRuns,
      sampleRuns: s.sampleRuns,
      realUploads: s.realUploads,
      hiddenLeakageExposed: s.hiddenLeakageExposed,
      realOverchargesDetected: s.realOverchargesDetected,
      creditsRecovered: s.creditsRecovered,
      checkoutStarts: s.checkoutStarts,
      paidWorkspaces: s.paidWorkspaces,
      cashCollected: s.cashCollected,
      notes: s.notes,
      createdAt: s.createdAt,
    })),
    leads: leads.slice(0, 100),
    recentEvents: events.slice(0, 30).map((e) => ({
      id: e.id,
      workspaceId: e.workspaceId,
      eventType: e.eventType as FunnelEventType,
      valueDollars: e.valueDollars,
      createdAt: e.createdAt,
    })),
  };
}
