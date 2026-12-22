import React from "react";
import Link from "next/link";
import { requireTenant } from "@/lib/auth/tenant";
import { createClient } from "@/lib/supabase/server";
import { getTenantHue } from "@/components/workspace/Seal";
import { Rail } from "@/components/layout/Rail";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { capabilities } from "@/lib/billing/entitlements";
import { can } from "@/lib/auth/can";
import { AlertTriangle, AlertCircle, ShieldAlert } from "lucide-react";

export default async function TenantLayout(props: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { children } = props;
  const params = await props.params;
  const slug = params.slug;

  // 1. Resolve & validate tenant context (Throws 404 for non-members)
  const { user, workspace, role } = await requireTenant(slug);

  // The lab page 404s outside local development, so only link to it there
  const showLab = process.env.ENABLE_ISOLATION_LAB === "true" && process.env.NODE_ENV !== "production";

  // 2. Fetch all other memberships for the rail switcher
  const supabase = await createClient();
  const { data: userMemberships } = await supabase
    .from("memberships")
    .select("role, workspaces!inner(id, name, slug, seal_hue, plan)")
    .eq("user_id", user.id);

  const otherWorkspaces = (userMemberships || [])
    .filter((m) => (m.workspaces as any)?.slug !== slug)
    .map((m) => {
      const ws = m.workspaces as any;
      return {
        id: ws.id,
        name: ws.name,
        slug: ws.slug,
        seal_hue: ws.seal_hue,
        role: m.role,
        plan: ws.plan,
      };
    });

  // 3. Current tenant styling & limits
  const tenantColor = getTenantHue(workspace.seal_hue);
  const caps = capabilities(workspace.subscription_status);

  // 4. Count current active seats (members + unexpired pending invitations)
  const { count: memberCount } = await supabase
    .from("memberships")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .neq("role", "viewer");

  const usedSeats = memberCount || 1;

  const canViewBilling = can(role, "billing.view");
  const canViewAudit = can(role, "audit.view");
  const canUpdateWorkspace = can(role, "workspace.update");

  return (
    <QueryProvider>
      <div
        className="flex min-h-screen bg-[#FAFBFC]"
        style={
          {
            "--tenant-hue": tenantColor.hex,
            "--tenant-ink": tenantColor.ink,
          } as React.CSSProperties
        }
      >
        {/* Rail Navigation */}
        <Rail
          currentWorkspace={{
            id: workspace.id,
            name: workspace.name,
            slug: workspace.slug,
            seal_hue: workspace.seal_hue,
            plan: workspace.plan,
            role,
          }}
          otherWorkspaces={otherWorkspaces}
          user={user}
        />

        {/* Main Workspace Frame */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* 3px Persistent Tenant Top Rule (Design §3 & §5) */}
          <div
            className="h-[3px] w-full"
            style={{ backgroundColor: tenantColor.hex }}
          />

          {/* Persistent Billing Banner (if applicable) */}
          {caps.bannerType !== "none" && (
            <div
              role={caps.bannerType === "read_only" ? "alert" : "status"}
              className={`w-full py-2.5 px-6 border-b text-xs flex items-center justify-between ${
                caps.bannerType === "read_only" || caps.bannerType === "canceled"
                  ? "bg-red-50 border-[#A3261F]/30 text-[#A3261F]"
                  : "bg-amber-50 border-[#8A5A00]/30 text-[#8A5A00]"
              }`}
            >
              <div className="flex items-center space-x-2">
                {caps.bannerType === "read_only" ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span className="font-medium">{caps.bannerMessage}</span>
              </div>
              {caps.bannerCta && canViewBilling && (
                <Link
                  href={`/w/${slug}/billing`}
                  className="font-semibold underline ml-4 hover:opacity-80"
                >
                  {caps.bannerCta} &rarr;
                </Link>
              )}
            </div>
          )}

          {/* Workspace Chrome Header */}
          <header className="bg-white border-b border-[#DFE3E8] px-8 pt-6 pb-0">
            <div className="max-w-[1120px] mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between pb-4">
                <div>
                  <h1 className="font-serif-institution font-semibold text-2xl text-[#15181B] tracking-tight">
                    {workspace.name}
                  </h1>
                  <div className="text-xs text-[#6E7A85] mt-1 flex items-center space-x-2">
                    <span className="capitalize font-medium text-[#414B54]">{role}</span>
                    <span>&middot;</span>
                    <span className="capitalize">{workspace.plan} Plan</span>
                  </div>
                </div>

                <div className="mt-2 sm:mt-0 text-xs font-mono text-[#6E7A85] tabular-nums">
                  {usedSeats} of {workspace.seat_limit} seats
                </div>
              </div>

              {/* Navigation Tabs */}
              <nav
                aria-label="Workspace Sections"
                className="flex space-x-6 border-t border-[#F1F3F5] text-xs font-medium -mb-px overflow-x-auto"
              >
                <Link
                  href={`/w/${slug}`}
                  className="py-3 border-b-2 border-transparent text-[#414B54] hover:text-[#15181B] hover:border-[#15181B] transition-colors whitespace-nowrap"
                >
                  Overview
                </Link>
                <Link
                  href={`/w/${slug}/projects`}
                  className="py-3 border-b-2 border-transparent text-[#414B54] hover:text-[#15181B] hover:border-[#15181B] transition-colors whitespace-nowrap"
                >
                  Projects
                </Link>
                <Link
                  href={`/w/${slug}/members`}
                  className="py-3 border-b-2 border-transparent text-[#414B54] hover:text-[#15181B] hover:border-[#15181B] transition-colors whitespace-nowrap"
                >
                  People
                </Link>
                {canViewBilling && (
                  <Link
                    href={`/w/${slug}/billing`}
                    className="py-3 border-b-2 border-transparent text-[#414B54] hover:text-[#15181B] hover:border-[#15181B] transition-colors whitespace-nowrap"
                  >
                    Billing
                  </Link>
                )}
                {canViewAudit && (
                  <Link
                    href={`/w/${slug}/audit`}
                    className="py-3 border-b-2 border-transparent text-[#414B54] hover:text-[#15181B] hover:border-[#15181B] transition-colors whitespace-nowrap"
                  >
                    Audit
                  </Link>
                )}
                {canUpdateWorkspace && (
                  <Link
                    href={`/w/${slug}/settings`}
                    className="py-3 border-b-2 border-transparent text-[#414B54] hover:text-[#15181B] hover:border-[#15181B] transition-colors whitespace-nowrap"
                  >
                    Settings
                  </Link>
                )}
                {showLab && (
                  <Link
                    href={`/w/${slug}/lab`}
                    className="py-3 border-b-2 border-transparent text-[#8A5A00] hover:text-[#15181B] hover:border-[#8A5A00] transition-colors flex items-center space-x-1 whitespace-nowrap"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Isolation Lab</span>
                  </Link>
                )}
              </nav>
            </div>
          </header>

          {/* Main Content Pane */}
          <main className="flex-1 max-w-[1120px] w-full mx-auto px-8 py-8">
            {children}
          </main>
        </div>
      </div>
    </QueryProvider>
  );
}
