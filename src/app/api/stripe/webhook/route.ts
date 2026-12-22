// src/app/api/stripe/webhook/route.ts
// Stripe webhook handler (TechSpec §8.3, Rules.md §1)
// Strictly allowlisted in scripts/check-service-imports.cjs

import { NextRequest } from "next/server";
import Stripe from "stripe";
import { stripe } from "@/lib/billing/stripe";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error("STRIPE_WEBHOOK_SECRET is not configured");
    return new Response("Webhook secret not configured", { status: 500 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature || "", webhookSecret);
  } catch (err: any) {
    console.warn(`[Stripe Webhook] Invalid signature: ${err.message}`);
    return new Response("bad signature", { status: 400 });
  }

  const service = createServiceClient();

  // 1. Record event in idempotency table first. Unique on (id).
  const { error: insErr } = await service.from("stripe_events").insert({
    id: event.id,
    type: event.type,
    api_version: event.api_version,
    payload: event as any,
    status: "received",
    received_at: new Date().toISOString(),
  });

  if (insErr?.code === "23505") {
    // A duplicate is a no-op only if an earlier attempt finished. A 'failed' (or crashed
    // 'received') event IS Stripe's retry: answering 200 "duplicate" to it dropped the event
    // for good, contradicting the 500-means-retry contract below (and verify-integrity §8).
    const { data: prior, error: priorErr } = await service
      .from("stripe_events")
      .select("status")
      .eq("id", event.id)
      .single();
    if (priorErr) return new Response("store failed", { status: 500 });
    if (prior.status === "processed" || prior.status === "ignored") {
      return new Response("duplicate", { status: 200 });
    }
  } else if (insErr) {
    console.error("[Stripe Webhook] Failed to record event:", insErr);
    return new Response("store failed", { status: 500 });
  }

  // 2. Process event
  try {
    await handleEvent(event, service);

    await service
      .from("stripe_events")
      .update({
        status: "processed",
        processed_at: new Date().toISOString(),
      })
      .eq("id", event.id);

    return new Response("ok", { status: 200 });
  } catch (err: any) {
    console.error(`[Stripe Webhook] Handler error for ${event.id} (${event.type}):`, err);

    await service
      .from("stripe_events")
      .update({
        status: "failed",
        last_error: String(err?.message || err),
      })
      .eq("id", event.id);

    return new Response("handler failed", { status: 500 });
  }
}

// supabase-js reports failures as { error } instead of throwing. Unchecked, a failed write was
// still marked 'processed' and answered 200, so Stripe never retried and the change was lost.
function must<T extends { error: unknown }>(res: T): T {
  if (res.error) throw res.error;
  return res;
}

async function handleEvent(event: Stripe.Event, service: ReturnType<typeof createServiceClient>) {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const workspaceId = session.client_reference_id || session.metadata?.workspace_id;
      const customerId = session.customer as string;

      if (!workspaceId) {
        console.warn(`[Webhook] Checkout session ${session.id} missing workspace ID.`);
        return;
      }

      must(await service
        .from("stripe_events")
        .update({ workspace_id: workspaceId })
        .eq("id", event.id));

      if (customerId) {
        must(await service
          .from("workspaces")
          .update({ stripe_customer_id: customerId })
          .eq("id", workspaceId));
      }

      if (session.subscription) {
        const sub = await stripe.subscriptions.retrieve(session.subscription as string);
        await applySubscriptionObject(sub, event.id, event.created, workspaceId, service);
      }
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      let workspaceId = sub.metadata?.workspace_id;

      if (!workspaceId && sub.customer) {
        const { data: ws } = must(await service
          .from("workspaces")
          .select("id")
          .eq("stripe_customer_id", sub.customer as string)
          .maybeSingle());
        workspaceId = ws?.id;
      }

      if (workspaceId) {
        must(await service
          .from("stripe_events")
          .update({ workspace_id: workspaceId })
          .eq("id", event.id));

        await applySubscriptionObject(sub, event.id, event.created, workspaceId, service);
      } else {
        console.warn(`[Webhook] Subscription ${sub.id} could not be resolved to a workspace.`);
      }
      break;
    }

    case "invoice.paid":
    case "invoice.payment_failed": {
      const inv = event.data.object as Stripe.Invoice;
      let workspaceId: string | null = null;

      if (inv.subscription) {
        const { data: subRow } = must(await service
          .from("subscriptions")
          .select("workspace_id")
          .eq("stripe_subscription_id", inv.subscription as string)
          .maybeSingle());
        workspaceId = subRow?.workspace_id || null;
      }

      if (!workspaceId && inv.customer) {
        const { data: wsRow } = must(await service
          .from("workspaces")
          .select("id")
          .eq("stripe_customer_id", inv.customer as string)
          .maybeSingle());
        workspaceId = wsRow?.id || null;
      }

      if (workspaceId) {
        must(await service
          .from("stripe_events")
          .update({ workspace_id: workspaceId })
          .eq("id", event.id));

        // Upsert invoice record
        must(await service.from("invoices").upsert({
          id: inv.id,
          workspace_id: workspaceId,
          number: inv.number || null,
          status: inv.status || (event.type === "invoice.paid" ? "paid" : "payment_failed"),
          amount_due_cents: inv.amount_due ?? 0,
          amount_paid_cents: inv.amount_paid ?? 0,
          currency: (inv.currency || "usd").toLowerCase(),
          hosted_invoice_url: inv.hosted_invoice_url || null,
          invoice_pdf: inv.invoice_pdf || null,
          period_start: inv.period_start ? new Date(inv.period_start * 1000).toISOString() : null,
          period_end: inv.period_end ? new Date(inv.period_end * 1000).toISOString() : null,
          created_at: new Date(inv.created * 1000).toISOString(),
        }));

        if (event.type === "invoice.payment_failed") {
          must(await service
            .from("workspaces")
            .update({ subscription_status: "past_due" })
            .eq("id", workspaceId));
        } else if (event.type === "invoice.paid") {
          // Restore active only if still past_due: one conditional UPDATE, not check-then-act
          must(await service
            .from("workspaces")
            .update({ subscription_status: "active" })
            .eq("id", workspaceId)
            .eq("subscription_status", "past_due"));
        }
      }
      break;
    }

    default:
      // Other unhandled events are ignored cleanly
      break;
  }
}

async function applySubscriptionObject(
  sub: Stripe.Subscription,
  eventId: string,
  eventCreatedUnix: number,
  workspaceId: string,
  service: ReturnType<typeof createServiceClient>
) {
  const priceId = sub.items.data[0]?.price?.id;

  let planKey: "free" | "team" | "business" = "free";
  if (priceId && priceId === process.env.STRIPE_PRICE_TEAM) {
    planKey = "team";
  } else if (priceId && priceId === process.env.STRIPE_PRICE_BUSINESS) {
    planKey = "business";
  } else if ((sub.items.data[0]?.price as any)?.lookup_key === "team") {
    planKey = "team";
  } else if ((sub.items.data[0]?.price as any)?.lookup_key === "business") {
    planKey = "business";
  }

  const incomingData = {
    stripe_subscription_id: sub.id,
    stripe_customer_id: sub.customer as string,
    status: sub.status,
    price_id: priceId || null,
    plan_key: planKey,
    quantity: sub.items.data[0]?.quantity ?? 1,
    current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
    current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
    cancel_at_period_end: sub.cancel_at_period_end,
    canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
    trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
  };

  const eventAt = new Date(eventCreatedUnix * 1000).toISOString();

  // Order-independent update via DB function
  must(await service.rpc("apply_subscription_if_newer", {
    p_workspace: workspaceId,
    p_event_id: eventId,
    p_event_at: eventAt,
    p_data: incomingData,
  }));

  // Recompute entitlements explicitly
  must(await service.rpc("recompute_entitlements", {
    p_workspace: workspaceId,
  }));

  // System audit log entry
  must(await service.from("audit_log").insert({
    workspace_id: workspaceId,
    actor_kind: "system",
    action: "billing.subscription.updated",
    target_type: "subscription",
    target_id: sub.id,
    metadata: {
      status: sub.status,
      plan: planKey,
      event_id: eventId,
    },
  }));
}
