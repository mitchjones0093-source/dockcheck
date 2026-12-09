import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.APP_URL || "https://dockcheck-production.up.railway.app"
  ),
  title: "DockCheck — Supplier Invoice vs. PO & 3PL Receiving Auditor",
  description:
    "Catch supplier unit-price hikes, short-ships, ghost SKUs, surprise surcharges, and duplicate invoices in 30 seconds. Free zero-signup margin leakage calculator + 3-way invoice auditor.",
  openGraph: {
    title: "DockCheck — Catch Supplier Overcharges & 3PL Short-Ships in 30s",
    description:
      "Free zero-signup E-Commerce Margin Leakage Calculator + 2/3-Way Supplier Invoice Auditor.",
    images: [{ url: "/og-thumbnail.jpg", width: 1408, height: 768 }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "DockCheck — Catch Supplier Overcharges & 3PL Short-Ships in 30s",
    description:
      "Free zero-signup E-Commerce Margin Leakage Calculator + 2/3-Way Supplier Invoice Auditor.",
    images: ["/og-thumbnail.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}
