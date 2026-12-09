"use client";

import React, { useState } from "react";
import { Bell, CheckCircle2, Lock, Save, Send, X } from "lucide-react";
import type { AlertLogRecord, WorkspaceRecord } from "@/lib/types";

interface Props {
  open: boolean;
  workspace: WorkspaceRecord;
  isPaid: boolean;
  alertLogs: AlertLogRecord[];
  onClose: () => void;
  onSaved: (workspace: WorkspaceRecord) => void;
  onRefreshLogs: () => void;
  onUpgrade: () => void;
}

export function SettingsModal({
  open,
  workspace,
  isPaid,
  alertLogs,
  onClose,
  onSaved,
  onRefreshLogs,
  onUpgrade,
}: Props) {
  const [companyName, setCompanyName] = useState(workspace.companyName || "");
  const [toleranceDollars, setToleranceDollars] = useState(
    String(workspace.toleranceDollars)
  );
  const [tolerancePercent, setTolerancePercent] = useState(
    String(workspace.tolerancePercent)
  );
  const [alertThresholdDollars, setAlertThresholdDollars] = useState(
    String(workspace.alertThresholdDollars)
  );
  const [disputeChaseDays, setDisputeChaseDays] = useState(
    String(workspace.disputeChaseDays)
  );
  const [alertEmail, setAlertEmail] = useState(workspace.alertEmail || "");
  const [alertWebhookUrl, setAlertWebhookUrl] = useState(
    workspace.alertWebhookUrl || ""
  );
  const [weeklyDigestEnabled, setWeeklyDigestEnabled] = useState(
    workspace.weeklyDigestEnabled
  );

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/workspace", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: companyName.trim() || null,
          toleranceDollars: Number(toleranceDollars) || 0,
          tolerancePercent: Number(tolerancePercent) || 0,
          alertThresholdDollars: Number(alertThresholdDollars) || 250,
          disputeChaseDays: Math.max(1, Number(disputeChaseDays) || 5),
          alertEmail: alertEmail.trim() || "",
          alertWebhookUrl: alertWebhookUrl.trim() || "",
          weeklyDigestEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      onSaved(data.workspace);
      setFeedback("Saved rules & alert channels.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleTestAlert() {
    if (!isPaid) {
      onClose();
      onUpgrade();
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/alerts/test", { method: "POST" });
      const data = await res.json();
      if (res.status === 402) {
        onClose();
        onUpgrade();
        return;
      }
      if (!res.ok) throw new Error(data.error || "Test failed");
      const summary = (data.results || [])
        .map((r: { channel: string; status: string; note?: string }) =>
          `${r.channel}: ${r.status}${r.note ? ` (${r.note})` : ""}`
        )
        .join(" · ");
      setFeedback(`Test alert dispatched — ${summary || "done"}`);
      onRefreshLogs();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="panel w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#202738] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Audit Tolerances &amp; Automated Alerting
              </h2>
              <p className="text-xs text-[#8b96b0]">
                Configure variance thresholds, overdue dispute nudges, Email, and Slack/Discord/Telegram webhooks.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8b96b0] hover:bg-[#1a2030] hover:text-white cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#c9d3eb] mb-1">
              Brand / Company Name (shown on Dispute Proof Packets)
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Northstar Goods LLC"
              className="field-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#c9d3eb] mb-1">
                Ignore Variances Under ($)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={toleranceDollars}
                onChange={(e) => setToleranceDollars(e.target.value)}
                className="field-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#c9d3eb] mb-1">
                Price Variance Tolerance (%)
              </label>
              <input
                type="number"
                step="0.25"
                min="0"
                max="50"
                value={tolerancePercent}
                onChange={(e) => setTolerancePercent(e.target.value)}
                className="field-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#c9d3eb] mb-1">
                Instant High-Dollar Alert Threshold ($)
              </label>
              <input
                type="number"
                step="25"
                min="0"
                value={alertThresholdDollars}
                onChange={(e) => setAlertThresholdDollars(e.target.value)}
                className="field-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#c9d3eb] mb-1">
                Overdue Dispute Nudge After (Days)
              </label>
              <input
                type="number"
                min="1"
                max="60"
                value={disputeChaseDays}
                onChange={(e) => setDisputeChaseDays(e.target.value)}
                className="field-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="border-t border-[#1f2637] pt-4 space-y-3">
            {!isPaid && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-amber-200">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>Paid Recurring Fix:</strong> Save your alert channels
                    now, then upgrade ($49/mo or $299/yr) to activate live
                    Slack/Email overcharge alerts, overdue credit chasers &amp; weekly digests.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onUpgrade();
                  }}
                  className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-500 cursor-pointer"
                >
                  Unlock
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#c9d3eb] mb-1">
                Alert Email Address (Resend / SMTP)
              </label>
              <input
                type="email"
                value={alertEmail}
                onChange={(e) => setAlertEmail(e.target.value)}
                placeholder="ops@yourbrand.com"
                className="field-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#c9d3eb] mb-1">
                Webhook URL (Slack, Discord, or Telegram Bot API)
              </label>
              <input
                type="url"
                value={alertWebhookUrl}
                onChange={(e) => setAlertWebhookUrl(e.target.value)}
                placeholder="https://hooks.slack.com/services/..."
                className="field-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#c8d2ea] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={weeklyDigestEnabled}
                onChange={(e) => setWeeklyDigestEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[#323c54] bg-[#080a0f]"
              />
              Send Weekly Recovery Digest every Monday at 8:00 AM
            </label>
          </div>

          {feedback && (
            <div className="flex items-center gap-2 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {feedback}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleTestAlert}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3750] bg-[#141a29] px-3.5 py-2 text-xs font-semibold text-[#d2dcf4] hover:border-indigo-400 cursor-pointer disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {testing ? "Testing..." : "Send Test Alert"}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#2a334a] px-4 py-2 text-xs font-semibold text-[#a5b0c9] hover:text-white cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </div>
        </form>

        {/* Recent Alert Logs */}
        <div className="mt-6 border-t border-[#202738] pt-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#8591ab] mb-2.5">
            Recent Alert Delivery Log ({alertLogs.length})
          </div>
          {alertLogs.length === 0 ? (
            <p className="text-xs text-[#69758f]">
              No alerts dispatched yet. Save an Email or Webhook URL above and click &ldquo;Send Test Alert&rdquo;.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {alertLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#0a0d14] border border-[#1d2436] px-3 py-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="font-mono uppercase text-indigo-300 mr-2">
                      [{log.channel}]
                    </span>
                    <span className="text-[#d2dbf0] truncate">{log.summary}</span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      log.status === "sent"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : log.status === "skipped"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {log.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
