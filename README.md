# DockCheck — E-Commerce Supplier Invoice vs. PO & 3PL Receiving Auditor

Standalone Next.js 15 + SQLite + Cron + Stripe MVP built for the **2-Week Payment Validation** sprint (`okr_de77f1383a2d`).

## What It Solves
E-commerce brands ($1M–$25M GMV) lose thousands every month to silent supplier billing errors:
1. **Unit-Price Hikes** (billed unit price > signed PO unit cost)
2. **3PL / FBA Short-Ships** (billed qty > warehouse received qty)
3. **Unordered / Ghost SKUs** (billed SKUs never ordered on PO)
4. **Surprise Surcharges** (unapproved air-freight, tariff, fuel, pallet, or rush fees)
5. **Duplicate Invoices** (same invoice # billed twice across weeks)

## Quick Start (Local Dev)

```bash
cd ventures/supplier-audit
cp .env.example .env.local
npm install
npm run dev
```

- **Landing Page:** `http://localhost:3001/`
- **Free Hidden Leakage Benchmark Utility (SQLite):** `http://localhost:3001/benchmark`
- **Single-Screen Audit Workstation:** `http://localhost:3001/audit`
- **Founder Kill-Gate & 3-Day Before/After Log:** `http://localhost:3001/founder` (default passphrase: `dockcheck-founder`)
- **Local Concierge Pro Unlock Code:** `FOUNDER-VIP-2026` (configured via `CONCIERGE_UNLOCK_CODE`)

## Scripts
- `npm run dev` — Starts Next.js on port `3001` + `node-cron` alert worker concurrently
- `npm run test` — Runs reconciliation, parser, math-check, export, and paywall unit tests
- `npm run typecheck` — TypeScript strict check
- `npm run build` — Production build
