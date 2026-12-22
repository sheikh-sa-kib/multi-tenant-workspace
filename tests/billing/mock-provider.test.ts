import { describe, it, expect } from "vitest";
import Stripe from "stripe";
import { mockEvent, mockInvoice, mockSubscription } from "@/lib/billing/mock-provider";

// The mock must produce events the real webhook accepts: Stripe's own verifier is the judge.
describe("mock payment provider", () => {
  const stripe = new Stripe("sk_test_offline");
  const secret = "whsec_test_mock_provider";
  const ws = "11111111-2222-3333-4444-555555555555";

  it("events verify with Stripe's signature check and carry what the handler reads", () => {
    const evt = mockEvent("customer.subscription.created", mockSubscription(ws, "team"));
    const payload = JSON.stringify(evt);
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const parsed = stripe.webhooks.constructEvent(payload, header, secret);
    const sub = parsed.data.object as Stripe.Subscription;
    expect(parsed.id).toMatch(/^evt_mock_/);
    expect(sub.metadata.workspace_id).toBe(ws);
    expect((sub.items.data[0]!.price as unknown as { lookup_key: string }).lookup_key).toBe("team");
    expect(sub.current_period_end - sub.current_period_start).toBe(30 * 86_400);
    expect(() => stripe.webhooks.constructEvent(payload, header, "whsec_wrong")).toThrow();
  });

  it("every event gets a unique id (idempotency keys on it), invoices bill the plan price", () => {
    const a = mockEvent("invoice.paid", mockInvoice(ws, "business"));
    const b = mockEvent("invoice.paid", mockInvoice(ws, "business"));
    expect(a.id).not.toBe(b.id);
    expect((a.data.object as { amount_paid: number }).amount_paid).toBe(19900);
  });

  it("cancel-at-period-end keeps the subscription active until the period ends", () => {
    const sub = mockSubscription(ws, "team", { cancelAtPeriodEnd: true, periodStartUnix: 1_700_000_000 });
    expect(sub).toMatchObject({ status: "active", cancel_at_period_end: true, current_period_start: 1_700_000_000 });
  });
});
