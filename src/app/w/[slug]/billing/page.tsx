import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth/tenant";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/auth/can";
import { PLANS } from "@/lib/billing/plans";
import { FinishingUpPoll } from "@/components/billing/FinishingUpPoll";
import { BillingActions } from "@/components/billing/BillingActions";
import { paymentProvider } from "@/lib/billing/stripe";
import { ExternalLink } from "lucide-react";

interface BillingPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ checkout?: string }>;
}

export default async function BillingPage({ params, searchParams }: BillingPageProps) {
  const { slug } = await params;
  const { checkout } = await searchParams;
  const { workspace, role } = await requireTenant(slug);

  // Billing is admin+ only per PRD §6 and AppFlow §1
  if (!can(role, "billing.view")) {
    notFound();
  }

  const supabase = await createClient();

  // 1. Fetch live usage numbers
  const { count: memberCount } = await supabase
    .from("memberships")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .neq("role", "viewer");

  const { count: projectCount } = await supabase
    .from("projects")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .is("archived_at", null);

  // 2. Fetch subscription details if present
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("workspace_id", workspace.id)
    .maybeSingle();

  // 3. Fetch invoices
  const { data: invoices } = await supabase
    .from("invoices")
    .select("*")
    .eq("workspace_id", workspace.id)
    .order("created_at", { ascending: false });

  // 4. Fetch public billing events from security_invoker view
  const { data: billingEvents } = await supabase
    .from("stripe_events_public")
    .select("id, type, status, received_at")
    .eq("workspace_id", workspace.id)
    .order("received_at", { ascending: false })
    .limit(10);

  const planKey = (workspace.plan as "free" | "team" | "business") || "free";
  const planConfig = PLANS[planKey];

  // Usage ratios
  const seatsUsed = memberCount || 0;
  const seatsLimit = workspace.seat_limit || planConfig.seats;
  const seatsRatio = Math.min(100, Math.round((seatsUsed / seatsLimit) * 100));

  const projectsUsed = projectCount || 0;
  const projectsLimit = workspace.project_limit || planConfig.projects;
  const projectsRatio =
    projectsLimit >= 1_000_000
      ? 5 // Sentinelled unlimited
      : Math.min(100, Math.round((projectsUsed / projectsLimit) * 100));

  // File storage isn't built yet, so there is no usage to show: only the plan's limit.
  const storageLimitMb = workspace.storage_limit_mb || planConfig.storageMb;

  function getBarColor(ratio: number) {
    if (ratio >= 100) return "bg-[var(--status-stop)]";
    if (ratio >= 90) return "bg-[var(--status-warn)]";
    return "bg-[var(--color-ink)]";
  }

  // Renewal date formatting
  let renewsText = "No active renewal";
  if (subscription?.current_period_end) {
    const renewDate = new Date(subscription.current_period_end).toLocaleDateString(
      "en-US",
      { day: "numeric", month: "long", year: "numeric" }
    );
    // Cancelling keeps access until the period ends, so say "ends", not "renews"
    renewsText = subscription.cancel_at_period_end ? `Cancelled · access ends ${renewDate}` : `Renews ${renewDate}`;
  }

  const monthlyDisplay =
    planConfig.monthlyCents > 0
      ? `$${(planConfig.monthlyCents / 100).toFixed(2)} / month`
      : "$0.00 / month";

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Finishing up polling banner if checkout=success */}
      {checkout === "success" && (
        <FinishingUpPoll slug={slug} currentPlan={workspace.plan} />
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-[var(--color-rule)]">
        <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)]">
          Billing
        </h1>
        <p className="text-xs text-[var(--color-ink-3)] font-serif">
          {workspace.name} · {planConfig.name}
        </p>
      </div>

      {/* Statement Summary */}
      <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <h2 className="font-serif text-xl font-semibold text-[var(--color-ink)]">
              {planConfig.name}
            </h2>
            <p className="font-serif text-lg text-[var(--color-ink)] tabular-nums">
              {monthlyDisplay}
            </p>
            <p className="text-xs text-[var(--color-ink-3)] pt-1">
              {renewsText}
              {subscription && (paymentProvider === "mock" ? " · Mock payments, no real money" : " · Stripe test mode")}
            </p>
          </div>

          <BillingActions
            slug={slug}
            plan={workspace.plan}
            hasStripeCustomer={!!workspace.stripe_customer_id}
            provider={paymentProvider}
            cancelAtPeriodEnd={!!subscription?.cancel_at_period_end}
          />
        </div>
      </div>

      {/* Usage Ledger */}
      <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] p-6 shadow-xs space-y-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-3)]">
          Plan Usage Ledger
        </h2>

        {/* Seats Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="font-medium text-[var(--color-ink)]">Seats</span>
            <span className="text-[var(--color-ink-2)] tabular-nums font-mono text-[11px]">
              {seatsUsed} of {seatsLimit}
            </span>
          </div>
          <div className="w-full h-2 bg-[var(--color-floor-2)] rounded-full overflow-hidden border border-[var(--color-rule)]">
            <div
              className={`h-full transition-all duration-300 ${getBarColor(seatsRatio)}`}
              style={{ width: `${seatsRatio}%` }}
            />
          </div>
        </div>

        {/* Projects Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="font-medium text-[var(--color-ink)]">Projects</span>
            <span className="text-[var(--color-ink-2)] tabular-nums font-mono text-[11px]">
              {projectsLimit >= 1_000_000
                ? `${projectsUsed} (Unlimited)`
                : `${projectsUsed} of ${projectsLimit}`}
            </span>
          </div>
          <div className="w-full h-2 bg-[var(--color-floor-2)] rounded-full overflow-hidden border border-[var(--color-rule)]">
            <div
              className={`h-full transition-all duration-300 ${getBarColor(projectsRatio)}`}
              style={{ width: `${projectsRatio}%` }}
            />
          </div>
        </div>

        {/* Storage: limit only (usage isn't measured, so no bar that would invent a number) */}
        <div className="flex justify-between text-xs">
          <span className="font-medium text-[var(--color-ink)]">Storage</span>
          <span className="text-[var(--color-ink-2)] tabular-nums font-mono text-[11px]">
            limit{" "}
            {storageLimitMb >= 1000 ? `${storageLimitMb / 1000} GB` : `${storageLimitMb} MB`} · usage not tracked yet
          </span>
        </div>
      </div>

      {/* Invoices */}
      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-3)] px-1">
          Invoices
        </h2>
        <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] overflow-hidden shadow-xs">
          {invoices && invoices.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-rule)] bg-[var(--color-floor)] text-[11px] font-medium text-[var(--color-ink-3)] uppercase tracking-wider">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Invoice #</th>
                    <th className="py-2.5 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const formattedDate = new Date(inv.created_at).toLocaleDateString(
                      "en-US",
                      { day: "numeric", month: "short", year: "numeric" }
                    );
                    const amountFormatted = `$${(inv.amount_paid_cents / 100).toFixed(2)}`;

                    return (
                      <tr
                        key={inv.id}
                        className="border-b border-[var(--color-rule)] hover:bg-[var(--color-floor)]"
                      >
                        <td className="py-3 px-4 text-xs text-[var(--color-ink)]">
                          {formattedDate}
                        </td>
                        <td className="py-3 px-4 font-serif text-sm font-semibold text-[var(--color-ink)] tabular-nums">
                          {amountFormatted}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] uppercase font-medium ${
                              inv.status === "paid"
                                ? "text-[var(--status-ok)] bg-emerald-50 border border-emerald-200"
                                : "text-[var(--status-warn)] bg-amber-50 border border-amber-200"
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-[var(--color-ink-2)]">
                          {inv.number || inv.id.slice(0, 10)}
                        </td>
                        <td className="py-3 px-4 text-right text-xs">
                          {inv.hosted_invoice_url || inv.invoice_pdf ? (
                            <a
                              href={inv.hosted_invoice_url || inv.invoice_pdf!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[var(--color-ink)] hover:underline font-medium"
                            >
                              View <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-[var(--color-ink-3)]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-[var(--color-ink-3)]">
              No invoices generated yet.
            </div>
          )}
        </div>
      </div>

      {/* Recent Billing Events (Admins only) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-3)]">
            Recent Billing Events
          </h2>
          <span className="text-[10px] text-[var(--color-ink-3)] uppercase tracking-wider font-mono">
            Admins only · Live ledger
          </span>
        </div>

        <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] overflow-hidden shadow-xs">
          {billingEvents && billingEvents.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-rule)] bg-[var(--color-floor)] text-[11px] font-medium text-[var(--color-ink-3)] uppercase tracking-wider">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-4">Event</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {billingEvents.map((evt) => {
                    const time = new Date(evt.received_at).toLocaleDateString("en-US", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    });

                    return (
                      <tr
                        key={evt.id}
                        className="border-b border-[var(--color-rule)] hover:bg-[var(--color-floor)] text-xs"
                      >
                        <td className="py-2.5 px-4 font-mono text-[11px] text-[var(--color-ink-3)]">
                          {time}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-[var(--color-ink)]">
                          {evt.type}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-[11px] text-[var(--color-ink-2)]">
                          {evt.status}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-[var(--color-ink-3)]">
              No webhook events recorded for this workspace.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
