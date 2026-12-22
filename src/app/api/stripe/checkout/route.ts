import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireTenant } from "@/lib/auth/tenant";
import { assertCan } from "@/lib/auth/can";
import { stripe, hourBucket, paymentProvider } from "@/lib/billing/stripe";
import { mockSubscribe } from "@/lib/billing/mock-provider";
import { PLANS, getPriceIdForPlan } from "@/lib/billing/plans";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { slug, plan } = body as { slug?: string; plan?: "team" | "business" };

    if (!slug || !plan || (plan !== "team" && plan !== "business")) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const { workspace, role, user } = await requireTenant(slug);
    assertCan(role, "billing.manage");

    const priceId = paymentProvider === "mock" ? `price_mock_${plan}` : getPriceIdForPlan(plan);
    if (!priceId) {
      return NextResponse.json(
        {
          error: `Price ID for plan '${plan}' is not configured in environment (STRIPE_PRICE_${plan.toUpperCase()}).`,
        },
        { status: 503 }
      );
    }

    const targetPlanConfig = PLANS[plan];
    const supabase = await createClient();

    // Check usage if moving from a higher plan to a lower plan
    const { count: memberCount } = await supabase
      .from("memberships")
      .select("*", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .neq("role", "viewer");

    if ((memberCount || 0) > targetPlanConfig.seats) {
      const diff = (memberCount || 0) - targetPlanConfig.seats;
      return NextResponse.json(
        {
          error: `${targetPlanConfig.name} includes ${targetPlanConfig.seats} seats. ${workspace.name} has ${memberCount} members. Remove ${diff} member${diff === 1 ? "" : "s"}, or keep ${workspace.plan}.`,
        },
        { status: 422 }
      );
    }

    if (paymentProvider === "mock") {
      // Same outcome a completed Stripe checkout produces, through the same signed webhook path
      await mockSubscribe(workspace.id, plan);
      return NextResponse.json({ url: `/w/${slug}/billing?checkout=success` });
    }

    const origin = req.nextUrl.origin || process.env.APP_URL || "http://localhost:3000";

    const session = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        line_items: [{ price: priceId, quantity: 1 }],
        client_reference_id: workspace.id,
        customer: workspace.stripe_customer_id || undefined,
        customer_email: workspace.stripe_customer_id ? undefined : user.email,
        subscription_data: {
          metadata: {
            workspace_id: workspace.id,
          },
        },
        success_url: `${origin}/w/${slug}/billing?checkout=success`,
        cancel_url: `${origin}/w/${slug}/billing?checkout=cancelled`,
        allow_promotion_codes: true,
      },
      {
        idempotencyKey: `checkout:${workspace.id}:${plan}:${hourBucket()}`,
      }
    );

    return NextResponse.json({ url: session.url });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to create checkout session" },
      { status: err.status || 500 }
    );
  }
}
