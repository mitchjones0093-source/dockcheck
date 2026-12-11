import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as XLSX from "xlsx";

// Use an isolated temp SQLite database for lead magnet repository tests
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "dockcheck-lead-test-"));
process.env.DATABASE_PATH = path.join(tempDir, "test.db");

import { calculateSupplierLeakage } from "../../benchmark/calculator";
import {
  createWorkspace,
  getLeadByKitToken,
  incrementLeadDownloadCount,
  markLeadDripSent,
  markLeadUnsubscribed,
  upsertLeadCapture,
} from "../../db/repositories";
import {
  buildDisputeScripts,
  buildDisputeScriptsText,
  buildPrePaymentChecklist,
} from "../kit-content";
import { buildLeakageAuditWorkbook } from "../workbook";
import { buildLeadsCsv, runLeadDripSweep } from "../drip";
import {
  checkLeadCaptureRateLimit,
  resetLeadCaptureRateLimitForTests,
} from "../rate-limit";

async function runLeadMagnetTests() {
  const ws = await createWorkspace({ email: null, companyName: null });

  const params1 = {
    monthlyPoSpend: 150000,
    monthlyInvoices: 32,
    fulfillmentModel: "3pl" as const,
    overseasSupplierPct: 70,
    manualAuditRatePct: 20,
    opsHourlyRate: 50,
  };
  const breakdown1 = calculateSupplierLeakage(params1);

  // 1. First-time lead capture creates unique tokens and stores benchmark
  const first = await upsertLeadCapture({
    workspaceId: ws.id,
    benchmarkSubmissionId: "bmk_1",
    email: "Founder@AcmeBrand.com",
    companyName: "Acme Brand Co.",
    params: params1,
    breakdown: breakdown1,
    utmSource: "reddit",
    utmMedium: "organic",
    utmCampaign: "r_shopify_launch",
  });
  assert.equal(first.isExisting, false);
  assert.equal(first.lead.email, "founder@acmebrand.com");
  assert.equal(first.lead.companyName, "Acme Brand Co.");
  assert.equal(first.lead.dripStage, 0);
  assert.ok(first.lead.kitToken.length === 32);
  assert.ok(first.lead.unsubscribeToken.length === 32);

  // Advance drip stage to 1 to verify repeat submission does NOT restart drip
  await markLeadDripSent({ leadId: first.lead.id, dripStage: 1 });

  // 2. Repeat email submission updates benchmark numbers but preserves kitToken & dripStage
  const params2 = {
    ...params1,
    monthlyPoSpend: 250000,
    fulfillmentModel: "amazon_fba" as const,
  };
  const breakdown2 = calculateSupplierLeakage(params2);
  const second = await upsertLeadCapture({
    workspaceId: ws.id,
    benchmarkSubmissionId: "bmk_2",
    email: "  founder@acmebrand.com ",
    companyName: "",
    params: params2,
    breakdown: breakdown2,
    utmSource: "linkedin",
  });
  assert.equal(second.isExisting, true);
  assert.equal(second.lead.kitToken, first.lead.kitToken);
  assert.equal(second.lead.unsubscribeToken, first.lead.unsubscribeToken);
  assert.equal(second.lead.dripStage, 1);
  assert.equal(second.lead.monthlyPoSpend, 250000);
  assert.equal(second.lead.fulfillmentModel, "amazon_fba");
  assert.equal(second.lead.companyName, "Acme Brand Co."); // preserved when empty
  assert.equal(second.lead.utmSource, "reddit"); // first-touch attribution preserved

  // 3. Lookup by kitToken & download count increment
  await incrementLeadDownloadCount(second.lead.id);
  const fetched = await getLeadByKitToken(second.lead.kitToken);
  assert.ok(fetched);
  assert.equal(fetched.downloadCount, 1);

  // 4. Formula-driven 4-tab Excel workbook generation
  const xlsxBuf = buildLeakageAuditWorkbook(fetched);
  assert.ok(Buffer.isBuffer(xlsxBuf) && xlsxBuf.length > 2000);
  const parsedWb = XLSX.read(xlsxBuf, { type: "buffer" });
  assert.deepEqual(parsedWb.SheetNames, [
    "Leakage Benchmark",
    "3-Way Match Template",
    "Pre-Payment Checklist",
    "Dispute Tracker",
  ]);
  const matchSheet = parsedWb.Sheets["3-Way Match Template"];
  // Verify live formulas exist on row 3 (H3 = Billed Total, I3 = True Payable, J3 = Overcharge, K3 = Status)
  assert.ok(matchSheet["H3"]?.f?.includes("ROUND(E3*G3,2)"));
  assert.ok(matchSheet["I3"]?.f?.includes("MIN("));
  assert.ok(matchSheet["J3"]?.f?.includes("MAX(0,H3-I3)"));
  assert.ok(matchSheet["K3"]?.f?.includes("DISPUTE"));
  // Totals row at row 27
  assert.ok(matchSheet["J27"]?.f?.includes("SUM(J3:J26)"));

  // 5. Dispute scripts & FBA-tailored checklist
  const scripts = buildDisputeScripts(fetched);
  assert.equal(scripts.length, 5);
  assert.ok(scripts[0].subject.includes("Acme Brand Co."));
  assert.ok(scripts[1].body.includes("Amazon FBA receiving log"));

  const checklist = buildPrePaymentChecklist("amazon_fba");
  assert.equal(checklist.length, 12);
  assert.ok(checklist.some((c) => c.stage === "FBA Receiving"));

  const txt = buildDisputeScriptsText(fetched);
  assert.ok(txt.includes("ACME BRAND CO."));
  assert.ok(txt.includes("PART 1: 5 COPY-READY SUPPLIER DISPUTE EMAIL SCRIPTS"));
  assert.ok(txt.includes("PART 2: 12-POINT PRE-PAYMENT AP AUDIT CHECKLIST"));

  // 6. Drip sweep advances Stage 1 -> Stage 2 at Day 2, and Stage 2 -> Stage 3 at Day 5
  const threeDaysLater = Date.now() + 3 * 24 * 60 * 60 * 1000;
  const day2Sweep = await runLeadDripSweep(threeDaysLater);
  assert.equal(day2Sweep.sentDay2, 1);
  assert.equal((await getLeadByKitToken(second.lead.kitToken))?.dripStage, 2);

  const sixDaysLater = Date.now() + 6 * 24 * 60 * 60 * 1000;
  const day5Sweep = await runLeadDripSweep(sixDaysLater);
  assert.equal(day5Sweep.sentDay5, 1);
  assert.equal((await getLeadByKitToken(second.lead.kitToken))?.dripStage, 3);

  // Also test fresh lead Stage 0 -> Stage 1 (2-hour personal concierge check-in)
  const freshLead = await upsertLeadCapture({
    workspaceId: ws.id,
    benchmarkSubmissionId: "bmk_3",
    email: "ops@freshbrand.com",
    companyName: "Fresh Brand",
    params: params1,
    breakdown: breakdown1,
  });
  const threeHoursLater = Date.now() + 3 * 60 * 60 * 1000;
  const conciergeSweep = await runLeadDripSweep(threeHoursLater);
  assert.equal(conciergeSweep.sentConcierge2h, 1);
  assert.equal((await getLeadByKitToken(freshLead.lead.kitToken))?.dripStage, 1);

  // 7. Unsubscribe token
  const unsub = await markLeadUnsubscribed(second.lead.unsubscribeToken);
  assert.ok(unsub?.unsubscribedAt);

  // 8. Leads CSV export
  const csv = buildLeadsCsv([unsub!]);
  assert.ok(csv.includes("email,company_name,monthly_po_spend"));
  assert.ok(csv.includes("founder@acmebrand.com"));
  assert.ok(csv.includes("r_shopify_launch"));

  // 9. Rate limiter
  resetLeadCaptureRateLimitForTests();
  for (let i = 0; i < 3; i++) {
    const ok = checkLeadCaptureRateLimit("1.2.3.4", 1000 + i, 3, 60000);
    assert.equal(ok.allowed, true);
  }
  const blocked = checkLeadCaptureRateLimit("1.2.3.4", 2000, 3, 60000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  console.log("ALL 9 DOCKCHECK LEAD MAGNET, EXCEL KIT & DRIP TEST SUITES PASSED.");
}

runLeadMagnetTests()
  .catch((err) => {
    console.error("LEAD MAGNET TESTS FAILED:", err);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup lock on Windows
    }
  });
