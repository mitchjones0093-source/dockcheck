# Deploying DockCheck to Production (Railway)

DockCheck runs Next.js 15 + built-in `node:sqlite` + a background `node-cron` worker (overdue dispute nudges, weekly recovery digests, and 3-touch `/benchmark` lead drip) inside a single Docker container (`scripts/start-prod.mjs`).

> **Why Railway (instead of Vercel)?** Vercel serverless functions have ephemeral filesystems and no persistent cron worker. Railway gives you a single persistent container + mounted volume for `/app/data/dockcheck.db` in ~5 minutes.

## 1. Create the Railway Service
1. Push this repo (`dockcheck`) to GitHub (or run `railway up` from this directory).
2. In Railway, click **New Project → Deploy from GitHub Repo** and select your `dockcheck` repository.
3. Railway automatically detects `railway.toml` + `Dockerfile` at the repo root (Node 24 + `/api/health` check). (If deploying from a monorepo, set **Root Directory** to `ventures/supplier-audit`.)

## 2. Attach a Persistent Volume for SQLite
1. Open the service → **Volumes → Add Volume**.
2. Set **Mount Path** to:
   ```text
   /app/data
   ```
   The Dockerfile already sets `DATABASE_PATH=/app/data/dockcheck.db`, so all workspaces, audits, benchmarks, and captured leads persist across deploys.

## 3. Generate a Public Domain & Set Environment Variables
1. Open **Settings → Networking → Generate Domain** (or attach your custom domain like `https://dockcheck.app`).
2. Add these **Variables** in Railway:

### Required
| Variable | Value / Notes |
| --- | --- |
| `APP_URL` | Your public Railway/custom HTTPS URL, e.g. `https://dockcheck.up.railway.app` (no trailing slash) |
| `DATABASE_PATH` | `/app/data/dockcheck.db` |
| `SESSION_SECRET` | Random 32+ byte hex secret (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `FOUNDER_PASSPHRASE` | Strong passphrase for `/founder` Kill-Gate Scorecard |
| `CONCIERGE_UNLOCK_CODE` | Optional VIP unlock code for manual pilot onboarding |

### Recommended (Lead Magnet Drip + AI PDF Parsing + Payments)
| Variable | Value / Notes |
| --- | --- |
| `RESEND_API_KEY` | Enables automatic `/benchmark` kit delivery + Day-2/Day-5 follow-up drip + 6-digit login codes |
| `EMAIL_FROM` | Verified sender, e.g. `DockCheck <alerts@yourdomain.com>` |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Primary AI PDF invoice extractor (Gemini 2.5 Flash) — or set `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` |
| `STRIPE_SECRET_KEY` | Live Stripe secret key (`sk_live_...`) |
| `STRIPE_WEBHOOK_SECRET` | Webhook secret (`whsec_...`) pointing to `https://<your-domain>/api/stripe/webhook` |
| `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_ANNUAL` | Stripe Price IDs ($49/mo and $299/yr) — or use `STRIPE_PAYMENT_LINK_MONTHLY` / `STRIPE_PAYMENT_LINK_ANNUAL` |
| `FOUNDER_ALERT_WEBHOOK_URL` | Optional Telegram/Slack/Discord webhook for instant lead-capture alerts |

## 4. Verify Deployment
Hit your live health endpoint:
```text
GET https://<your-domain>/api/health
```
Confirm `ok: true`, `database: "ok"`, and `appUrlConfigured: true`, then test:
- `https://<your-domain>/` (Landing page)
- `https://<your-domain>/benchmark` (Lead-magnet leakage calculator)
- `https://<your-domain>/audit` (Single-screen audit workstation)

## 5. Connect Live URL to Jarvis Buyer Distribution Radar
1. Open Jarvis Mission Control → **3 · OPERATOR → Posts & Content → Buyer Radar**.
2. Paste your live `https://<your-domain>` into the **Public DockCheck URL** bar and click **Save URL**.
3. Click **Scan Buyer Threads Now** (or send `/distribute` in Telegram). Jarvis will mine Reddit & HN for e-comm/3PL buyer pain threads, draft value-first replies with UTM-tagged `/benchmark` links, and push them to your **Tier 2 Approval Queue + Telegram** for 1-tap approval.
