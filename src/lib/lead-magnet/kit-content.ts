import type { LeadCaptureRecord } from "../types";
import { getPublicAppUrl } from "../app-url";

export interface DisputeScriptItem {
  id: string;
  title: string;
  leakType: string;
  whenToUse: string;
  subject: string;
  body: string;
}

export interface ChecklistItem {
  id: number;
  priority: "P0" | "P1" | "P2";
  stage: string;
  check: string;
  owner: string;
}

export function formatFulfillmentLabel(
  model: "3pl" | "amazon_fba" | "in_house"
): string {
  if (model === "3pl") return "3PL Warehouse (e.g. ShipBob / ShipMonk)";
  if (model === "amazon_fba") return "Amazon FBA / AWD Receiving";
  return "In-House / Own Warehouse";
}

export function formatUsd(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function buildDisputeScripts(
  input: Pick<LeadCaptureRecord, "companyName" | "fulfillmentModel">
): DisputeScriptItem[] {
  const brand = input.companyName?.trim() || "[Your Brand Name]";
  const warehouseLabel =
    input.fulfillmentModel === "amazon_fba"
      ? "Amazon FBA receiving log"
      : input.fulfillmentModel === "3pl"
        ? "3PL dock receiving report"
        : "warehouse receiving tally";

  return [
    {
      id: "price_hike",
      title: "1. Silent Unit-Price Hike Dispute",
      leakType: "Unit-Price Creep",
      whenToUse:
        "Use whenever billed unit cost exceeds your signed PO unit cost without prior written sign-off.",
      subject: `Invoice #[INV-NUMBER] — Unit Price Variance on PO #[PO-NUMBER] (${brand})`,
      body: `Hi [Supplier Billing / Account Manager],

We are processing Invoice #[INV-NUMBER] (PO #[PO-NUMBER]) for payment and flagged a unit-price discrepancy against our signed purchase order:

• SKU: [SKU-CODE] — [Product Description]
• Signed PO Unit Cost: $[PO-UNIT-COST]
• Invoiced Unit Cost: $[INVOICED-UNIT-COST] (+$[DIFF-PER-UNIT]/unit across [QTY] units)
• Variance to Credit: $[OVERCHARGE-AMOUNT]

We did not approve a pricing adjustment prior to shipment on PO #[PO-NUMBER]. Please send a revised invoice or credit memo for $[OVERCHARGE-AMOUNT] so we can release the approved balance of $[CLEAN-PAYABLE-AMOUNT] on schedule.

Attached: signed PO #[PO-NUMBER] and line-item variance sheet.

Best regards,
[Your Name]
${brand} — Operations / AP`,
    },
    {
      id: "short_ship",
      title: "2. 3PL / FBA Short-Ship Credit Claim",
      leakType: "3PL / FBA Short-Ships",
      whenToUse: `Use when your ${warehouseLabel} shows fewer received units than billed on the supplier invoice.`,
      subject: `Short-Ship Claim: $[OVERCHARGE-AMOUNT] on Invoice #[INV-NUMBER] / PO #[PO-NUMBER]`,
      body: `Hi [Supplier Account Manager],

Our ${warehouseLabel} closed receiving for PO #[PO-NUMBER] (Invoice #[INV-NUMBER]), and the final verified dock count is short of the billed quantity:

• SKU: [SKU-CODE] — [Product Description]
• Qty Ordered & Billed: [BILLED-QTY] units
• Qty Verified Received: [RECEIVED-QTY] units
• Missing Units: [SHORT-QTY] units @ $[UNIT-COST]/unit = $[OVERCHARGE-AMOUNT]

I've attached the signed ${warehouseLabel} and carton count confirmation showing [RECEIVED-QTY] units checked in. Please issue a credit memo for $[OVERCHARGE-AMOUNT] (or confirm immediate replacement shipment on your freight account) so we can clear the remaining balance of $[CLEAN-PAYABLE-AMOUNT].

Thank you,
[Your Name]
${brand} — Supply Chain & Finance`,
    },
    {
      id: "surprise_surcharge",
      title: "3. Unapproved Freight / Tariff / Rush Surcharge Removal",
      leakType: "Unapproved Surcharges",
      whenToUse:
        "Use when fuel, air-freight, tariff, pallet, or rush fees appear on the invoice without being on the PO.",
      subject: `Action Needed: Unapproved Surcharge ($[SURCHARGE-AMOUNT]) on Invoice #[INV-NUMBER]`,
      body: `Hi [Supplier Billing Team],

Before releasing payment on Invoice #[INV-NUMBER] (PO #[PO-NUMBER]), we need clarification on an unapproved line-item fee:

• Flagged Charge: [e.g., Expedited Air Freight / Tariff Adjustment / Pallet Fee]
• Amount Billed: $[SURCHARGE-AMOUNT]
• PO Terms: [e.g., FOB / DDP — no additional surcharges authorized]

Per our purchasing policy, any freight, tariff, or handling surcharge above the signed PO requires written approval before shipment. Since this fee was not pre-authorized on PO #[PO-NUMBER], please issue a revised invoice removing $[SURCHARGE-AMOUNT] so we can queue $[CLEAN-PAYABLE-AMOUNT] for our next payment run.

Thanks,
[Your Name]
${brand}`,
    },
    {
      id: "duplicate_invoice",
      title: "4. Duplicate Invoice Double-Billing Hold",
      leakType: "Duplicate Invoice",
      whenToUse:
        "Use when an invoice number or identical PO shipment is submitted twice across billing cycles.",
      subject: `Payment Hold — Potential Duplicate Invoice #[INV-NUMBER] (${brand})`,
      body: `Hi [Supplier AR Team],

Our AP reconciliation system flagged Invoice #[INV-NUMBER] ($[INVOICE-TOTAL]) as a duplicate of an invoice already logged/paid against PO #[PO-NUMBER]:

• Prior Reference: Invoice #[PRIOR-INV-NUMBER] dated [PRIOR-DATE] ($[PRIOR-AMOUNT])
• New Submission: Invoice #[INV-NUMBER] dated [NEW-DATE] ($[INVOICE-TOTAL])

We have placed Invoice #[INV-NUMBER] on hold to prevent double payment. Please confirm in writing that Invoice #[INV-NUMBER] has been voided in your AR ledger, or share distinct bill-of-lading proof if this represents a separate shipment.

Best,
[Your Name]
${brand} — Accounts Payable`,
    },
    {
      id: "overdue_credit_chase",
      title: "5. Day-5 Overdue Credit Memo Follow-Up",
      leakType: "Overdue Recovery Chase",
      whenToUse:
        "Send 5 business days after opening a dispute if the supplier hasn't issued your credit memo yet.",
      subject: `Re: Follow-Up — Open Credit Memo ($[OVERCHARGE-AMOUNT]) on Invoice #[INV-NUMBER]`,
      body: `Hi [Supplier Account Manager],

Following up on our dispute from [ORIGINAL-DATE] regarding Invoice #[INV-NUMBER] (PO #[PO-NUMBER]) for $[OVERCHARGE-AMOUNT].

We are closing our monthly AP batch on [DATE] and still need the credit memo on file before we can release full settlement (or we will remit the short-paid undisputed balance of $[CLEAN-PAYABLE-AMOUNT] with a remittance note referencing this variance).

Can you send the credit memo PDF over by EOD tomorrow so both of our ledgers stay clean?

Appreciate the quick turnaround,
[Your Name]
${brand}`,
    },
  ];
}

export function buildPrePaymentChecklist(
  fulfillmentModel: "3pl" | "amazon_fba" | "in_house"
): ChecklistItem[] {
  const receivingSpecific: ChecklistItem[] =
    fulfillmentModel === "amazon_fba"
      ? [
          {
            id: 4,
            priority: "P0",
            stage: "FBA Receiving",
            check:
              "Export Amazon Seller Central FBA Shipment Contents / Received Units CSV after status hits 'Closed' before paying final balance.",
            owner: "Ops / Supply Chain",
          },
          {
            id: 5,
            priority: "P0",
            stage: "FBA Receiving",
            check:
              "Compare Billed Qty vs. FBA Checked-In Qty per SKU; separate supplier short-ships from Amazon carrier loss claims.",
            owner: "Ops / Finance",
          },
        ]
      : fulfillmentModel === "3pl"
        ? [
            {
              id: 4,
              priority: "P0",
              stage: "3PL Dock Match",
              check:
                "Pull closed WRO / ASN Receiving CSV from your 3PL (ShipBob, ShipMonk, etc.) before approving the final 70% supplier invoice.",
              owner: "Ops / Supply Chain",
            },
            {
              id: 5,
              priority: "P0",
              stage: "3PL Dock Match",
              check:
                "Flag any SKU where Billed Qty > 3PL Good Received Qty (exclude damaged/quarantined cartons from clean payable total).",
              owner: "Ops / Finance",
            },
          ]
        : [
            {
              id: 4,
              priority: "P0",
              stage: "Dock Tally",
              check:
                "Require a signed blind receiving tally (carton + unit count) from warehouse staff before AP sees the supplier invoice.",
              owner: "Warehouse Lead",
            },
            {
              id: 5,
              priority: "P0",
              stage: "Dock Tally",
              check:
                "Reconcile physical count + damaged/rejected units against billed quantity on every line item.",
              owner: "Ops / Finance",
            },
          ];

  return [
    {
      id: 1,
      priority: "P0",
      stage: "Duplicate Guard",
      check:
        "Search prior 12 months of paid/open invoices for matching Invoice #, PO #, or identical total from the same supplier.",
      owner: "AP / Bookkeeper",
    },
    {
      id: 2,
      priority: "P0",
      stage: "PO Cost Lock",
      check:
        "Match every SKU unit price on the invoice to the signed PO unit cost (flag any variance > $5 or > 1%).",
      owner: "Ops / Finance",
    },
    {
      id: 3,
      priority: "P0",
      stage: "Line Arithmetic",
      check:
        "Recalculate Qty × Unit Cost per row and sum all lines — catch PDF decimal shifts and subtotal typos.",
      owner: "AP / Bookkeeper",
    },
    ...receivingSpecific,
    {
      id: 6,
      priority: "P1",
      stage: "Ghost SKU Check",
      check:
        "Verify every SKU on the invoice actually exists on the signed PO (reject unauthorized substitutions or extra packaging SKUs).",
      owner: "Ops / Supply Chain",
    },
    {
      id: 7,
      priority: "P1",
      stage: "Surcharge Audit",
      check:
        "Inspect bottom-of-invoice fees (air freight, tariff pass-through, fuel, palletizing, rush fees) for written pre-approval.",
      owner: "Ops / Founder",
    },
    {
      id: 8,
      priority: "P1",
      stage: "Deposit Credit",
      check:
        "Confirm any 30%–50% upfront production deposit wired earlier is properly deducted from the final balance due.",
      owner: "AP / Finance",
    },
    {
      id: 9,
      priority: "P1",
      stage: "Currency & FX",
      check:
        "Confirm invoice currency matches the PO currency (USD vs. RMB/EUR) and no hidden FX spread was added.",
      owner: "Finance / Founder",
    },
    {
      id: 10,
      priority: "P1",
      stage: "Short-Pay Protocol",
      check:
        "Never wire 100% of a disputed invoice 'to sort out later' — hold the disputed delta or short-pay clean payable amount.",
      owner: "Founder / CFO",
    },
    {
      id: 11,
      priority: "P2",
      stage: "Dispute Proof",
      check:
        "Attach signed PO + receiving tally + exact SKU variance math in one email so the factory can issue a credit memo immediately.",
      owner: "Ops / AP",
    },
    {
      id: 12,
      priority: "P2",
      stage: "5-Day Chase SLA",
      check:
        "Log every open dispute in a tracker with a mandatory 5-business-day follow-up reminder until the credit memo hits QuickBooks/Xero.",
      owner: "AP / Bookkeeper",
    },
  ];
}

export function buildDisputeScriptsText(lead: LeadCaptureRecord): string {
  const brand = lead.companyName?.trim() || "Your Brand";
  const scripts = buildDisputeScripts(lead);
  const checklist = buildPrePaymentChecklist(lead.fulfillmentModel);
  const b = lead.breakdown;

  const lines: string[] = [
    "==============================================================================",
    `DOCKCHECK — SUPPLIER LEAKAGE & DISPUTE KIT (${brand.toUpperCase()})`,
    "==============================================================================",
    `Generated: ${lead.updatedAt.slice(0, 10)}`,
    `Modeled Profile: ${formatUsd(lead.monthlyPoSpend)}/mo PO spend · ${lead.monthlyInvoices} invoices/mo · ${formatFulfillmentLabel(lead.fulfillmentModel)}`,
    `Estimated Hidden Annual Leakage: ${formatUsd(b.totalAnnualLeakage)}/yr (${b.estimatedLeakRatePct}% of PO spend)`,
    `  - Silent Unit-Price Creep:      ${formatUsd(b.priceCreepAnnual)}/yr`,
    `  - 3PL / FBA Short-Ships:        ${formatUsd(b.shortShipAnnual)}/yr`,
    `  - Unapproved Surcharges:        ${formatUsd(b.surchargeAnnual)}/yr`,
    `  - Duplicate Invoice Risk:       ${formatUsd(b.duplicateRiskAnnual)}/yr`,
    `  - Ghost / Unordered SKUs:       ${formatUsd(b.ghostSkuAnnual)}/yr`,
    `Manual Excel Audit Drag:          ${b.hoursWastedMonthly} hrs/mo (${formatUsd(b.laborCostAnnual)}/yr)`,
    "",
    "------------------------------------------------------------------------------",
    "PART 1: 5 COPY-READY SUPPLIER DISPUTE EMAIL SCRIPTS",
    "------------------------------------------------------------------------------",
    "",
  ];

  for (const s of scripts) {
    lines.push(`### ${s.title} (${s.leakType})`);
    lines.push(`When to use: ${s.whenToUse}`);
    lines.push(`Subject: ${s.subject}`);
    lines.push("");
    lines.push(s.body);
    lines.push("");
    lines.push("------------------------------------------------------------------------------");
    lines.push("");
  }

  lines.push("PART 2: 12-POINT PRE-PAYMENT AP AUDIT CHECKLIST");
  lines.push(`Tailored for: ${formatFulfillmentLabel(lead.fulfillmentModel)}`);
  lines.push("------------------------------------------------------------------------------");
  for (const item of checklist) {
    lines.push(`[ ] #${item.id} (${item.priority} · ${item.stage} · ${item.owner}) — ${item.check}`);
  }

  lines.push("");
  lines.push("------------------------------------------------------------------------------");
  lines.push("WANT TO SKIP EXCEL & AUDIT A REAL INVOICE IN 60 SECONDS?");
  lines.push(`Upload 1 real PO + Supplier Invoice free in DockCheck: ${getPublicAppUrl()}/audit`);
  lines.push("==============================================================================");

  return lines.join("\n");
}
