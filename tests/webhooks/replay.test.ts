// tests/webhooks/replay.test.ts
// Verifies Stripe event idempotency and order-independent convergence (TechSpec §8.3)

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { describe, it, expect, beforeAll } from "vitest";
import { createServiceClient } from "@/lib/supabase/service";
import crypto from "crypto";

describe("Webhook Order Independence & Idempotency", () => {
  let service: ReturnType<typeof createServiceClient>;
  let testWorkspaceId: string;

  beforeAll(async () => {
    service = createServiceClient();
    // Find or create a test workspace
    const { data: ws } = await service
      .from("workspaces")
      .select("id")
      .limit(1)
      .single();

    expect(ws).toBeDefined();
    testWorkspaceId = ws!.id;
  });

  it("converges to the newest event state regardless of delivery order", async () => {
    // Generate 5 sequential subscription states with strictly increasing timestamps
    const baseTime = Date.now();
    const sequence = [
      { status: "trialing", plan: "free", time: baseTime + 10_000, id: `evt_test_1_${crypto.randomUUID().slice(0, 8)}` },
      { status: "active", plan: "team", time: baseTime + 20_000, id: `evt_test_2_${crypto.randomUUID().slice(0, 8)}` },
      { status: "past_due", plan: "team", time: baseTime + 30_000, id: `evt_test_3_${crypto.randomUUID().slice(0, 8)}` },
      { status: "active", plan: "business", time: baseTime + 40_000, id: `evt_test_4_${crypto.randomUUID().slice(0, 8)}` },
      { status: "past_due", plan: "business", time: baseTime + 50_000, id: `evt_test_5_${crypto.randomUUID().slice(0, 8)}` },
    ];

    const latestEvent = sequence[sequence.length - 1];

    const { data: user } = await service.from("profiles").select("id").limit(1).single();
    expect(user).toBeDefined();

    // Create a temporary workspace for this test run
    const testSlug = `replay-${Date.now()}`;
    const { data: newWs, error: wsErr } = await service
      .from("workspaces")
      .insert({
        name: "Replay Test Workspace",
        slug: testSlug,
        created_by: user!.id,
        plan: "free",
        seat_limit: 3,
        project_limit: 2,
      })
      .select()
      .single();

    expect(wsErr).toBeNull();
    const wsId = newWs.id;

    // Delivery 1: Deliver in completely reversed order (5, 4, 3, 2, 1)
    const reversed = [...sequence].reverse();
    for (const evt of reversed) {
      const data = {
        stripe_subscription_id: `sub_test_${wsId}`,
        stripe_customer_id: `cus_test_${wsId}`,
        status: evt.status,
        price_id: `price_${evt.plan}`,
        plan_key: evt.plan,
        quantity: 1,
      };

      await service.rpc("apply_subscription_if_newer", {
        p_workspace: wsId,
        p_event_id: evt.id,
        p_event_at: new Date(evt.time).toISOString(),
        p_data: data,
      });
    }

    // Verify state matches the NEWEST event (sequence[4] = past_due, business)
    const { data: sub1 } = await service
      .from("subscriptions")
      .select("status, plan_key, last_event_id")
      .eq("workspace_id", wsId)
      .single();

    expect(sub1?.status).toBe(latestEvent.status);
    expect(sub1?.plan_key).toBe(latestEvent.plan);
    expect(sub1?.last_event_id).toBe(latestEvent.id);

    // Clean up test workspace
    await service.from("workspaces").delete().eq("id", wsId);
  });

  it("converges across 20 events x 10 random permutations x 2 deliveries", async () => {
    const { data: user } = await service.from("profiles").select("id").limit(1).single();
    const testSlug = `replay-stress-${Date.now()}`;
    const { data: newWs } = await service
      .from("workspaces")
      .insert({
        name: "Stress Replay Workspace",
        slug: testSlug,
        created_by: user!.id,
        plan: "free",
        seat_limit: 3,
        project_limit: 2,
      })
      .select()
      .single();

    const wsId = newWs!.id;
    const baseTime = Date.now();

    // 20 distinct sequential events
    const plans = ["free", "team", "business"] as const;
    const statuses = ["trialing", "active", "past_due"] as const;

    const events = Array.from({ length: 20 }).map((_, i) => ({
      id: `evt_stress_${i}_${crypto.randomUUID().slice(0, 6)}`,
      time: baseTime + (i + 1) * 10_000,
      plan: plans[i % plans.length],
      status: statuses[i % statuses.length],
    }));

    const finalEvent = events[events.length - 1];

    // Run 10 random orderings
    for (let run = 0; run < 10; run++) {
      // Shuffle events array
      const shuffled = [...events].sort(() => Math.random() - 0.5);

      // Deliver each event twice (2 deliveries) in shuffled order
      const delivered = [...shuffled, ...shuffled];

      for (const evt of delivered) {
        await service.rpc("apply_subscription_if_newer", {
          p_workspace: wsId,
          p_event_id: evt.id,
          p_event_at: new Date(evt.time).toISOString(),
          p_data: {
            stripe_subscription_id: `sub_${wsId}`,
            stripe_customer_id: `cus_${wsId}`,
            status: evt.status,
            price_id: `price_${evt.plan}`,
            plan_key: evt.plan,
            quantity: 1,
          },
        });
      }

      // Assert convergence to the latest event
      const { data: sub } = await service
        .from("subscriptions")
        .select("status, plan_key, last_event_id")
        .eq("workspace_id", wsId)
        .single();

      expect(sub?.status).toBe(finalEvent.status);
      expect(sub?.plan_key).toBe(finalEvent.plan);
      expect(sub?.last_event_id).toBe(finalEvent.id);
    }

    await service.from("workspaces").delete().eq("id", wsId);
  });

  it("handles duplicate event deliveries idempotently", async () => {
    const eventId = `evt_dup_${crypto.randomUUID().slice(0, 12)}`;

    // First insert succeeds
    const { error: ins1 } = await service.from("stripe_events").insert({
      id: eventId,
      type: "invoice.paid",
      payload: { test: true },
      status: "received",
    });
    expect(ins1).toBeNull();

    // Second insert with identical ID fails with unique constraint 23505
    const { error: ins2 } = await service.from("stripe_events").insert({
      id: eventId,
      type: "invoice.paid",
      payload: { test: true },
      status: "received",
    });
    expect(ins2?.code).toBe("23505");

    // Clean up
    await service.from("stripe_events").delete().eq("id", eventId);
  });
});
