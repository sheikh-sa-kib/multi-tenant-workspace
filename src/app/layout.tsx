import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quarters — Institutional Multi-Tenant Workspace",
  description:
    "Multi-tenant workspace platform structurally isolating company data with PostgreSQL Row-Level Security, tested RBAC, and idempotent Stripe billing.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-[#FAFBFC] text-[#15181B]">
        {children}
      </body>
    </html>
  );
}
