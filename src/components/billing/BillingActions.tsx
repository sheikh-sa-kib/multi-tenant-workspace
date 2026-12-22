"use client";

import { useState } from "react";

interface BillingActionsProps {
  slug: string;
  plan: string;
  hasStripeCustomer: boolean;
  provider: "mock" | "stripe";
  cancelAtPeriodEnd: boolean;
}

export function BillingActions({ slug, plan, hasStripeCustomer, provider, cancelAtPeriodEnd }: BillingActionsProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpgrade(targetPlan: "team" | "business") {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, plan: targetPlan }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to start checkout");
      }

      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      setError(err.message || "Failed to start checkout");
      setLoading(false);
    }
  }

  // Stripe: open the hosted portal. Mock: the portal's cancel / resume actions directly.
  async function handleManagePortal(action?: "cancel" | "resume") {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, action }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to open portal");
      }

      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      setError(err.message || "Failed to open portal");
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs rounded-[var(--radius-sm)] max-w-md"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        {hasStripeCustomer && provider === "mock" && plan !== "free" ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => handleManagePortal(cancelAtPeriodEnd ? "resume" : "cancel")}
            className="py-2 px-4 bg-[var(--color-wall)] border border-[var(--color-rule-strong)] text-[var(--color-ink)] text-xs font-medium rounded-[var(--radius-sm)] hover:bg-[var(--color-floor-2)] cursor-pointer disabled:opacity-50"
          >
            {loading ? "Saving..." : cancelAtPeriodEnd ? "Resume subscription" : "Cancel at period end"}
          </button>
        ) : null}
        {hasStripeCustomer && provider === "stripe" ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => handleManagePortal()}
            className="py-2 px-4 bg-[var(--color-wall)] border border-[var(--color-rule-strong)] text-[var(--color-ink)] text-xs font-medium rounded-[var(--radius-sm)] hover:bg-[var(--color-floor-2)] cursor-pointer disabled:opacity-50"
          >
            {loading ? "Redirecting..." : "Manage in Stripe"}
          </button>
        ) : null}

        {plan === "free" && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleUpgrade("team")}
              className="py-2 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {loading ? "Preparing..." : "Upgrade to Team"}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleUpgrade("business")}
              className="py-2 px-4 bg-[var(--color-wall)] border border-[var(--color-rule)] text-[var(--color-ink)] text-xs font-medium rounded-[var(--radius-sm)] hover:bg-[var(--color-floor-2)] cursor-pointer disabled:opacity-50"
            >
              {loading ? "Preparing..." : "Upgrade to Business"}
            </button>
          </>
        )}

        {plan === "team" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => handleUpgrade("business")}
            className="py-2 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {loading ? "Preparing..." : "Upgrade to Business"}
          </button>
        )}
      </div>
    </div>
  );
}
