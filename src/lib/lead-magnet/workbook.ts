import * as XLSX from "xlsx";
import type { LeadCaptureRecord } from "../types";
import { getPublicAppUrl } from "../app-url";
import {
  buildPrePaymentChecklist,
  formatFulfillmentLabel,
} from "./kit-content";

/**
 * Generates a personalized, formula-driven 4-tab Excel (.xlsx) Supplier Audit Kit:
 *  1. Leakage Benchmark   — Executive summary pre-filled with the lead's exact numbers
 *  2. 3-Way Match Template — Ready-to-use SKU reconciliation sheet with live Excel formulas
 *  3. Pre-Payment Checklist — 12-point SOP tailored to 3PL / Amazon FBA / In-House
 *  4. Dispute Tracker      — Credit memo recovery log with live +5-day chase formulas
 */
export function buildLeakageAuditWorkbook(lead: LeadCaptureRecord): Buffer {
  const wb = XLSX.utils.book_new();
  const brand = lead.companyName?.trim() || "Your E-Commerce Brand";
  const b = lead.breakdown;
  const appUrl = getPublicAppUrl();

  // ---------------------------------------------------------------------------
  // TAB 1: Leakage Benchmark
  // ---------------------------------------------------------------------------
  const summaryRows: Array<Array<string | number>> = [
    ["DOCKCHECK — PERSONALIZED SUPPLIER MARGIN LEAKAGE BENCHMARK"],
    ["Prepared For", brand],
    ["Contact Email", lead.email],
    ["Generated Date", lead.updatedAt.slice(0, 10)],
    ["Fulfillment Stack", formatFulfillmentLabel(lead.fulfillmentModel)],
    [],
    ["OPERATIONS PROFILE", "VALUE", "NOTES"],
    ["Monthly PO / Inventory Spend ($)", lead.monthlyPoSpend, "Annualized: $" + Math.round(lead.monthlyPoSpend * 12).toLocaleString("en-US")],
    ["Supplier Invoices / Month", lead.monthlyInvoices, "Invoices processed per month"],
    ["Overseas / Import Supplier Share (%)", lead.overseasSupplierPct, "Higher overseas share increases freight/price variance"],
    ["Invoices Line-Audited Manually Today (%)", lead.manualAuditRatePct, "Coverage before automating 3-way matching"],
    ["Ops / Finance Blended Hourly Cost ($/hr)", lead.opsHourlyRate, "Used to calculate manual Excel drag"],
    [],
    ["EXPOSED LEAKAGE BREAKDOWN", "ANNUAL ($)", "MONTHLY ($)", "SHARE OF LEAK (%)"],
    [
      "Silent Unit-Price Creep",
      b.priceCreepAnnual,
      Math.round((b.priceCreepAnnual / 12) * 100) / 100,
      b.totalAnnualLeakage > 0 ? Math.round((b.priceCreepAnnual / b.totalAnnualLeakage) * 1000) / 10 : 0,
    ],
    [
      "3PL / FBA Short-Ships",
      b.shortShipAnnual,
      Math.round((b.shortShipAnnual / 12) * 100) / 100,
      b.totalAnnualLeakage > 0 ? Math.round((b.shortShipAnnual / b.totalAnnualLeakage) * 1000) / 10 : 0,
    ],
    [
      "Unapproved Freight & Tariff Surcharges",
      b.surchargeAnnual,
      Math.round((b.surchargeAnnual / 12) * 100) / 100,
      b.totalAnnualLeakage > 0 ? Math.round((b.surchargeAnnual / b.totalAnnualLeakage) * 1000) / 10 : 0,
    ],
    [
      "Duplicate Invoice Double-Billing Risk",
      b.duplicateRiskAnnual,
      Math.round((b.duplicateRiskAnnual / 12) * 100) / 100,
      b.totalAnnualLeakage > 0 ? Math.round((b.duplicateRiskAnnual / b.totalAnnualLeakage) * 1000) / 10 : 0,
    ],
    [
      "Ghost / Unordered SKUs",
      b.ghostSkuAnnual,
      Math.round((b.ghostSkuAnnual / 12) * 100) / 100,
      b.totalAnnualLeakage > 0 ? Math.round((b.ghostSkuAnnual / b.totalAnnualLeakage) * 1000) / 10 : 0,
    ],
    [
      "TOTAL ESTIMATED HIDDEN LEAKAGE",
      { t: "n", v: b.totalAnnualLeakage, f: "SUM(B15:B19)" } as unknown as number,
      { t: "n", v: b.monthlyLeakage, f: "SUM(C15:C19)" } as unknown as number,
      100,
    ],
    [],
    ["MANUAL AUDIT LABOR & AUTOMATION ROI", "VALUE"],
    ["Estimated Leak Rate (% of PO Spend)", `${b.estimatedLeakRatePct}%`],
    ["Peer Risk Percentile", `Higher risk than ${b.peerPercentile}% of benchmarked brands`],
    ["Manual Excel Audit Drag (Hours / Month)", b.hoursWastedMonthly],
    ["Annual Manual Audit Labor Cost ($)", b.laborCostAnnual],
    ["DockCheck Payback Period ($299/yr Founding Pass)", `${b.paybackDaysOnAnnualPlan} day(s)`],
    ["Run 1 Real Invoice Audit Free", `${appUrl}/audit`],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [
    { wch: 44 },
    { wch: 24 },
    { wch: 24 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Leakage Benchmark");

  // ---------------------------------------------------------------------------
  // TAB 2: 3-Way Match Template (Live Formulas!)
  // ---------------------------------------------------------------------------
  const matchHeader = [
    "SKU",
    "Description",
    "PO Qty",
    "Received Qty (3PL/FBA)",
    "Invoiced Qty",
    "PO Unit Cost ($)",
    "Invoiced Unit Cost ($)",
    "Billed Total ($)",
    "True Payable ($)",
    "Overcharge ($)",
    "Status",
    "Leak Type / Notes",
  ];

  const matchRows: unknown[][] = [
    [
      "DOCKCHECK 3-WAY MATCH AUDIT TEMPLATE — Replace the 4 sample rows below with your PO, Receiving, and Supplier Invoice data (blue columns = inputs, formula columns auto-calculate).",
    ],
    matchHeader,
  ];

  const exampleLines: Array<[string, string, number, number, number, number, number, string]> = [
    ["SKU-101", "Insulated Tumbler 32oz — Matte Black (Example: Clean)", 500, 500, 500, 8.5, 8.5, "Matched clean"],
    ["SKU-204", "Ceramic Travel Mug — Sage (Example: Unit-Price Hike)", 400, 400, 400, 18.0, 19.75, "Silent +$1.75/unit hike over signed PO"],
    ["SKU-309", "Silicone Boot Pack (Example: 3PL Short-Ship)", 300, 270, 300, 4.25, 4.25, "30 units missing on 3PL dock receipt"],
    ["SKU-999", "Custom Master Carton Fee (Example: Ghost / Unordered)", 0, 0, 1, 0, 285.0, "Never authorized on signed PO"],
  ];

  const totalDataRows = 24; // 4 examples + 20 blank paste-ready rows
  let exBilledSum = 0;
  let exPayableSum = 0;
  let exOverchargeSum = 0;
  let exFlaggedCount = 0;

  for (let i = 0; i < totalDataRows; i++) {
    const excelRow = i + 3; // Row 1 = title, Row 2 = headers, Row 3 = first data row
    const ex = exampleLines[i];
    if (ex) {
      const billed = Math.round(ex[4] * ex[6] * 100) / 100;
      const payable =
        ex[2] === 0
          ? 0
          : Math.round(Math.min(ex[2], ex[3] > 0 ? ex[3] : ex[4]) * ex[5] * 100) / 100;
      const overcharge = Math.round(Math.max(0, billed - payable) * 100) / 100;
      const status = overcharge > 5 ? "DISPUTE" : "CLEAN";
      exBilledSum += billed;
      exPayableSum += payable;
      exOverchargeSum += overcharge;
      if (status === "DISPUTE") exFlaggedCount += 1;

      matchRows.push([
        ex[0],
        ex[1],
        ex[2],
        ex[3],
        ex[4],
        ex[5],
        ex[6],
        { t: "n", v: billed, f: `ROUND(E${excelRow}*G${excelRow},2)` },
        {
          t: "n",
          v: payable,
          f: `IF(C${excelRow}=0,0,ROUND(MIN(C${excelRow},IF(D${excelRow}>0,D${excelRow},E${excelRow}))*F${excelRow},2))`,
        },
        { t: "n", v: overcharge, f: `ROUND(MAX(0,H${excelRow}-I${excelRow}),2)` },
        {
          t: "s",
          v: status,
          f: `IF(H${excelRow}=0,"",IF(J${excelRow}>5,"DISPUTE","CLEAN"))`,
        },
        ex[7],
      ]);
    } else {
      matchRows.push([
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        {
          t: "n",
          v: 0,
          f: `IF(COUNTA(E${excelRow},G${excelRow})=2,ROUND(E${excelRow}*G${excelRow},2),0)`,
        },
        {
          t: "n",
          v: 0,
          f: `IF(COUNTA(C${excelRow},F${excelRow})=2,ROUND(MIN(C${excelRow},IF(ISNUMBER(D${excelRow}),D${excelRow},E${excelRow}))*F${excelRow},2),0)`,
        },
        { t: "n", v: 0, f: `ROUND(MAX(0,H${excelRow}-I${excelRow}),2)` },
        {
          t: "s",
          v: "",
          f: `IF(H${excelRow}=0,"",IF(J${excelRow}>5,"DISPUTE","CLEAN"))`,
        },
        "",
      ]);
    }
  }

  const lastDataRow = 2 + totalDataRows; // Row 26
  matchRows.push([
    "TOTALS",
    "Auto-Calculated Audit Summary",
    { t: "n", v: 1200, f: `SUM(C3:C${lastDataRow})` },
    { t: "n", v: 1170, f: `SUM(D3:D${lastDataRow})` },
    { t: "n", v: 1201, f: `SUM(E3:E${lastDataRow})` },
    "",
    "",
    { t: "n", v: Math.round(exBilledSum * 100) / 100, f: `SUM(H3:H${lastDataRow})` },
    { t: "n", v: Math.round(exPayableSum * 100) / 100, f: `SUM(I3:I${lastDataRow})` },
    { t: "n", v: Math.round(exOverchargeSum * 100) / 100, f: `SUM(J3:J${lastDataRow})` },
    {
      t: "s",
      v: `${exFlaggedCount} Flagged`,
      f: `COUNTIF(K3:K${lastDataRow},"DISPUTE")&" Flagged"`,
    },
    "Upload PDF/CSV in DockCheck to automate this in 10 seconds",
  ]);

  const wsMatch = XLSX.utils.aoa_to_sheet(matchRows);
  wsMatch["!cols"] = [
    { wch: 14 },
    { wch: 44 },
    { wch: 10 },
    { wch: 20 },
    { wch: 12 },
    { wch: 15 },
    { wch: 18 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 13 },
    { wch: 38 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMatch, "3-Way Match Template");

  // ---------------------------------------------------------------------------
  // TAB 3: Pre-Payment Checklist
  // ---------------------------------------------------------------------------
  const checklist = buildPrePaymentChecklist(lead.fulfillmentModel);
  const checklistRows: Array<Array<string | number>> = [
    [
      `PRE-PAYMENT AP AUDIT CHECKLIST — TAILORED FOR ${formatFulfillmentLabel(lead.fulfillmentModel).toUpperCase()}`,
    ],
    ["#", "Priority", "Stage", "Verification Check", "Default Owner", "Done? (Y/N)", "Notes"],
    ...checklist.map((item) => [
      item.id,
      item.priority,
      item.stage,
      item.check,
      item.owner,
      "N",
      "",
    ]),
  ];

  const wsChecklist = XLSX.utils.aoa_to_sheet(checklistRows);
  wsChecklist["!cols"] = [
    { wch: 5 },
    { wch: 10 },
    { wch: 18 },
    { wch: 76 },
    { wch: 20 },
    { wch: 12 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsChecklist, "Pre-Payment Checklist");

  // ---------------------------------------------------------------------------
  // TAB 4: Dispute Tracker
  // ---------------------------------------------------------------------------
  const todayStr = lead.updatedAt.slice(0, 10);
  const trackerRows: unknown[][] = [
    ["SUPPLIER OVERCHARGE & CREDIT MEMO RECOVERY TRACKER"],
    [
      "Date Flagged",
      "Supplier Name",
      "PO #",
      "Invoice #",
      "Leak Category",
      "Claim Amount ($)",
      "Dispute Sent Date",
      "5-Day Chase Due",
      "Credit Memo #",
      "Recovered ($)",
      "Status",
    ],
    [
      todayStr,
      "Example Factory Co.",
      "PO-2026-412",
      "INV-88291",
      "Unit-Price Hike + Short-Ship",
      1112.5,
      todayStr,
      "Add +5 business days",
      "PENDING",
      0,
      "Disputed",
    ],
  ];

  for (let i = 0; i < 15; i++) {
    const r = i + 4;
    trackerRows.push([
      "",
      "",
      "",
      "",
      "",
      0,
      "",
      { t: "s", v: "", f: `IF(G${r}="","",G${r}+5)` },
      "",
      0,
      "",
    ]);
  }

  trackerRows.push([
    "TOTALS",
    "",
    "",
    "",
    "",
    { t: "n", v: 1112.5, f: "SUM(F3:F18)" },
    "",
    "",
    "",
    { t: "n", v: 0, f: "SUM(J3:J18)" },
    { t: "s", v: "0% Recovered", f: 'IF(F19>0,TEXT(J19/F19,"0%")&" Recovered","0%")' },
  ]);

  const wsTracker = XLSX.utils.aoa_to_sheet(trackerRows);
  wsTracker["!cols"] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 14 },
    { wch: 15 },
    { wch: 28 },
    { wch: 16 },
    { wch: 17 },
    { wch: 18 },
    { wch: 16 },
    { wch: 15 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTracker, "Dispute Tracker");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return buffer;
}
