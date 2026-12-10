const PRODUCTION_FALLBACK_URL =
  "https://dockcheck-production-6cd5cc39.up.railway.app";

/**
 * Resolves the canonical public base URL for DockCheck links (emails, Stripe
 * redirects, Excel workbook links, OpenGraph metadata, and health checks):
 *   1. Explicit APP_URL env var (if configured)
 *   2. Railway-injected RAILWAY_PUBLIC_DOMAIN (automatic on Railway deploys)
 *   3. Production Railway fallback when NODE_ENV === "production"
 *   4. Local dev default (http://localhost:3001)
 */
export function getPublicAppUrl(): string {
  const configured = (process.env.APP_URL || "").trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  const railwayDomain = (process.env.RAILWAY_PUBLIC_DOMAIN || "").trim();
  if (railwayDomain) {
    const withProtocol = /^https?:\/\//i.test(railwayDomain)
      ? railwayDomain
      : `https://${railwayDomain}`;
    return withProtocol.replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV === "production") {
    return PRODUCTION_FALLBACK_URL;
  }

  return "http://localhost:3001";
}
