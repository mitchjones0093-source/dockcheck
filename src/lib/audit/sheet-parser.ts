import * as XLSX from "xlsx";
import type {
  InvoiceLineItem,
  InvoiceSurcharge,
  ParsedInvoice,
  PoLineItem,
  ReceivingLineItem,
} from "../types";
import { validateInvoiceMath } from "./math-check";

export interface ColumnMapping {
  sku?: string;
  description?: string;
  qty?: string;
  unitCost?: string;
  lineTotal?: string;
  damagedQty?: string;
  warehouseRef?: string;
  poNumber?: string;
  invoiceNumber?: string;
  supplierName?: string;
  invoiceDate?: string;
}

export interface SheetInspection {
  headers: string[];
  rowCount: number;
  previewRows: Record<string, string>[];
  suggestedMapping: ColumnMapping;
}

const HEADER_SYNONYMS: Record<keyof ColumnMapping, string[]> = {
  sku: [
    "sku",
    "item_sku",
    "product_sku",
    "item_code",
    "item_no",
    "item_number",
    "item",
    "part_number",
    "part_no",
    "product_code",
    "style",
    "style_code",
    "asin",
    "fnsku",
    "barcode",
    "upc",
  ],
  description: [
    "description",
    "desc",
    "item_description",
    "product_name",
    "item_name",
    "product",
    "title",
    "name",
    "details",
  ],
  qty: [
    "qty",
    "quantity",
    "qty_ordered",
    "ordered_qty",
    "order_qty",
    "qty_received",
    "received_qty",
    "rcvd_qty",
    "qty_rcvd",
    "received",
    "good_qty",
    "units_received",
    "qty_billed",
    "billed_qty",
    "invoiced_qty",
    "units",
    "pcs",
    "count",
  ],
  unitCost: [
    "unit_cost",
    "unit_price",
    "po_unit_cost",
    "agreed_cost",
    "cost",
    "price",
    "rate",
    "unit_rate",
    "fob_price",
    "wholesale_price",
  ],
  lineTotal: [
    "line_total",
    "total",
    "amount",
    "extended",
    "ext_price",
    "extended_cost",
    "subtotal",
    "line_amount",
  ],
  damagedQty: [
    "damaged",
    "damaged_qty",
    "qty_damaged",
    "defective",
    "rejected",
    "short_qty",
  ],
  warehouseRef: [
    "warehouse",
    "warehouse_ref",
    "facility",
    "fc",
    "receipt_id",
    "receiving_id",
    "asn",
    "shipment_id",
    "location",
  ],
  poNumber: [
    "po",
    "po_number",
    "po_no",
    "po_num",
    "purchase_order",
    "order_number",
  ],
  invoiceNumber: [
    "invoice",
    "invoice_number",
    "invoice_no",
    "inv_no",
    "inv_number",
    "bill_number",
  ],
  supplierName: [
    "supplier",
    "supplier_name",
    "vendor",
    "vendor_name",
    "factory",
    "manufacturer",
  ],
  invoiceDate: [
    "invoice_date",
    "date",
    "bill_date",
    "issued_date",
  ],
};

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export function normalizeSku(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "-");
}

export function parseMoney(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.round(raw * 100) / 100;
  }
  const str = String(raw ?? "").trim();
  if (!str) return 0;
  const negative = str.startsWith("(") && str.endsWith(")");
  const cleaned = str.replace(/[^0-9.-]/g, "");
  const val = Number.parseFloat(cleaned);
  if (!Number.isFinite(val)) return 0;
  return Math.round((negative ? -Math.abs(val) : val) * 100) / 100;
}

export function parseNumber(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/[^0-9.-]/g, "");
  const val = Number.parseFloat(cleaned);
  return Number.isFinite(val) ? val : 0;
}

export function readSpreadsheetRows(buffer: Buffer): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const wb = XLSX.read(buffer, { type: "buffer", raw: false });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return { headers: [], rows: [] };
  const sheet = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  if (rawRows.length === 0) return { headers: [], rows: [] };

  const headers = Object.keys(rawRows[0]).filter((h) => h.trim().length > 0);
  const rows = rawRows.map((r) => {
    const out: Record<string, string> = {};
    for (const h of headers) {
      out[h] = String(r[h] ?? "").trim();
    }
    return out;
  });

  return { headers, rows };
}

export function detectColumnMapping(
  headers: string[],
  kind: "po" | "receiving" | "invoice"
): ColumnMapping {
  const normalizedMap = new Map<string, string>();
  for (const h of headers) {
    normalizedMap.set(normalizeHeader(h), h);
  }

  const pick = (field: keyof ColumnMapping, preferredFirst?: string[]): string | undefined => {
    const candidates = [
      ...(preferredFirst || []),
      ...HEADER_SYNONYMS[field],
    ];
    for (const cand of candidates) {
      if (normalizedMap.has(cand)) return normalizedMap.get(cand);
    }
    // Partial contains fallback
    for (const cand of candidates) {
      for (const [norm, orig] of normalizedMap.entries()) {
        if (norm.includes(cand) || cand.includes(norm)) {
          if (norm.length >= 3) return orig;
        }
      }
    }
    return undefined;
  };

  const qtyPrefs =
    kind === "receiving"
      ? ["qty_received", "received_qty", "rcvd_qty", "received", "units_received", "good_qty"]
      : kind === "invoice"
        ? ["qty_billed", "billed_qty", "invoiced_qty", "qty", "quantity"]
        : ["qty_ordered", "ordered_qty", "order_qty", "qty", "quantity"];

  return {
    sku: pick("sku"),
    description: pick("description"),
    qty: pick("qty", qtyPrefs),
    unitCost: pick("unitCost"),
    lineTotal: pick("lineTotal"),
    damagedQty: pick("damagedQty"),
    warehouseRef: pick("warehouseRef"),
    poNumber: pick("poNumber"),
    invoiceNumber: pick("invoiceNumber"),
    supplierName: pick("supplierName"),
    invoiceDate: pick("invoiceDate"),
  };
}

export function inspectSheet(
  buffer: Buffer,
  kind: "po" | "receiving" | "invoice"
): SheetInspection {
  const { headers, rows } = readSpreadsheetRows(buffer);
  return {
    headers,
    rowCount: rows.length,
    previewRows: rows.slice(0, 5),
    suggestedMapping: detectColumnMapping(headers, kind),
  };
}

export function parsePoSpreadsheet(
  buffer: Buffer,
  overrideMapping?: ColumnMapping
): {
  poNumber: string;
  supplierName: string;
  lines: PoLineItem[];
  headers: string[];
  mapping: ColumnMapping;
} {
  const { headers, rows } = readSpreadsheetRows(buffer);
  const detected = detectColumnMapping(headers, "po");
  const mapping: ColumnMapping = { ...detected, ...overrideMapping };

  let poNumber = "";
  let supplierName = "";
  const bySku = new Map<string, PoLineItem>();

  for (const row of rows) {
    if (!poNumber && mapping.poNumber && row[mapping.poNumber]) {
      poNumber = row[mapping.poNumber].trim();
    }
    if (!supplierName && mapping.supplierName && row[mapping.supplierName]) {
      supplierName = row[mapping.supplierName].trim();
    }

    const rawSku = mapping.sku ? row[mapping.sku] : "";
    if (!rawSku || /^total$/i.test(rawSku)) continue;

    const sku = normalizeSku(rawSku);
    const description =
      (mapping.description ? row[mapping.description] : "") || sku;
    const qtyOrdered = mapping.qty ? parseNumber(row[mapping.qty]) : 0;
    let unitCost = mapping.unitCost ? parseMoney(row[mapping.unitCost]) : 0;
    let lineTotal = mapping.lineTotal ? parseMoney(row[mapping.lineTotal]) : 0;

    if (unitCost === 0 && lineTotal > 0 && qtyOrdered > 0) {
      unitCost = Math.round((lineTotal / qtyOrdered) * 10000) / 10000;
    }
    if (lineTotal === 0 && qtyOrdered > 0 && unitCost > 0) {
      lineTotal = Math.round(qtyOrdered * unitCost * 100) / 100;
    }

    const existing = bySku.get(sku);
    if (existing) {
      const nextQty = existing.qtyOrdered + qtyOrdered;
      const nextTotal = Math.round((existing.lineTotal + lineTotal) * 100) / 100;
      existing.qtyOrdered = nextQty;
      existing.lineTotal = nextTotal;
      existing.unitCost =
        nextQty > 0 ? Math.round((nextTotal / nextQty) * 10000) / 10000 : unitCost;
    } else {
      bySku.set(sku, {
        sku,
        description,
        qtyOrdered,
        unitCost,
        lineTotal,
      });
    }
  }

  return {
    poNumber: poNumber || "PO-IMPORT",
    supplierName: supplierName || "Unknown Supplier",
    lines: Array.from(bySku.values()),
    headers,
    mapping,
  };
}

export function parseReceivingSpreadsheet(
  buffer: Buffer,
  overrideMapping?: ColumnMapping
): {
  lines: ReceivingLineItem[];
  headers: string[];
  mapping: ColumnMapping;
} {
  const { headers, rows } = readSpreadsheetRows(buffer);
  const detected = detectColumnMapping(headers, "receiving");
  const mapping: ColumnMapping = { ...detected, ...overrideMapping };

  const bySku = new Map<string, ReceivingLineItem>();

  for (const row of rows) {
    const rawSku = mapping.sku ? row[mapping.sku] : "";
    if (!rawSku || /^total$/i.test(rawSku)) continue;

    const sku = normalizeSku(rawSku);
    const description = mapping.description ? row[mapping.description] : undefined;
    const qtyReceived = mapping.qty ? parseNumber(row[mapping.qty]) : 0;
    const damagedQty = mapping.damagedQty
      ? parseNumber(row[mapping.damagedQty])
      : 0;
    const warehouseRef = mapping.warehouseRef
      ? row[mapping.warehouseRef]
      : undefined;

    const existing = bySku.get(sku);
    if (existing) {
      existing.qtyReceived += qtyReceived;
      existing.damagedQty = (existing.damagedQty || 0) + damagedQty;
    } else {
      bySku.set(sku, {
        sku,
        description,
        qtyReceived,
        damagedQty,
        warehouseRef,
      });
    }
  }

  return {
    lines: Array.from(bySku.values()),
    headers,
    mapping,
  };
}

const SURCHARGE_REGEX =
  /(freight|shipping|tariff|duty|customs|fuel|pallet|handling|rush|surcharge|admin|fee|storage|detention|drayage)/i;

export function parseInvoiceSpreadsheet(
  buffer: Buffer,
  fileName: string,
  overrideMapping?: ColumnMapping
): ParsedInvoice {
  const { headers, rows } = readSpreadsheetRows(buffer);
  const detected = detectColumnMapping(headers, "invoice");
  const mapping: ColumnMapping = { ...detected, ...overrideMapping };

  let invoiceNumber = "";
  let poNumber = "";
  let supplierName = "";
  let invoiceDate = "";

  const lines: InvoiceLineItem[] = [];
  const surcharges: InvoiceSurcharge[] = [];

  for (const row of rows) {
    if (!invoiceNumber && mapping.invoiceNumber && row[mapping.invoiceNumber]) {
      invoiceNumber = row[mapping.invoiceNumber].trim();
    }
    if (!poNumber && mapping.poNumber && row[mapping.poNumber]) {
      poNumber = row[mapping.poNumber].trim();
    }
    if (!supplierName && mapping.supplierName && row[mapping.supplierName]) {
      supplierName = row[mapping.supplierName].trim();
    }
    if (!invoiceDate && mapping.invoiceDate && row[mapping.invoiceDate]) {
      invoiceDate = row[mapping.invoiceDate].trim();
    }

    const rawSku = mapping.sku ? row[mapping.sku].trim() : "";
    const rawDesc = mapping.description ? row[mapping.description].trim() : "";
    const qtyBilled = mapping.qty ? parseNumber(row[mapping.qty]) : 0;
    let unitCost = mapping.unitCost ? parseMoney(row[mapping.unitCost]) : 0;
    let lineTotal = mapping.lineTotal ? parseMoney(row[mapping.lineTotal]) : 0;

    if (!rawSku && !rawDesc) continue;
    if (/^(subtotal|grand total|total)$/i.test(rawSku || rawDesc)) continue;

    if (lineTotal === 0 && qtyBilled > 0 && unitCost > 0) {
      lineTotal = Math.round(qtyBilled * unitCost * 100) / 100;
    }
    if (unitCost === 0 && qtyBilled > 0 && lineTotal > 0) {
      unitCost = Math.round((lineTotal / qtyBilled) * 10000) / 10000;
    }

    const isSurcharge =
      (!rawSku || /^FEE|^SURCHARGE|^FREIGHT|^SHIPPING/i.test(rawSku)) &&
      SURCHARGE_REGEX.test(`${rawSku} ${rawDesc}`);

    if (isSurcharge) {
      const amt = lineTotal || unitCost;
      if (amt > 0) {
        surcharges.push({
          label: rawDesc || rawSku || "Supplier Surcharge",
          amount: amt,
          approvedOnPo: false,
        });
      }
      continue;
    }

    lines.push({
      sku: normalizeSku(rawSku || rawDesc),
      description: rawDesc || rawSku,
      qtyBilled,
      unitCost,
      lineTotal,
    });
  }

  const subtotal =
    Math.round(lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
  const surchargeSum =
    Math.round(surcharges.reduce((s, f) => s + f.amount, 0) * 100) / 100;
  const totalAmount = Math.round((subtotal + surchargeSum) * 100) / 100;

  const parsed: ParsedInvoice = {
    supplierName: supplierName || fileName.replace(/\.(csv|xlsx|xls|tsv)$/i, ""),
    invoiceNumber:
      invoiceNumber || `INV-${fileName.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()}`,
    poNumber: poNumber || "",
    invoiceDate: invoiceDate || new Date().toISOString().slice(0, 10),
    currency: "USD",
    subtotal,
    totalAmount,
    lines,
    surcharges,
    extractionMethod: "csv_xlsx",
    mathWarnings: [],
  };

  parsed.mathWarnings = validateInvoiceMath(parsed);
  return parsed;
}
