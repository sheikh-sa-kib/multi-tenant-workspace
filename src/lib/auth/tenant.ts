// src/lib/auth/tenant.ts
// The most important 30 lines in the app (TechSpec §5)

import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "./can";

export interface WorkspaceContext {
  id: string;
  slug: string;
  name: string;
  plan: "free" | "team" | "business";
  seal_hue: number;
  subscription_status: string;
  seat_limit: number;
  project_limit: number;
  storage_limit_mb: number;
  stripe_customer_id?: string | null;
}

export interface TenantContext {
  user: {
    id: string;
    email?: string;
  };
  workspace: WorkspaceContext;
  role: Role;
}

export async function requireTenant(slug: string): Promise<TenantContext> {
  const supabase = await createClient(); // user's JWT → RLS applies
  const {
    data: { user },
  } = await supabase.auth.getUser(); // getUser, NOT getSession

  if (!user) {
    redirect(`/sign-in?next=/w/${encodeURIComponent(slug)}`);
  }

  // RLS ensures this query returns a row ONLY if the user is a member of this workspace.
  // We keep WHERE slug = $1 so the planner uses the unique index.
  const { data: ws, error } = await supabase
    .from("workspaces")
    .select(
      "id, slug, name, plan, seal_hue, subscription_status, seat_limit, project_limit, storage_limit_mb, stripe_customer_id, memberships!inner(role)"
    )
    .eq("slug", slug)
    // Only the caller's own membership. RLS shows members every membership of the workspace, so
    // without this filter memberships[0] was whoever joined first (usually the owner) and
    // every member was treated as owner by the app-level RBAC checks.
    .eq("memberships.user_id", user.id)
    .single();

  if (error || !ws || !ws.memberships || (ws.memberships as any[]).length === 0) {
    // 404, never 403. A 403 confirms existence to unauthorized users, which is itself a leak.
    notFound();
  }

  const role = (ws.memberships as any[])[0].role as Role;

  return {
    user: {
      id: user.id,
      email: user.email,
    },
    workspace: {
      id: ws.id,
      slug: ws.slug,
      name: ws.name,
      plan: ws.plan as any,
      seal_hue: ws.seal_hue,
      subscription_status: ws.subscription_status,
      seat_limit: ws.seat_limit,
      project_limit: ws.project_limit,
      storage_limit_mb: ws.storage_limit_mb,
      stripe_customer_id: ws.stripe_customer_id,
    },
    role,
  };
}
