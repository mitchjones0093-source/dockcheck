import nodemailer from "nodemailer";
import {
  isWorkspacePaid,
  listAllWorkspaces,
  listAuditRuns,
  logAlert,
  updateAuditRunStatus,
} from "../db/repositories";
import { nowIso } from "../db/client";
import { getPublicAppUrl } from "../app-url";
import type { AlertType, AuditRunRecord, WorkspaceRecord } from "../types";

export async function sendEmailMessage(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}): Promise<{ delivered: boolean; provider: string; error?: string }> {
  const from =
    process.env.EMAIL_FROM || "DockCheck Alerts <alerts@dockcheck.app>";

  // 1) Resend HTTP API
  if (process.env.RESEND_API_KEY) {
    try {
      const resendPayload: Record<string, unknown> = {
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
      };
      if (input.html) resendPayload.html = input.html;
      if (input.replyTo) resendPayload.reply_to = input.replyTo;

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(resendPayload),
      });
      if (!res.ok) {
        const body = await res.text();
        return {
          delivered: false,
          provider: "resend",
          error: `Resend HTTP ${res.status}: ${body.slice(0, 200)}`,
        };
      }
      return { delivered: true, provider: "resend" };
    } catch (err) {
      return {
        delivered: false,
        provider: "resend",
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // 2) SMTP via Nodemailer
  if (process.env.SMTP_HOST) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT || 587) === 465,
        auth: process.env.SMTP_USER
          ? {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS || "",
            }
          : undefined,
      });

      await transporter.sendMail({
        from,
        to: input.to,
        replyTo: input.replyTo,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      return { delivered: true, provider: "smtp" };
    } catch (err) {
      return {
        delivered: false,
        provider: "smtp",
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // 3) Local dev preview fallback
  console.log(
    `[DockCheck Email Dev Preview] To: ${input.to} | Subject: ${input.subject}\n${input.text}`
  );
  return { delivered: false, provider: "dev_console" };
}

export async function sendWebhookMessage(
  webhookUrl: string,
  title: string,
  markdownText: string
): Promise<{ delivered: boolean; error?: string }> {
  try {
    const lower = webhookUrl.toLowerCase();
    let payload: Record<string, unknown>;

    if (lower.includes("discord.com/api/webhooks")) {
      payload = { content: `**${title}**\n${markdownText}` };
    } else if (lower.includes("api.telegram.org")) {
      payload = { text: `${title}\n\n${markdownText}` };
    } else {
      // Slack & generic JSON webhooks
      payload = { text: `*${title}*\n${markdownText}` };
    }

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return {
        delivered: false,
        error: `Webhook HTTP ${res.status}`,
      };
    }
    return { delivered: true };
  } catch (err) {
    return {
      delivered: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function deliverToWorkspaceChannels(input: {
  workspace: WorkspaceRecord;
  auditRunId?: string | null;
  alertType: AlertType;
  title: string;
  bodyText: string;
}) {
  const { workspace, auditRunId, alertType, title, bodyText } = input;
  const results: Array<{ channel: "email" | "webhook"; status: string; note?: string }> = [];

  if (workspace.alertEmail) {
    const emailRes = await sendEmailMessage({
      to: workspace.alertEmail,
      subject: `[DockCheck] ${title}`,
      text: bodyText,
    });
    const status = emailRes.delivered
      ? "sent"
      : emailRes.provider === "dev_console"
        ? "skipped"
        : "failed";
    await logAlert({
      workspaceId: workspace.id,
      auditRunId,
      alertType,
      channel: "email",
      status,
      summary: `${title} -> ${workspace.alertEmail} (${emailRes.provider})`,
      payload: { to: workspace.alertEmail, title, error: emailRes.error },
    });
    results.push({
      channel: "email",
      status,
      note: emailRes.error || emailRes.provider,
    });
  }

  if (workspace.alertWebhookUrl) {
    const whRes = await sendWebhookMessage(
      workspace.alertWebhookUrl,
      title,
      bodyText
    );
    const status = whRes.delivered ? "sent" : "failed";
    await logAlert({
      workspaceId: workspace.id,
      auditRunId,
      alertType,
      channel: "webhook",
      status,
      summary: `${title} -> Webhook (${status})`,
      payload: { title, error: whRes.error },
    });
    results.push({
      channel: "webhook",
      status,
      note: whRes.error,
    });
  }

  return results;
}

export async function dispatchInstantAuditAlerts(
  workspace: WorkspaceRecord,
  run: AuditRunRecord
) {
  if (run.isSample) return [];
  if (!isWorkspacePaid(workspace)) return [];

  const hasDuplicate = run.discrepancies.some(
    (d) => d.category === "duplicate_invoice"
  );
  const exceedsThreshold =
    run.totalOverchargeAmount >= workspace.alertThresholdDollars;

  if (!hasDuplicate && !exceedsThreshold) return [];

  const alertType: AlertType = hasDuplicate ? "duplicate" : "high_dollar";
  const title = hasDuplicate
    ? `Duplicate Invoice Blocked: #${run.invoiceNumber} ($${run.totalInvoicedAmount.toFixed(2)})`
    : `High-Dollar Overcharge Alert: $${run.totalOverchargeAmount.toFixed(2)} on #${run.invoiceNumber}`;

  const topFindings = run.discrepancies
    .slice(0, 4)
    .map((d) => `• ${d.sku} (${d.category}): +$${d.overchargeAmount.toFixed(2)} — ${d.explanation}`)
    .join("\n");

  const bodyText = [
    `Supplier: ${run.supplierName}`,
    `Invoice #: ${run.invoiceNumber} (PO #${run.poNumber})`,
    `Total Billed: $${run.totalInvoicedAmount.toFixed(2)} | Flagged Overcharge: $${run.totalOverchargeAmount.toFixed(2)}`,
    "",
    "Top Findings:",
    topFindings,
    "",
    `Review & send Dispute Proof Packet in DockCheck: ${getPublicAppUrl()}/audit`,
  ].join("\n");

  return deliverToWorkspaceChannels({
    workspace,
    auditRunId: run.id,
    alertType,
    title,
    bodyText,
  });
}

export async function sendTestAlertToWorkspace(workspace: WorkspaceRecord) {
  if (!workspace.alertEmail && !workspace.alertWebhookUrl) {
    return [
      {
        channel: "webhook" as const,
        status: "skipped",
        note: "Add an Alert Email or Slack/Discord/Telegram Webhook URL first.",
      },
    ];
  }

  return deliverToWorkspaceChannels({
    workspace,
    alertType: "test",
    title: "DockCheck Alert Connection Verified",
    bodyText: `Your DockCheck workspace (${workspace.companyName || workspace.email || workspace.id}) is wired for instant overcharge alerts (>$${workspace.alertThresholdDollars}), overdue dispute nudges (>${workspace.disputeChaseDays} days), and weekly recovery digests.`,
  });
}

export async function runOverdueDisputeSweep(): Promise<{ checked: number; nudged: number }> {
  const workspaces = await listAllWorkspaces();
  let checked = 0;
  let nudged = 0;

  for (const ws of workspaces) {
    if (!isWorkspacePaid(ws)) continue;
    if (!ws.alertEmail && !ws.alertWebhookUrl) continue;

    const runs = await listAuditRuns(ws.id);
    const cutoffMs = Date.now() - ws.disputeChaseDays * 24 * 60 * 60 * 1000;
    const repeatCooldownMs = Date.now() - 3 * 24 * 60 * 60 * 1000;

    for (const run of runs) {
      if (run.isSample || run.status !== "disputed" || !run.disputedAt) continue;
      checked += 1;

      const disputedMs = new Date(run.disputedAt).getTime();
      const lastNudgeMs = run.lastNudgeAt ? new Date(run.lastNudgeAt).getTime() : 0;

      if (disputedMs <= cutoffMs && lastNudgeMs <= repeatCooldownMs) {
        const daysOpen = Math.max(
          1,
          Math.floor((Date.now() - disputedMs) / (24 * 60 * 60 * 1000))
        );

        await deliverToWorkspaceChannels({
          workspace: ws,
          auditRunId: run.id,
          alertType: "overdue_dispute",
          title: `Overdue Supplier Credit (${daysOpen}d): ${run.supplierName} #${run.invoiceNumber} ($${run.totalOverchargeAmount.toFixed(2)})`,
          bodyText: [
            `Dispute for ${run.supplierName} (Invoice #${run.invoiceNumber}, PO #${run.poNumber}) has been open for ${daysOpen} days without a recorded credit memo.`,
            `Claim Amount: $${run.totalOverchargeAmount.toFixed(2)}`,
            "",
            `Open DockCheck to copy your 1-click follow-up bump email: ${getPublicAppUrl()}/audit`,
          ].join("\n"),
        });

        await updateAuditRunStatus({
          workspaceId: ws.id,
          auditRunId: run.id,
          status: "disputed",
          lastNudgeAt: nowIso(),
        });
        nudged += 1;
      }
    }
  }

  return { checked, nudged };
}

export async function runWeeklyRecoveryDigests(): Promise<{ sent: number }> {
  const workspaces = await listAllWorkspaces();
  let sent = 0;

  for (const ws of workspaces) {
    if (!isWorkspacePaid(ws) || !ws.weeklyDigestEnabled) continue;
    if (!ws.alertEmail && !ws.alertWebhookUrl) continue;

    const runs = (await listAuditRuns(ws.id)).filter((r) => !r.isSample);
    if (runs.length === 0) continue;

    const flagged = runs.reduce((s, r) => s + r.totalOverchargeAmount, 0);
    const recovered = runs.reduce((s, r) => s + r.totalRecoveredAmount, 0);
    const openDisputes = runs.filter((r) => r.status === "disputed").length;

    await deliverToWorkspaceChannels({
      workspace: ws,
      alertType: "weekly_digest",
      title: `Weekly Supplier Recovery Digest — $${recovered.toFixed(2)} Recovered`,
      bodyText: [
        `Invoices Audited: ${runs.length}`,
        `Total Overcharges Caught: $${flagged.toFixed(2)}`,
        `Credits Recovered: $${recovered.toFixed(2)}`,
        `Open Supplier Disputes: ${openDisputes}`,
        "",
        `Open DockCheck: ${getPublicAppUrl()}/audit`,
      ].join("\n"),
    });
    sent += 1;
  }

  return { sent };
}
