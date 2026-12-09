import type { ParsedInvoice, PoLineItem, ReceivingLineItem } from "../types";

export const SAMPLE_PO_LINES: PoLineItem[] = [
  {
    sku: "TEE-BLK-M",
    description: "Essential Heavyweight Tee — Black / M",
    qtyOrdered: 600,
    unitCost: 8.5,
    lineTotal: 5100,
  },
  {
    sku: "HOOD-NVY-L",
    description: "Fleece Pullover Hoodie — Navy / L",
    qtyOrdered: 400,
    unitCost: 18.0,
    lineTotal: 7200,
  },
  {
    sku: "JOG-GRY-S",
    description: "French Terry Jogger — Heather Grey / S",
    qtyOrdered: 300,
    unitCost: 14.5,
    lineTotal: 4350,
  },
];

export const SAMPLE_RECEIVING_LINES: ReceivingLineItem[] = [
  {
    sku: "TEE-BLK-M",
    description: "Essential Heavyweight Tee — Black / M",
    qtyReceived: 600,
    damagedQty: 0,
    warehouseRef: "SHIPBOB-LAX2-9914",
  },
  {
    sku: "HOOD-NVY-L",
    description: "Fleece Pullover Hoodie — Navy / L",
    qtyReceived: 400,
    damagedQty: 0,
    warehouseRef: "SHIPBOB-LAX2-9914",
  },
  {
    sku: "JOG-GRY-S",
    description: "French Terry Jogger — Heather Grey / S",
    qtyReceived: 270,
    damagedQty: 0,
    warehouseRef: "SHIPBOB-LAX2-9914",
  },
];

export const SAMPLE_INVOICE: ParsedInvoice = {
  supplierName: "Apex Apparel Factory Ltd.",
  supplierEmail: "billing@apexapparelfactory.example",
  invoiceNumber: "INV-88291",
  poNumber: "PO-2026-4418",
  invoiceDate: "2026-12-06",
  currency: "USD",
  subtotal: 17662.5,
  totalAmount: 17857.5,
  lines: [
    {
      sku: "TEE-BLK-M",
      description: "Essential Heavyweight Tee — Black / M",
      qtyBilled: 600,
      unitCost: 8.5,
      lineTotal: 5100,
    },
    {
      sku: "HOOD-NVY-L",
      description: "Fleece Pullover Hoodie — Navy / L",
      qtyBilled: 400,
      unitCost: 19.75,
      lineTotal: 7900,
    },
    {
      sku: "JOG-GRY-S",
      description: "French Terry Jogger — Heather Grey / S",
      qtyBilled: 300,
      unitCost: 14.5,
      lineTotal: 4350,
    },
    {
      sku: "CAP-WHT-OS",
      description: "Embroidered Dad Cap — White / OS",
      qtyBilled: 50,
      unitCost: 6.25,
      lineTotal: 312.5,
    },
  ],
  surcharges: [
    {
      label: "Unapproved Express Air-Freight Surcharge",
      amount: 195.0,
      approvedOnPo: false,
    },
  ],
  extractionMethod: "sample",
  mathWarnings: [],
};

export const SAMPLE_CSV_TEMPLATES = {
  poCsv: [
    "po_number,supplier,sku,description,qty_ordered,unit_cost,line_total",
    "PO-2026-4418,Apex Apparel Factory Ltd.,TEE-BLK-M,Essential Heavyweight Tee - Black / M,600,8.50,5100.00",
    "PO-2026-4418,Apex Apparel Factory Ltd.,HOOD-NVY-L,Fleece Pullover Hoodie - Navy / L,400,18.00,7200.00",
    "PO-2026-4418,Apex Apparel Factory Ltd.,JOG-GRY-S,French Terry Jogger - Heather Grey / S,300,14.50,4350.00",
  ].join("\n"),
  receivingCsv: [
    "warehouse_ref,sku,description,qty_received,damaged_qty",
    "SHIPBOB-LAX2-9914,TEE-BLK-M,Essential Heavyweight Tee - Black / M,600,0",
    "SHIPBOB-LAX2-9914,HOOD-NVY-L,Fleece Pullover Hoodie - Navy / L,400,0",
    "SHIPBOB-LAX2-9914,JOG-GRY-S,French Terry Jogger - Heather Grey / S,270,0",
  ].join("\n"),
  invoiceCsv: [
    "invoice_number,po_number,supplier,invoice_date,sku,description,qty_billed,unit_price,line_total",
    "INV-88291,PO-2026-4418,Apex Apparel Factory Ltd.,2026-12-06,TEE-BLK-M,Essential Heavyweight Tee - Black / M,600,8.50,5100.00",
    "INV-88291,PO-2026-4418,Apex Apparel Factory Ltd.,2026-12-06,HOOD-NVY-L,Fleece Pullover Hoodie - Navy / L,400,19.75,7900.00",
    "INV-88291,PO-2026-4418,Apex Apparel Factory Ltd.,2026-12-06,JOG-GRY-S,French Terry Jogger - Heather Grey / S,300,14.50,4350.00",
    "INV-88291,PO-2026-4418,Apex Apparel Factory Ltd.,2026-12-06,CAP-WHT-OS,Embroidered Dad Cap - White / OS,50,6.25,312.50",
    "INV-88291,PO-2026-4418,Apex Apparel Factory Ltd.,2026-12-06,FREIGHT,Unapproved Express Air-Freight Surcharge,1,195.00,195.00",
  ].join("\n"),
};
