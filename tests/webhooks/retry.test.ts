// tests/webhooks/retry.test.ts
// Stripe's retry of a failed event must be processed, not answered "duplicate" (TechSpec §8.3).
// Unit-level: Stripe and the service client are faked, so this runs without Supabase.

import { describe, it, expect, vi, beforeEach } from "vitest";

type Call = { table?: string; rpc?: string; ops: string[] };
type Result = { data?: unknown; error: unknown };

let respond: (call: Call) => Result;
const log: Call[] = [];

// Chainable, awaitable stand-in for the supabase-js query builder
function chain(call: Call): any {
  return new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === "then") {
          log.push(call);
          const res = respond(call);
          return (ok: (r: Result) => void) => ok(res);
        }
        return () => chain({ ...call, ops: [...call.ops, String(prop)] });
      },
    }
  );
}

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: (table: string) => chain({ table, ops: [] }),
    rpc: (rpc: string) => chain({ rpc, ops: [] }),
  }),
}));

const event = {
  id: "evt_retry_1",
  type: "customer.subscription.updated",
  api_version: "2025-02-24.acacia",
  created: 1_790_000_000,
  data: {
    object: {
      id: "sub_1",
      customer: "cus_1",
      status: "active",
      metadata: { workspace_id: "ws_1" },
      items: { data: [{ price: { id: "price_x" }, quantity: 1 }] },
      current_period_start: 1_790_000_000,
      current_period_end: 1_792_000_000,
      cancel_at_period_end: false,
      canceled_at: null,
      trial_end: null,
    },
  },
};

vi.mock("@/lib/billing/stripe", () => ({
  stripe: { webhooks: { constructEvent: () => event } },
}));

const { POST } = await import("@/app/api/stripe/webhook/route");

function deliver() {
  return POST(
    new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "t=1,v1=x" },
    }) as any
  );
}

const ok: Result = { data: null, error: null };
const applied = () => log.some((c) => c.rpc === "apply_subscription_if_newer");

describe("Stripe webhook retries", () => {
  beforeEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    log.length = 0;
  });

  it("reports a failed database write as 500 so Stripe retries", async () => {
    respond = (c) => (c.rpc === "apply_subscription_if_newer" ? { error: { message: "db down" } } : ok);
    const res = await deliver();
    expect(res.status).toBe(500);
  });

  it("processes Stripe's retry of a failed event instead of calling it a duplicate", async () => {
    respond = (c) => {
      if (c.table === "stripe_events" && c.ops[0] === "insert") return { error: { code: "23505" } };
      if (c.table === "stripe_events" && c.ops[0] === "select") return { data: { status: "failed" }, error: null };
      return ok;
    };
    const res = await deliver();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
    expect(applied()).toBe(true);
  });

  it("treats a redelivery of an already-processed event as a no-op", async () => {
    respond = (c) => {
      if (c.table === "stripe_events" && c.ops[0] === "insert") return { error: { code: "23505" } };
      if (c.table === "stripe_events" && c.ops[0] === "select") return { data: { status: "processed" }, error: null };
      return ok;
    };
    const res = await deliver();
    expect(await res.text()).toBe("duplicate");
    expect(applied()).toBe(false);
  });
});
