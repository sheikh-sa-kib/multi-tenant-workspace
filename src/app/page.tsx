import Link from "next/link";
import { ShieldAlert, Users, CreditCard, Lock } from "lucide-react";

export default function MarketingPage() {
  return (
    <div className="min-h-screen bg-[#FAFBFC] text-[#15181B] flex flex-col">
      {/* Institutional Top Navigation */}
      <header className="border-b border-[#DFE3E8] bg-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded-sm bg-[#2F4858] flex items-center justify-center text-white font-serif-institution font-bold text-sm">
            Q
          </div>
          <span className="font-serif-institution font-bold text-xl tracking-tight text-[#15181B]">
            Quarters
          </span>
        </div>

        <div className="flex items-center space-x-4">
          <Link
            href="/sign-in"
            className="text-xs font-medium text-[#414B54] hover:text-[#15181B] px-3 py-1.5 rounded-sm transition-colors"
          >
            Sign In
          </Link>
          <Link
            href="/sign-up"
            className="text-xs font-medium bg-[#15181B] hover:bg-[#2F4858] text-white px-3.5 py-1.5 rounded-sm transition-colors"
          >
            Establish Premises
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-5xl mx-auto px-6 py-16 flex flex-col justify-center">
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center space-x-2 text-xs font-medium text-[#2F4858] bg-[#F1F3F5] px-3 py-1 rounded-sm border border-[#DFE3E8] mb-6">
            <Lock className="w-3.5 h-3.5" />
            <span>Database-Level Multi-Tenancy & Row-Level Security</span>
          </div>

          <h1 className="font-serif-institution font-bold text-4xl sm:text-5xl leading-tight text-[#15181B] tracking-tight mb-6">
            Separate premises. Isolated data. Unbreakable walls.
          </h1>

          <p className="text-base sm:text-lg text-[#414B54] leading-relaxed mb-8">
            Quarters eliminates cross-tenant data leaks at the database substrate using PostgreSQL Row-Level Security. Every row carries verified workspace ownership; every query runs with zero leaks, verified by 29 automated penetration attack vectors.
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/sign-in"
              className="px-5 py-3 bg-[#15181B] hover:bg-[#2F4858] text-white font-medium text-sm rounded-sm transition-colors"
            >
              Sign In to Demo Workspaces
            </Link>
            <Link
              href="/sign-up"
              className="px-5 py-3 bg-white border border-[#DFE3E8] hover:bg-[#F1F3F5] text-[#15181B] font-medium text-sm rounded-sm transition-colors"
            >
              Create New Workspace
            </Link>
          </div>
        </div>

        {/* Pillars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-12 border-t border-[#DFE3E8]">
          <div className="bg-white p-6 border border-[#DFE3E8] rounded-sm">
            <div className="w-10 h-10 rounded-sm bg-[#F1F3F5] flex items-center justify-center text-[#2F4858] mb-4">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h3 className="font-serif-institution font-semibold text-lg text-[#15181B] mb-2">
              The Isolation Lab
            </h3>
            <p className="text-xs text-[#6E7A85] leading-relaxed">
              30 attack attempts run against the live database from real authenticated sessions. Toggle RLS off and watch the wall fall.
            </p>
          </div>

          <div className="bg-white p-6 border border-[#DFE3E8] rounded-sm">
            <div className="w-10 h-10 rounded-sm bg-[#F1F3F5] flex items-center justify-center text-[#2F4858] mb-4">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="font-serif-institution font-semibold text-lg text-[#15181B] mb-2">
              Verified RBAC Matrix
            </h3>
            <p className="text-xs text-[#6E7A85] leading-relaxed">
              Four roles (owner, admin, member, viewer) enforced on the server across 88 cell assertions, with owner protection invariants.
            </p>
          </div>

          <div className="bg-white p-6 border border-[#DFE3E8] rounded-sm">
            <div className="w-10 h-10 rounded-sm bg-[#F1F3F5] flex items-center justify-center text-[#2F4858] mb-4">
              <CreditCard className="w-5 h-5" />
            </div>
            <h3 className="font-serif-institution font-semibold text-lg text-[#15181B] mb-2">
              Order-Independent Billing
            </h3>
            <p className="text-xs text-[#6E7A85] leading-relaxed">
              Stripe checkout, subscriptions, and webhooks with raw body validation, idempotency ledger, and zero data loss on non-payment.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#DFE3E8] bg-white px-6 py-4 text-xs text-[#6E7A85] text-center">
        Quarters Institutional Workspace &copy; 2026. Enforcing database-level tenant isolation.
      </footer>
    </div>
  );
}
