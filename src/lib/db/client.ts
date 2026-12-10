import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";

type SqliteValue = string | number | bigint | Uint8Array | null;

interface StatementSyncLike {
  setReturnArrays(enabled: boolean): void;
  run(...params: SqliteValue[]): unknown;
  get(...params: SqliteValue[]): unknown;
  all(...params: SqliteValue[]): unknown[];
}

interface DatabaseSyncLike {
  exec(sql: string): void;
  prepare(sql: string): StatementSyncLike;
}

const globalForDb = globalThis as unknown as {
  __dockcheckSqlite?: DatabaseSyncLike;
};

function getDatabasePath(): string {
  const configured = process.env.DATABASE_PATH || "./data/dockcheck.db";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

function getRawSqlite(): DatabaseSyncLike {
  if (globalForDb.__dockcheckSqlite) {
    return globalForDb.__dockcheckSqlite;
  }

  const dbPath = getDatabasePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeSqlite = require("node:sqlite") as {
    DatabaseSync: new (location: string) => DatabaseSyncLike;
  };

  const sqlite = new nodeSqlite.DatabaseSync(dbPath);
  sqlite.exec("PRAGMA journal_mode = WAL;");
  sqlite.exec("PRAGMA busy_timeout = 5000;");
  sqlite.exec("PRAGMA foreign_keys = ON;");

  initializeTables(sqlite);
  globalForDb.__dockcheckSqlite = sqlite;
  return sqlite;
}

function initializeTables(sqlite: DatabaseSyncLike) {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      email TEXT,
      company_name TEXT,
      plan TEXT NOT NULL DEFAULT 'free',
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      free_audits_used INTEGER NOT NULL DEFAULT 0,
      tolerance_dollars REAL NOT NULL DEFAULT 5,
      tolerance_percent REAL NOT NULL DEFAULT 1,
      alert_threshold_dollars REAL NOT NULL DEFAULT 250,
      dispute_chase_days INTEGER NOT NULL DEFAULT 5,
      alert_email TEXT,
      alert_webhook_url TEXT,
      weekly_digest_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_codes (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_runs (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0,
      match_mode TEXT NOT NULL DEFAULT '2_way',
      supplier_name TEXT NOT NULL,
      supplier_email TEXT,
      po_number TEXT NOT NULL,
      invoice_number TEXT NOT NULL,
      invoice_date TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      total_po_amount REAL NOT NULL DEFAULT 0,
      total_invoiced_amount REAL NOT NULL DEFAULT 0,
      total_overcharge_amount REAL NOT NULL DEFAULT 0,
      total_recovered_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'needs_review',
      disputed_at TEXT,
      last_nudge_at TEXT,
      po_lines_json TEXT NOT NULL,
      receiving_lines_json TEXT NOT NULL,
      parsed_invoice_json TEXT NOT NULL,
      math_warnings_json TEXT NOT NULL,
      unlocked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_runs_workspace
      ON audit_runs (workspace_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_audit_runs_dup
      ON audit_runs (workspace_id, invoice_number, supplier_name);

    CREATE TABLE IF NOT EXISTS discrepancies (
      id TEXT PRIMARY KEY,
      audit_run_id TEXT NOT NULL,
      workspace_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      po_qty REAL,
      received_qty REAL,
      invoiced_qty REAL,
      po_unit_cost REAL,
      invoiced_unit_cost REAL,
      overcharge_amount REAL NOT NULL DEFAULT 0,
      explanation TEXT NOT NULL,
      resolution TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_discrepancies_run
      ON discrepancies (audit_run_id);

    CREATE TABLE IF NOT EXISTS alert_logs (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      audit_run_id TEXT,
      alert_type TEXT NOT NULL,
      channel TEXT NOT NULL,
      status TEXT NOT NULL,
      summary TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS funnel_events (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      value_dollars REAL NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS benchmark_submissions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      monthly_po_spend REAL NOT NULL,
      monthly_invoices INTEGER NOT NULL,
      fulfillment_model TEXT NOT NULL,
      overseas_supplier_pct REAL NOT NULL,
      manual_audit_rate_pct REAL NOT NULL,
      ops_hourly_rate REAL NOT NULL,
      total_annual_leakage REAL NOT NULL,
      estimated_leak_rate_pct REAL NOT NULL,
      hours_wasted_monthly REAL NOT NULL,
      breakdown_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sprint_snapshots (
      id TEXT PRIMARY KEY,
      day_number INTEGER NOT NULL,
      headline TEXT NOT NULL,
      benchmark_runs INTEGER NOT NULL DEFAULT 0,
      sample_runs INTEGER NOT NULL DEFAULT 0,
      real_uploads INTEGER NOT NULL DEFAULT 0,
      hidden_leakage_exposed REAL NOT NULL DEFAULT 0,
      real_overcharges_detected REAL NOT NULL DEFAULT 0,
      credits_recovered REAL NOT NULL DEFAULT 0,
      checkout_starts INTEGER NOT NULL DEFAULT 0,
      paid_workspaces INTEGER NOT NULL DEFAULT 0,
      cash_collected REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lead_captures (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      benchmark_submission_id TEXT,
      email TEXT NOT NULL,
      company_name TEXT,
      kit_token TEXT NOT NULL,
      unsubscribe_token TEXT NOT NULL,
      monthly_po_spend REAL NOT NULL,
      monthly_invoices INTEGER NOT NULL,
      fulfillment_model TEXT NOT NULL,
      overseas_supplier_pct REAL NOT NULL,
      manual_audit_rate_pct REAL NOT NULL,
      ops_hourly_rate REAL NOT NULL,
      total_annual_leakage REAL NOT NULL,
      estimated_leak_rate_pct REAL NOT NULL,
      breakdown_json TEXT NOT NULL,
      utm_source TEXT,
      utm_medium TEXT,
      utm_campaign TEXT,
      referrer TEXT,
      drip_stage INTEGER NOT NULL DEFAULT 0,
      last_email_sent_at TEXT,
      unsubscribed_at TEXT,
      download_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_captures_email
      ON lead_captures (email);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_captures_kit_token
      ON lead_captures (kit_token);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_captures_unsub_token
      ON lead_captures (unsubscribe_token);
  `);
}

function normalizeParam(value: unknown): SqliteValue {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  return JSON.stringify(value);
}

export const db = drizzle(
  async (sql, params, method) => {
    const sqlite = getRawSqlite();
    const stmt = sqlite.prepare(sql);
    const bound = params.map(normalizeParam);

    if (method === "run") {
      stmt.run(...bound);
      return { rows: [] };
    }

    stmt.setReturnArrays(true);
    if (method === "get") {
      const row = stmt.get(...bound);
      return { rows: (row as unknown[] | undefined) as unknown as unknown[] };
    }

    const rows = stmt.all(...bound) as unknown[][];
    return { rows };
  },
  { schema }
);

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function getRawDb(): DatabaseSyncLike {
  return getRawSqlite();
}
