import zlib from "node:zlib";
import { generateObject } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import type {
  InvoiceLineItem,
  InvoiceSurcharge,
  ParsedInvoice,
} from "../types";
import { normalizeSku, parseMoney, parseNumber } from "./sheet-parser";
import { validateInvoiceMath } from "./math-check";

const extractedInvoiceSchema = z.object({
  supplierName: z.string().default("Unknown Supplier"),
  supplierEmail: z.string().optional(),
  invoiceNumber: z.string().default("INV-UNKNOWN"),
  poNumber: z.string().default(""),
  invoiceDate: z.string().default(""),
  currency: z.string().default("USD"),
  subtotal: z.number().default(0),
  totalAmount: z.number().default(0),
  lines: z
    .array(
      z.object({
        sku: z.string(),
        description: z.string().default(""),
        qtyBilled: z.number(),
        unitCost: z.number(),
        lineTotal: z.number(),
      })
    )
    .default([]),
  surcharges: z
    .array(
      z.object({
        label: z.string(),
        amount: z.number(),
      })
    )
    .default([]),
});

function selectAiModel(): {
  model: Parameters<typeof generateObject>[0]["model"];
  method: "ai_gemini" | "ai_openai" | "ai_anthropic";
} | null {
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    const google = createGoogleGenerativeAI({
      apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    });
    return {
      model: google(process.env.GEMINI_MODEL || "gemini-2.5-flash"),
      method: "ai_gemini",
    };
  }
  if (process.env.OPENAI_API_KEY) {
    const openai = createOpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
    return {
      model: openai(process.env.OPENAI_MODEL || "gpt-4o"),
      method: "ai_openai",
    };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    const anthropic = createAnthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
    return {
      model: anthropic(
        process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514"
      ),
      method: "ai_anthropic",
    };
  }
  return null;
}

/**
 * Pure-Node deterministic text extractor for standard digital PDFs (both
 * uncompressed and FlateDecode streams). Zero native or bundler dependencies.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const chunks: string[] = [];

  const extractPdfTextOperators = (content: string) => {
    // Match TJ arrays: [(abc) -20 (def)] TJ
    const tjArrayRegex = /\[((?:[^\[\]]|\n)*?)\]\s*TJ/g;
    let m: RegExpExecArray | null;
    while ((m = tjArrayRegex.exec(content)) !== null) {
      const inner = m[1];
      const strRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
      let sm: RegExpExecArray | null;
      let line = "";
      while ((sm = strRegex.exec(inner)) !== null) {
        line += unescapePdfString(sm[1]);
      }
      if (line.trim()) chunks.push(line.trim());
    }

    // Match Tj single strings: (Invoice #1234) Tj
    const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
    while ((m = tjRegex.exec(content)) !== null) {
      const text = unescapePdfString(m[1]).trim();
      if (text) chunks.push(text);
    }
  };

  // Decompress FlateDecode streams
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(raw)) !== null) {
    const streamData = match[1];
    const streamBuf = Buffer.from(streamData, "latin1");
    try {
      const inflated = zlib.inflateSync(streamBuf).toString("latin1");
      extractPdfTextOperators(inflated);
    } catch {
      extractPdfTextOperators(streamData);
    }
  }

  // Fallback if PDF had inline text outside streams
  if (chunks.length === 0) {
    extractPdfTextOperators(raw);
  }

  return chunks.join("\n");
}

function unescapePdfString(s: string): string {
  return s
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

/**
 * Parses extracted invoice text deterministically for local dev / offline fallback.
 */
export function parseInvoiceTextDeterministically(
  text: string,
  fileName: string
): ParsedInvoice {
  const linesRaw = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let supplierName = "";
  let supplierEmail: string | undefined;
  let invoiceNumber = "";
  let poNumber = "";
  let invoiceDate = "";
  let totalAmount = 0;

  const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (emailMatch) supplierEmail = emailMatch[0].toLowerCase();

  const invMatch = text.match(
    /(?:Invoice\s*(?:#|No\.?|Number)?\s*[:\-]?\s*)([A-Z0-9\-_]{3,})/i
  );
  if (invMatch) invoiceNumber = invMatch[1].trim();

  const poMatch = text.match(
    /(?:PO\s*(?:#|No\.?|Number)?|Purchase\s+Order\s*(?:#|No\.?)?)\s*[:\-]?\s*([A-Z0-9\-_]{3,})/i
  );
  if (poMatch) poNumber = poMatch[1].trim();

  const dateMatch = text.match(
    /(?:Invoice\s+Date|Date)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/i
  );
  if (dateMatch) invoiceDate = dateMatch[1].trim();

  const supMatch = text.match(/(?:Supplier|Vendor|From)\s*[:\-]\s*(.+)/i);
  if (supMatch) {
    supplierName = supMatch[1].trim();
  } else if (linesRaw[0] && !/invoice/i.test(linesRaw[0])) {
    supplierName = linesRaw[0];
  }

  const totalMatch = text.match(
    /(?:Grand\s+Total|Total\s+Due|Invoice\s+Total|Total)\s*[:\-]?\s*\$?\s*([0-9,]+\.\d{2})/i
  );
  if (totalMatch) totalAmount = parseMoney(totalMatch[1]);

  const parsedLines: InvoiceLineItem[] = [];
  const surcharges: InvoiceSurcharge[] = [];

  const surchargeRegex =
    /(freight|air\s*freight|shipping|tariff|duty|customs|fuel|pallet|handling|rush\s*fee|surcharge|admin\s*fee)/i;

  for (const row of linesRaw) {
    // Match tabular SKU row: SKU-123 | Description | 400 | $19.75 | $7,900.00
    // Or whitespace separated: SKU-123  Heavy Hoodie  400  19.75  7900.00
    const pipeParts = row.includes("|")
      ? row.split("|").map((p) => p.trim())
      : null;

    if (pipeParts && pipeParts.length >= 4) {
      const sku = pipeParts[0];
      if (/^sku$/i.test(sku) || /^item$/i.test(sku)) continue;
      const desc = pipeParts.length >= 5 ? pipeParts[1] : sku;
      const qty = parseNumber(pipeParts[pipeParts.length - 3]);
      const unitCost = parseMoney(pipeParts[pipeParts.length - 2]);
      const lineTotal = parseMoney(pipeParts[pipeParts.length - 1]);
      if (qty > 0 && (unitCost > 0 || lineTotal > 0)) {
        parsedLines.push({
          sku: normalizeSku(sku),
          description: desc,
          qtyBilled: qty,
          unitCost:
            unitCost || Math.round((lineTotal / qty) * 10000) / 10000,
          lineTotal: lineTotal || Math.round(qty * unitCost * 100) / 100,
        });
        continue;
      }
    }

    const lineRegex =
      /^([A-Z0-9][A-Z0-9\-_]{2,})\s+(.+?)\s+(\d+(?:\.\d+)?)\s+\$?([0-9,]+\.\d{2})\s+\$?([0-9,]+\.\d{2})$/;
    const lm = row.match(lineRegex);
    if (lm) {
      parsedLines.push({
        sku: normalizeSku(lm[1]),
        description: lm[2].trim(),
        qtyBilled: parseNumber(lm[3]),
        unitCost: parseMoney(lm[4]),
        lineTotal: parseMoney(lm[5]),
      });
      continue;
    }

    if (surchargeRegex.test(row) && !/^total/i.test(row)) {
      const amtMatch = row.match(/\$?\s*([0-9,]+\.\d{2})\s*$/);
      if (amtMatch) {
        const amt = parseMoney(amtMatch[1]);
        if (amt > 0) {
          const label = row.replace(/[:\-]?\s*\$?\s*[0-9,]+\.\d{2}\s*$/, "").trim();
          surcharges.push({
            label: label || "Supplier Surcharge",
            amount: amt,
            approvedOnPo: false,
          });
        }
      }
    }
  }

  const subtotal =
    Math.round(parsedLines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
  const surchargeSum =
    Math.round(surcharges.reduce((s, f) => s + f.amount, 0) * 100) / 100;
  const computedTotal = Math.round((subtotal + surchargeSum) * 100) / 100;

  const result: ParsedInvoice = {
    supplierName:
      supplierName || fileName.replace(/\.pdf$/i, "").replace(/[-_]/g, " "),
    supplierEmail,
    invoiceNumber:
      invoiceNumber ||
      `INV-${fileName.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()}`,
    poNumber,
    invoiceDate: invoiceDate || new Date().toISOString().slice(0, 10),
    currency: "USD",
    subtotal,
    totalAmount: totalAmount || computedTotal,
    lines: parsedLines,
    surcharges,
    extractionMethod: "deterministic_pdf",
    mathWarnings: [],
  };

  result.mathWarnings = validateInvoiceMath(result);
  return result;
}

/**
 * Primary PDF invoice extractor:
 * 1) Sends raw PDF bytes to Gemini 2.5 Flash (or OpenAI / Anthropic fallback)
 *    with strict Zod structured JSON schema — works on BOTH digital & scanned PDFs.
 * 2) Falls back cleanly to deterministic local text-PDF parser when no AI key is
 *    configured or if the AI call fails.
 * 3) Always runs deterministic financial arithmetic sanity checks on the output.
 */
export async function extractPdfInvoice(
  buffer: Buffer,
  fileName: string
): Promise<ParsedInvoice> {
  const aiSelection = selectAiModel();

  if (aiSelection) {
    try {
      const { object } = await generateObject({
        model: aiSelection.model,
        schema: extractedInvoiceSchema,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Extract this supplier invoice into structured JSON for e-commerce 3-way AP reconciliation.
Rules:
- Extract every product SKU line item with exact SKU code, description, qtyBilled, unitCost, and lineTotal.
- Separate non-product fees (freight, air freight, shipping, customs, tariff, duty, pallet fee, fuel surcharge, handling, rush fee) into the "surcharges" array instead of product lines.
- Preserve exact numbers shown on the invoice (do not silently fix arithmetic errors — our verifier will flag them).
- Extract supplierName, supplierEmail (if visible), invoiceNumber, poNumber, invoiceDate (YYYY-MM-DD if possible), currency, subtotal, and totalAmount.`,
              },
              {
                type: "file",
                data: buffer,
                mimeType: "application/pdf",
              },
            ],
          },
        ],
      });

      const normalizedLines: InvoiceLineItem[] = object.lines.map((l) => ({
        sku: normalizeSku(l.sku),
        description: l.description || l.sku,
        qtyBilled: l.qtyBilled,
        unitCost: Math.round(l.unitCost * 10000) / 10000,
        lineTotal: Math.round(l.lineTotal * 100) / 100,
      }));

      const normalizedSurcharges: InvoiceSurcharge[] = object.surcharges
        .filter((s) => s.amount > 0)
        .map((s) => ({
          label: s.label.trim(),
          amount: Math.round(s.amount * 100) / 100,
          approvedOnPo: false,
        }));

      const linesSum =
        Math.round(normalizedLines.reduce((s, l) => s + l.lineTotal, 0) * 100) /
        100;
      const surchargeSum =
        Math.round(
          normalizedSurcharges.reduce((s, f) => s + f.amount, 0) * 100
        ) / 100;

      const parsed: ParsedInvoice = {
        supplierName: object.supplierName || "Unknown Supplier",
        supplierEmail: object.supplierEmail || undefined,
        invoiceNumber: object.invoiceNumber || "INV-UNKNOWN",
        poNumber: object.poNumber || "",
        invoiceDate: object.invoiceDate || new Date().toISOString().slice(0, 10),
        currency: object.currency || "USD",
        subtotal: object.subtotal || linesSum,
        totalAmount:
          object.totalAmount || Math.round((linesSum + surchargeSum) * 100) / 100,
        lines: normalizedLines,
        surcharges: normalizedSurcharges,
        extractionMethod: aiSelection.method,
        mathWarnings: [],
      };

      parsed.mathWarnings = validateInvoiceMath(parsed);
      return parsed;
    } catch (err) {
      console.warn(
        "[DockCheck PDF] AI extraction failed, falling back to deterministic text-PDF parser:",
        err instanceof Error ? err.message : err
      );
    }
  }

  const rawText = extractTextFromPdfBuffer(buffer);
  return parseInvoiceTextDeterministically(rawText, fileName);
}
