import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DockCheck — Supplier Invoice vs. PO & 3PL Receiving Auditor",
  description:
    "Catch supplier unit-price hikes, short-ships, ghost SKUs, surprise surcharges, and duplicate invoices in 30 seconds. Generate ready-to-send credit memo proof packets and Clean AP exports.",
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
