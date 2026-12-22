// Mock payment provider (PAYMENT_PROVIDER=mock).
// It does NOT shortcut billing: it builds the same event objects Stripe would send, signs them
// with STRIPE_WEBHOOK_SECRET exactly like Stripe does, and hands them to the real webhook route.
// Signature checks, event-id idempotency, out-of-order protection and entitlements all run.
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { stripe } from "./stripe";
import { PLANS } from "./plans";

type Plan = "team" | "business";

const ids = (workspaceId: string) => ({
  customer: `cus_mock_${workspaceId.replace(/-/g, "")}`,
  subscription: `sub_mock_${workspaceId.replace(/-/g, "")}`,
});

export function mockEvent(type: string, object: object, createdUnix = Math.floor(Date.now() / 1000)) {
  return {
    id: `evt_mock_${crypto.randomBytes(12).toString("hex")}`,
    object: "event",
    api_version: "2025-02-24.acacia",
    created: createdUnix,
    livemode: false,
    pending_webhooks: 0,
    request: { id: null, idempotency_key: null },
    type,
    data: { object },
  };
}

export function mockSubscription(workspaceId: string, plan: Plan, opts: { cancelAtPeriodEnd?: boolean; periodStartUnix?: number } = {}) {
  const start = opts.periodStartUnix ?? Math.floor(Date.now() / 1000);
  const { customer, subscription } = ids(workspaceId);
  return {
    id: subscription,
    object: "subscription",
    customer,
    status: "active",
    metadata: { workspace_id: workspaceId },
    cancel_at_period_end: opts.cancelAtPeriodEnd ?? false,
    canceled_at: opts.cancelAtPeriodEnd ? Math.floor(Date.now() / 1000) : null,
    current_period_start: start,
    current_period_end: start + 30 * 86_400,
    trial_end: null,
    // lookup_key is how the webhook maps a price to a plan when STRIPE_PRICE_* are mock values
    items: { object: "list", data: [{ quantity: 1, price: { id: `price_mock_${plan}`, lookup_key: plan } }] },
  };
}

export function mockInvoice(workspaceId: string, plan: Plan) {
  const { customer, subscription } = ids(workspaceId);
  const now = Math.floor(Date.now() / 1000);
  const amount = PLANS[plan].monthlyCents;
  return {
    id: `in_mock_${crypto.randomBytes(8).toString("hex")}`,
    object: "invoice",
    customer,
    subscription,
    number: `MOCK-${now}`,
    status: "paid",
    amount_due: amount,
    amount_paid: amount,
    currency: "usd",
    hosted_invoice_url: null,
    invoice_pdf: null,
    period_start: now,
    period_end: now + 30 * 86_400,
    created: now,
  };
}

/** Sign like Stripe and run the real webhook handler in-process. Throws if it doesn't answer 200. */
export async function deliver(event: ReturnType<typeof mockEvent>): Promise<void> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is required (the mock provider signs with it)");
  const payload = JSON.stringify(event);
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const { POST } = await import("@/app/api/stripe/webhook/route");
  const res = await POST(
    new NextRequest("http://mock-provider.internal/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": signature, "content-type": "application/json" },
      body: payload,
    })
  );
  if (res.status !== 200) throw new Error(`webhook rejected mock ${event.type}: ${res.status} ${await res.text()}`);
}

/** "Payment succeeded": subscription becomes active on the plan, an invoice appears in billing history. */
export async function mockSubscribe(workspaceId: string, plan: Plan): Promise<void> {
  // Stripe's order: checkout completes (links the customer), then subscription, then invoice.
  // subscription: null keeps the handler from calling Stripe's API to fetch it.
  const { customer } = ids(workspaceId);
  await deliver(mockEvent("checkout.session.completed", {
    id: `cs_mock_${crypto.randomBytes(8).toString("hex")}`, object: "checkout.session",
    client_reference_id: workspaceId, customer, subscription: null, metadata: { workspace_id: workspaceId },
  }));
  await deliver(mockEvent("customer.subscription.created", mockSubscription(workspaceId, plan)));
  await deliver(mockEvent("invoice.paid", mockInvoice(workspaceId, plan)));
}

/** What the Stripe portal would send when the customer cancels (or undoes cancelling). */
export async function mockSetCancelAtPeriodEnd(workspaceId: string, plan: Plan, cancel: boolean, periodStartUnix?: number): Promise<void> {
  await deliver(mockEvent("customer.subscription.updated", mockSubscription(workspaceId, plan, { cancelAtPeriodEnd: cancel, periodStartUnix })));
}

