import {
  sendEmailMessage,
  sendWebhookMessage,
} from "../alerts/dispatcher";
import {
  getWorkspaceById,
  isWorkspacePaid,
  listAuditRuns,
  listLeadCaptures,
  markLeadDripSent,
} from "../db/repositories";
import type { LeadCaptureRecord } from "../types";
import { getPublicAppUrl } from "../app-url";
import { formatFulfillmentLabel, formatUsd } from "./kit-content";

function getAppUrl(): string {
  return getPublicAppUrl();
}

export function getFounderReplyTo(): string {
  return (
    process.env.FOUNDER_REPLY_TO_EMAIL ||
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL ||
    "mitchjones0093@gmail.com"
  ).trim();
}

export function buildKitUrls(lead: Pick<LeadCaptureRecord, "kitToken" | "unsubscribeToken">) {
  const base = getAppUrl();
  return {
    reportUrl: `${base}/benchmark/report/${encodeURIComponent(lead.kitToken)}`,
    xlsxUrl: `${base}/api/lead-magnet/xlsx?token=${encodeURIComponent(lead.kitToken)}`,
    scriptsUrl: `${base}/api/lead-magnet/scripts?token=${encodeURIComponent(lead.kitToken)}`,
    unsubscribeUrl: `${base}/api/lead-magnet/unsubscribe?token=${encodeURIComponent(lead.unsubscribeToken)}`,
    auditUrl: `${base}/audit`,
    upgradeUrl: `${base}/audit?upgrade=1&plan=founder_annual`,
  };
}

export async function sendLeadKitDeliveryEmail(
  lead: LeadCaptureRecord
): Promise<{ delivered: boolean; provider: string; error?: string }> {
  const brand = lead.companyName?.trim() || "your team";
  const urls = buildKitUrls(lead);
  const b = lead.breakdown;

  const subject = `Your Supplier Leakage & Dispute Kit (${formatUsd(b.totalAnnualLeakage)}/yr modeled leak)`;
  const text = [
    `Hi there,`,
    ``,
    `Here is the personalized Supplier Leakage & Dispute Kit for ${brand}:`,
    ``,
    `• Estimated Hidden Annual Leakage: ${formatUsd(b.totalAnnualLeakage)}/yr (${b.estimatedLeakRatePct}% of PO spend)`,
    `• Monthly Margin Leak: ${formatUsd(b.monthlyLeakage)}/mo`,
    `• Manual Excel Audit Drag: ${b.hoursWastedMonthly} hrs/mo (${formatUsd(b.laborCostAnnual)}/yr)`,
    `• Stack Modeled: ${formatFulfillmentLabel(lead.fulfillmentModel)}`,
    ``,
    `YOUR 3 KIT DELIVERABLES (PERMANENT LINKS):`,
    `1. Personalized CFO Leakage Report (shareable / Print-to-PDF):`,
    `   ${urls.reportUrl}`,
    ``,
    `2. 4-Tab 3-Way Match Excel Workbook (.xlsx with live formulas):`,
    `   ${urls.xlsxUrl}`,
    ``,
    `3. 5 Supplier Dispute Email Scripts + 12-Point Checklist (.txt):`,
    `   ${urls.scriptsUrl}`,
    ``,
    `Want to skip spreadsheets and check 1 real invoice right now?`,
    `Upload a PO + Supplier Invoice free in DockCheck (60 seconds): ${urls.auditUrl}`,
    ``,
    `— Mitch @ DockCheck`,
    ``,
    `Unsubscribe from follow-up tips: ${urls.unsubscribeUrl}`,
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #111827; line-height: 1.55;">
      <h2 style="margin: 0 0 12px; color: #0f172a;">Your Supplier Leakage &amp; Dispute Kit is ready</h2>
      <p style="margin: 0 0 16px; color: #334155;">
        Based on your operations profile for <strong>${brand}</strong> (${formatUsd(lead.monthlyPoSpend)}/mo PO spend · ${formatFulfillmentLabel(lead.fulfillmentModel)}), you are losing an estimated:
      </p>
      <div style="background: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; padding: 16px; margin-bottom: 20px;">
        <div style="font-size: 26px; font-weight: 800; color: #be123c;">${formatUsd(b.totalAnnualLeakage)} / year</div>
        <div style="font-size: 13px; color: #881337; margin-top: 4px;">
          ${formatUsd(b.monthlyLeakage)}/mo hidden billing leakage (${b.estimatedLeakRatePct}% of PO spend) + ${b.hoursWastedMonthly} hrs/mo in manual Excel checking
        </div>
      </div>
      <p style="font-weight: 700; margin: 0 0 8px;">Your 3 Kit Deliverables:</p>
      <ol style="padding-left: 18px; margin: 0 0 20px; color: #1e293b;">
        <li style="margin-bottom: 8px;"><a href="${urls.reportUrl}" style="color: #4f46e5; font-weight: 600;">Open Printable CFO Leakage Report</a> (shareable link for your founder/finance team)</li>
        <li style="margin-bottom: 8px;"><a href="${urls.xlsxUrl}" style="color: #4f46e5; font-weight: 600;">Download 4-Tab Excel 3-Way Match Workbook (.xlsx)</a> (live formulas + checklist + dispute log)</li>
        <li style="margin-bottom: 8px;"><a href="${urls.scriptsUrl}" style="color: #4f46e5; font-weight: 600;">Download 5 Supplier Dispute Email Scripts (.txt)</a></li>
      </ol>
      <div style="background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 10px; padding: 14px; margin-bottom: 20px;">
        <p style="margin: 0 0 8px; font-size: 14px; color: #1e1b4b;"><strong>Want to see your exact overcharge dollars without Excel?</strong></p>
        <a href="${urls.auditUrl}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 13px; padding: 10px 16px; border-radius: 8px;">Test 1 Real Supplier Invoice Free &rarr;</a>
      </div>
      <p style="font-size: 12px; color: #64748b; margin-top: 24px;">
        Sent by DockCheck · <a href="${urls.unsubscribeUrl}" style="color: #64748b;">1-click unsubscribe</a>
      </p>
    </div>
  `;

  const res = await sendEmailMessage({
    to: lead.email,
    replyTo: getFounderReplyTo(),
    subject,
    text,
    html,
  });

  await markLeadDripSent({ leadId: lead.id, dripStage: lead.dripStage });
  return res;
}

export async function notifyFounderOfNewLead(
  lead: LeadCaptureRecord,
  isExisting: boolean
): Promise<void> {
  const webhookUrl = process.env.FOUNDER_ALERT_WEBHOOK_URL?.trim();
  const founderEmail = process.env.FOUNDER_ALERT_EMAIL?.trim();
  if (!webhookUrl && !founderEmail) return;

  const title = isExisting
    ? `Repeat Kit Update: ${lead.email} (${formatUsd(lead.totalAnnualLeakage)}/yr)`
    : `New DockCheck Lead Captured: ${lead.email} (${formatUsd(lead.totalAnnualLeakage)}/yr)`;

  const utmSummary = [lead.utmSource, lead.utmMedium, lead.utmCampaign]
    .filter(Boolean)
    .join(" / ");

  const details = [
    `Email: ${lead.email}`,
    `Brand: ${lead.companyName || "(not provided)"}`,
    `Modeled Annual Leak: ${formatUsd(lead.totalAnnualLeakage)}/yr (${lead.estimatedLeakRatePct}%)`,
    `PO Spend: ${formatUsd(lead.monthlyPoSpend)}/mo · ${lead.monthlyInvoices} invoices/mo · ${lead.fulfillmentModel.toUpperCase()}`,
    `Source / UTM: ${utmSummary || lead.referrer || "direct"}`,
    `CFO Report: ${buildKitUrls(lead).reportUrl}`,
  ].join("\n");

  if (webhookUrl) {
    await sendWebhookMessage(webhookUrl, title, details).catch(() => {});
  }
  if (founderEmail) {
    await sendEmailMessage({
      to: founderEmail,
      subject: `[DockCheck Lead] ${title}`,
      text: details,
    }).catch(() => {});
  }
}

/**
 * Built-in 4-touch follow-up drip run by node-cron (every 15 min) or manually from /founder:
 *  - Stage 0 -> 1 (>= 2h after signup):   Personal 2-hour concierge audit check-in from Mitch
 *  - Stage 1 -> 2 (>= 48h after signup):  Day-2 "Audit 1 real invoice free" nudge
 *  - Stage 2 -> 3 (>= 120h after signup): Day-5 "Founding Pass $299/yr" ROI email
 * Automatically skips leads who unsubscribed, upgraded to paid, or already ran a real invoice audit.
 */
export async function runLeadDripSweep(nowMs = Date.now()): Promise<{
  checked: number;
  sentConcierge2h: number;
  sentDay2: number;
  sentDay5: number;
  skippedConverted: number;
}> {
  const leads = await listLeadCaptures();
  let checked = 0;
  let sentConcierge2h = 0;
  let sentDay2 = 0;
  let sentDay5 = 0;
  let skippedConverted = 0;

  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
  const TWO_DAYS_MS = 48 * 60 * 60 * 1000;
  const FIVE_DAYS_MS = 120 * 60 * 60 * 1000;
  const replyTo = getFounderReplyTo();

  for (const lead of leads) {
    if (lead.unsubscribedAt) continue;
    if (lead.dripStage >= 3) continue;
    checked += 1;

    // Auto-stop if the lead's workspace already upgraded or audited a real invoice
    const ws = await getWorkspaceById(lead.workspaceId);
    if (ws) {
      if (isWorkspacePaid(ws)) {
        skippedConverted += 1;
        continue;
      }
      const runs = await listAuditRuns(ws.id);
      if (runs.some((r) => !r.isSample)) {
        skippedConverted += 1;
        continue;
      }
    }

    const createdMs = new Date(lead.createdAt).getTime();
    if (!Number.isFinite(createdMs)) continue;
    const ageMs = nowMs - createdMs;
    const urls = buildKitUrls(lead);
    const brand = lead.companyName?.trim() || "your team";
    const stackName =
      lead.fulfillmentModel === "amazon_fba"
        ? "Amazon FBA"
        : lead.fulfillmentModel === "3pl"
          ? "3PL"
          : "in-house warehouse";
    const paybackDaysLabel =
      lead.breakdown.paybackDaysOnAnnualPlan === 1
        ? "1 day"
        : `${lead.breakdown.paybackDaysOnAnnualPlan} days`;

    if (lead.dripStage === 0 && ageMs >= TWO_HOURS_MS) {
      await sendEmailMessage({
        to: lead.email,
        replyTo,
        subject: lead.companyName?.trim()
          ? `quick question on ${lead.companyName.trim()}'s supplier benchmark`
          : `quick question on your supplier leakage benchmark`,
        text: [
          `Hey — Mitch here (founder of DockCheck).`,
          ``,
          `Saw you unlocked the 3-Way Match & Dispute Kit for ${brand} (${formatUsd(lead.totalAnnualLeakage)}/yr modeled leakage on ${stackName}).`,
          ``,
          `If you don't feel like wrestling with Excel formulas, just hit reply and attach 1 recent supplier PDF invoice + PO — I'll personally run a 5-minute concierge audit on it for you free and send back every hidden price hike, short-ship, or surcharge we find.`,
          ``,
          `Or you can drop it into DockCheck yourself anytime in 60 seconds: ${urls.auditUrl}`,
          ``,
          `— Mitch`,
          ``,
          `1-click unsubscribe: ${urls.unsubscribeUrl}`,
        ].join("\n"),
      });
      await markLeadDripSent({ leadId: lead.id, dripStage: 1 });
      sentConcierge2h += 1;
    } else if (lead.dripStage === 1 && ageMs >= TWO_DAYS_MS) {
      await sendEmailMessage({
        to: lead.email,
        replyTo,
        subject: `Quick check: did you test 1 real supplier invoice yet?`,
        text: [
          `Hi there,`,
          ``,
          `Two days ago you grabbed the DockCheck Supplier Leakage & Dispute Kit for ${brand} (modeled at ${formatUsd(lead.totalAnnualLeakage)}/yr in hidden billing leakage).`,
          ``,
          `If the Excel 3-way match template felt tedious to copy/paste from PDF invoices, you can test 1 real PO + supplier invoice in DockCheck completely free in under 60 seconds:`,
          `${urls.auditUrl}`,
          ``,
          `It catches silent unit-price hikes, ${stackName} short-ships, ghost SKUs, surprise surcharges, and duplicate invoices automatically — and drafts the dispute proof packet for you.`,
          ``,
          `Your CFO Leakage Report link is still live here: ${urls.reportUrl}`,
          ``,
          `— Mitch @ DockCheck`,
          ``,
          `1-click unsubscribe: ${urls.unsubscribeUrl}`,
        ].join("\n"),
      });
      await markLeadDripSent({ leadId: lead.id, dripStage: 2 });
      sentDay2 += 1;
    } else if (lead.dripStage === 2 && ageMs >= FIVE_DAYS_MS) {
      await sendEmailMessage({
        to: lead.email,
        replyTo,
        subject: `Stopping ${formatUsd(lead.breakdown.monthlyLeakage)}/mo in supplier billing leaks (payback: ${paybackDaysLabel})`,
        text: [
          `Hi there,`,
          ``,
          `Last quick note on your ${brand} supplier leakage benchmark (${formatUsd(lead.totalAnnualLeakage)}/yr modeled leak + ${lead.breakdown.hoursWastedMonthly} hrs/mo spent checking spreadsheets).`,
          ``,
          `Most lean Shopify & Amazon teams catch a single $400–$1,600 price hike or short-ship on their very first audited invoice — which pays for the entire DockCheck Founding Annual Pass ($299/yr) in ${paybackDaysLabel}.`,
          ``,
          `• Test 1 real invoice free first: ${urls.auditUrl}`,
          `• Lock in Founding Annual Pass ($299/yr — 49% off forever): ${urls.upgradeUrl}`,
          ``,
          `Reply directly to this email if you want me to run your first messy PDF invoice with you on a 5-minute concierge pass.`,
          ``,
          `— Mitch @ DockCheck`,
          ``,
          `1-click unsubscribe: ${urls.unsubscribeUrl}`,
        ].join("\n"),
      });
      await markLeadDripSent({ leadId: lead.id, dripStage: 3 });
      sentDay5 += 1;
    }
  }

  return { checked, sentConcierge2h, sentDay2, sentDay5, skippedConverted };
}

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildLeadsCsv(leads: LeadCaptureRecord[]): string {
  const header = [
    "id",
    "email",
    "company_name",
    "monthly_po_spend",
    "monthly_invoices",
    "fulfillment_model",
    "overseas_supplier_pct",
    "manual_audit_rate_pct",
    "total_annual_leakage",
    "estimated_leak_rate_pct",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "referrer",
    "drip_stage",
    "download_count",
    "unsubscribed_at",
    "created_at",
    "updated_at",
  ];

  const rows = leads.map((l) =>
    [
      l.id,
      l.email,
      l.companyName ?? "",
      l.monthlyPoSpend,
      l.monthlyInvoices,
      l.fulfillmentModel,
      l.overseasSupplierPct,
      l.manualAuditRatePct,
      l.totalAnnualLeakage,
      l.estimatedLeakRatePct,
      l.utmSource ?? "",
      l.utmMedium ?? "",
      l.utmCampaign ?? "",
      l.referrer ?? "",
      l.dripStage,
      l.downloadCount,
      l.unsubscribedAt ?? "",
      l.createdAt,
      l.updatedAt,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return [header.join(","), ...rows].join("\n");
}
