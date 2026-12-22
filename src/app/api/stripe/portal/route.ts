import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/tenant";
import { assertCan } from "@/lib/auth/can";
import { stripe, paymentProvider } from "@/lib/billing/stripe";
import { mockSetCancelAtPeriodEnd } from "@/lib/billing/mock-provider";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { slug, action } = body as { slug?: string; action?: "cancel" | "resume" };

    if (!slug) {
      return NextResponse.json({ error: "Slug is required" }, { status: 400 });
    }

    const { workspace, role } = await requireTenant(slug);
    assertCan(role, "billing.manage");

    if (!workspace.stripe_customer_id) {
      return NextResponse.json(
        { error: "No billing portal account found. Please subscribe to a plan first." },
        { status: 400 }
      );
    }

    if (paymentProvider === "mock") {
      // No hosted portal in mock mode: the two portal actions that change billing state
      if (action !== "cancel" && action !== "resume") {
        return NextResponse.json({ error: "action must be 'cancel' or 'resume'" }, { status: 400 });
      }
      const supabase = await createClient();
      const { data: sub } = await supabase
        .from("subscriptions")
        .select("plan_key, current_period_start")
        .eq("workspace_id", workspace.id)
        .maybeSingle();
      if (!sub || (sub.plan_key !== "team" && sub.plan_key !== "business")) {
        return NextResponse.json({ error: "No paid subscription to change." }, { status: 400 });
      }
      await mockSetCancelAtPeriodEnd(
        workspace.id,
        sub.plan_key,
        action === "cancel",
        Math.floor(new Date(sub.current_period_start).getTime() / 1000)
      );
      return NextResponse.json({ url: `/w/${slug}/billing` });
    }

    const origin = req.nextUrl.origin || process.env.APP_URL || "http://localhost:3000";

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: workspace.stripe_customer_id,
      return_url: `${origin}/w/${slug}/billing`,
    });

    return NextResponse.json({ url: portalSession.url });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to create portal session" },
      { status: err.status || 500 }
    );
  }
}
