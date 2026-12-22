// src/lib/billing/stripe.ts
// Stripe SDK initialization and helpers (TechSpec §8)

import Stripe from "stripe";

const stripeSecretKey = process.env.STRIPE_SECRET_KEY || "sk_test_placeholder";

// Test mode only, everywhere: this project never moves real money (the old guard in
// lib/config.ts allowed live keys in production and was never called at runtime anyway).
if (stripeSecretKey.startsWith("sk_live_") || stripeSecretKey.startsWith("rk_live_")) {
  throw new Error("SAFETY VIOLATION: live Stripe keys are refused. Use sk_test_… or PAYMENT_PROVIDER=mock.");
}

/**
 * `mock` (default): checkout and cancellation emit signed, Stripe-shaped events into our own
 * webhook handler, so the whole billing pipeline runs with no Stripe account (Stripe does not
 * onboard Bangladesh-based merchants). `stripe`: real Stripe test mode.
 */
export const paymentProvider: "mock" | "stripe" = process.env.PAYMENT_PROVIDER === "stripe" ? "stripe" : "mock";

export const stripe = new Stripe(stripeSecretKey, {
  apiVersion: "2025-02-24.acacia" as any,
  typescript: true,
});

/**
 * Returns an hourly bucket string (e.g. "2026-09-14-15") for Stripe idempotency keys
 * Ensures retries within the same hour reuse the session rather than creating duplicates.
 */
export function hourBucket(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}-${d.getUTCHours()}`;
}
