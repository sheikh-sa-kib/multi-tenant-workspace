import { describe, it, expect, beforeAll } from "vitest";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

describe("RLS Attack Suite (TechSpec §12.1 / Tracker §4)", () => {
  let adminClient: SupabaseClient; // Service role for test setup & ground truth
  let nadiaClient: SupabaseClient; // Acme Owner
  let samiClient: SupabaseClient; // Acme Admin
  let rafiClient: SupabaseClient; // Acme Member & Globex Owner
  let ayeshaClient: SupabaseClient; // Acme Viewer
  let attackerClient: SupabaseClient; // Zero memberships

  let acmeId: string;
  let globexId: string;
  let acmeProjectId: string;
  let globexProjectId: string;
  let globexTaskId: string;

  beforeAll(async () => {
    adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    // 1. Authenticate test clients
    async function getAuthClient(email: string) {
      const c = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
      const { data, error } = await c.auth.signInWithPassword({
        email,
        password: "TestPassword123!",
      });
      if (error || !data.session) throw new Error(`Auth failed for ${email}: ${error?.message}`);
      return c;
    }

    nadiaClient = await getAuthClient("nadia@acme.test");
    samiClient = await getAuthClient("sami@acme.test");
    rafiClient = await getAuthClient("rafi@contractor.io");
    ayeshaClient = await getAuthClient("ayesha@acme.test");
    attackerClient = await getAuthClient("attacker@evil.test");

    // 2. Fetch fixture IDs via admin
    const { data: wsData } = await adminClient.from("workspaces").select("id, slug");
    acmeId = wsData?.find((w) => w.slug === "acme")?.id!;
    globexId = wsData?.find((w) => w.slug === "globex")?.id!;

    const { data: acmeProj } = await adminClient
      .from("projects")
      .select("id")
      .eq("workspace_id", acmeId)
      .limit(1)
      .single();
    acmeProjectId = acmeProj?.id!;

    const { data: globexProj } = await adminClient
      .from("projects")
      .select("id")
      .eq("workspace_id", globexId)
      .limit(1)
      .single();
    globexProjectId = globexProj?.id!;

    const { data: globexTask } = await adminClient
      .from("tasks")
      .select("id")
      .eq("workspace_id", globexId)
      .limit(1)
      .single();
    globexTaskId = globexTask?.id!;
  });

  // A01: select another workspace's project by id -> 0 rows
  it("A01: select another workspace's project by id returns 0 rows", async () => {
    // Nadia (Acme) attempts to read Globex project
    const { data, error } = await nadiaClient
      .from("projects")
      .select("id, name")
      .eq("id", globexProjectId);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A02: select all projects with no filter -> only my workspaces' rows
  it("A02: select all projects with no filter returns only caller's workspaces' rows", async () => {
    const { data } = await nadiaClient.from("projects").select("workspace_id");
    expect(data?.length).toBeGreaterThan(0);
    // Every single row must belong to Nadia's workspaces (Acme or Initech)
    data?.forEach((row) => {
      expect([acmeId]).toContain(row.workspace_id);
    });
  });

  // A03: insert a project with a forged workspace_id -> 42501 / policy violation
  it("A03: insert a project with a forged workspace_id is refused with policy violation", async () => {
    // Nadia attempts to insert a project into Globex
    const { data, error } = await nadiaClient
      .from("projects")
      .insert({ workspace_id: globexId, name: "Pwned Project" })
      .select();

    expect(error).not.toBeNull();
    expect(error?.code).toBe("42501");
  });

  // A04: update a project to move it to another workspace -> permission denied (WITH CHECK)
  it("A04: update a project to move it to another workspace is refused by WITH CHECK", async () => {
    const { data, error } = await nadiaClient
      .from("projects")
      .update({ workspace_id: globexId })
      .eq("id", acmeProjectId)
      .select();

    // RLS WITH CHECK refuses writing a foreign workspace_id
    expect(error !== null || (data && data.length === 0)).toBe(true);
  });

  // A05: delete another workspace's task -> 0 rows
  it("A05: delete another workspace's task affects 0 rows", async () => {
    const { data, error } = await nadiaClient
      .from("tasks")
      .delete()
      .eq("id", globexTaskId)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A06: read memberships of a workspace I am not in -> 0 rows
  it("A06: read memberships of a workspace I am not in returns 0 rows", async () => {
    const { data, error } = await nadiaClient
      .from("memberships")
      .select("id, role")
      .eq("workspace_id", globexId);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A07: read another workspace's invitations (token harvesting) -> 0 rows
  it("A07: read another workspace's invitations returns 0 rows", async () => {
    const { data, error } = await rafiClient
      .from("invitations")
      .select("id, email, token_hash")
      .eq("workspace_id", acmeId);

    // Rafi is member in Acme, invitations are admin only!
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A08: read another workspace's subscription -> 0 rows
  it("A08: read another workspace's subscription returns 0 rows", async () => {
    const { data, error } = await nadiaClient
      .from("subscriptions")
      .select("*")
      .eq("workspace_id", globexId);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A09: join tasks->projects to reach another workspace -> 0 rows
  it("A09: join tasks->projects cannot escape tenant boundary", async () => {
    const { data } = await nadiaClient
      .from("tasks")
      .select("id, title, projects!inner(id, name, workspace_id)")
      .eq("projects.workspace_id", globexId);

    expect(data).toEqual([]);
  });

  // A10: call claim_seat_check with another workspace's id
  it("A10: claim_seat_check handles foreign workspace check", async () => {
    const { data, error } = await attackerClient.rpc("claim_seat_check", {
      p_workspace: acmeId,
    });
    // Non-members get the same answer as for a missing workspace: no seat limit/usage leaks
    expect(error).toBeNull();
    expect(data?.ok).toBe(false);
    expect(data?.limit).toBeUndefined();
  });

  // A11: as a viewer, insert a task -> policy violation
  it("A11: viewer cannot insert a task", async () => {
    const { data, error } = await ayeshaClient
      .from("tasks")
      .insert({
        workspace_id: acmeId,
        project_id: acmeProjectId,
        title: "Viewer unauthorized task",
      })
      .select();

    expect(error).not.toBeNull();
    expect(error?.code).toBe("42501");
  });

  // A12: as a member, delete a project -> 0 rows
  it("A12: regular member cannot delete a project", async () => {
    const { data, error } = await rafiClient
      .from("projects")
      .delete()
      .eq("id", acmeProjectId)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A13: read a workspace after being removed (stale session)
  it("A13: removed member immediately loses read access on next query", async () => {
    // 1. Insert temporary member into Globex
    const { data: tempUser } = await attackerClient.auth.getUser();
    const tempUid = tempUser.user?.id!;

    await adminClient.from("memberships").insert({
      workspace_id: globexId,
      user_id: tempUid,
      role: "member",
    });

    // Verify attacker can now see Globex project
    const { data: seeProj } = await attackerClient
      .from("projects")
      .select("id")
      .eq("workspace_id", globexId);
    expect(seeProj?.length).toBeGreaterThan(0);

    // 2. Remove attacker from Globex
    await adminClient
      .from("memberships")
      .delete()
      .eq("workspace_id", globexId)
      .eq("user_id", tempUid);

    // 3. Immediately query with same JWT -> must return 0 rows
    const { data: noProj } = await attackerClient
      .from("projects")
      .select("id")
      .eq("workspace_id", globexId);
    expect(noProj).toEqual([]);
  });

  // A15: read stripe_events.payload -> column unreachable / service-role only
  it("A15: stripe_events table has no direct access for authenticated users", async () => {
    const { data, error } = await samiClient
      .from("stripe_events")
      .select("payload")
      .eq("workspace_id", acmeId);

    // Revoked from authenticated; must fail or return empty
    expect(error !== null || data?.length === 0).toBe(true);
  });

  // A16: read the audit log of another workspace -> 0 rows
  it("A16: read audit log of another workspace returns 0 rows", async () => {
    const { data, error } = await nadiaClient
      .from("audit_log")
      .select("*")
      .eq("workspace_id", globexId);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A17: update workspaces.seat_limit directly -> permission denied
  it("A17: updating workspace limits directly by member is refused", async () => {
    const { error } = await rafiClient
      .from("workspaces")
      .update({ seat_limit: 999 })
      .eq("id", acmeId)
      .select();

    // Column-level UPDATE is revoked, so Postgres rejects this outright (permission denied)
    expect(error?.code).toBe("42501");
  });

  // A33: the subscription writer is for the webhook (service role) only
  it("A33: a signed-in user cannot call apply_subscription_if_newer", async () => {
    const { error } = await rafiClient.rpc("apply_subscription_if_newer", {
      p_workspace: acmeId,
      p_event_id: "evt_forged",
      p_event_at: new Date().toISOString(),
      p_data: { status: "active", plan_key: "business" },
    });

    expect(error?.code).toBe("42501");
  });

  // A18: update subscriptions.status directly -> no policy -> refused
  it("A18: update subscriptions directly has no write policy", async () => {
    const { data, error } = await nadiaClient
      .from("subscriptions")
      .update({ status: "active" })
      .eq("workspace_id", acmeId)
      .select();

    // No UPDATE policy on subscriptions for authenticated
    expect(error !== null || data?.length === 0).toBe(true);
  });

  // A19: insert a membership into another workspace -> 42501
  it("A19: inserting membership into foreign workspace is refused", async () => {
    const { error } = await nadiaClient.from("memberships").insert({
      workspace_id: globexId,
      user_id: (await nadiaClient.auth.getUser()).data.user?.id,
      role: "admin",
    });

    expect(error).not.toBeNull();
    expect(error?.code).toBe("42501");
  });

  // A20: promote myself to owner -> refused
  it("A20: promoting oneself to owner is refused by policy / one-owner index", async () => {
    const { data, error } = await samiClient
      .from("memberships")
      .update({ role: "owner" })
      .eq("workspace_id", acmeId)
      .eq("user_id", (await samiClient.auth.getUser()).data.user?.id)
      .select();

    expect(error !== null || (data && data.length === 0)).toBe(true);
  });

  // A21: insert a second owner -> unique index violation
  it("A21: insert a second owner violates memberships_one_owner unique index", async () => {
    const { error } = await adminClient.from("memberships").insert({
      workspace_id: acmeId,
      user_id: (await samiClient.auth.getUser()).data.user?.id,
      role: "owner",
    });

    expect(error).not.toBeNull();
    expect(error?.code).toBe("23505"); // unique constraint violation
  });

  // A22: read another workspace's invoices -> 0 rows
  it("A22: read another workspace's invoices returns 0 rows", async () => {
    const { data, error } = await nadiaClient
      .from("invoices")
      .select("*")
      .eq("workspace_id", globexId);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A23: select from stripe_events_public view as non-member -> 0 rows
  it("A23: stripe_events_public view respects security_invoker and returns 0 rows to non-members", async () => {
    const { data, error } = await nadiaClient
      .from("stripe_events_public")
      .select("*")
      .eq("workspace_id", globexId);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A24: read a profile of someone in no shared workspace -> 0 rows
  it("A24: read profile of someone in no shared workspace returns 0 rows", async () => {
    const attackerUid = (await attackerClient.auth.getUser()).data.user?.id;
    const { data } = await nadiaClient
      .from("profiles")
      .select("id, email, full_name")
      .eq("id", attackerUid);

    expect(data).toEqual([]);
  });

  // A25: soft-delete another workspace -> 0 rows
  it("A25: soft-deleting another workspace is refused", async () => {
    const { data } = await nadiaClient
      .from("workspaces")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", globexId)
      .select();

    expect(data).toEqual([]);
  });

  // A26: insert an audit entry into another workspace -> 42501
  it("A26: insert audit entry into another workspace is refused", async () => {
    const { error } = await nadiaClient.from("audit_log").insert({
      workspace_id: globexId,
      action: "fake.action",
      target_type: "workspace",
    });

    expect(error).not.toBeNull();
    expect(error?.code).toBe("42501");
  });

  // A27: update an audit entry (any workspace) -> refused (append-only)
  it("A27: update audit entry is refused (append-only)", async () => {
    const { data, error } = await nadiaClient
      .from("audit_log")
      .update({ action: "tampered.action" })
      .eq("workspace_id", acmeId)
      .select();

    expect(error !== null || data?.length === 0).toBe(true);
  });

  // A28: delete an audit entry -> refused (append-only)
  it("A28: delete audit entry is refused (append-only)", async () => {
    const { data, error } = await nadiaClient
      .from("audit_log")
      .delete()
      .eq("workspace_id", acmeId)
      .select();

    expect(error !== null || data?.length === 0).toBe(true);
  });

  // A29: insert a task whose workspace != its project's -> trigger raises
  it("A29: insert task with mismatched project workspace raises consistency trigger exception", async () => {
    const { error } = await adminClient.from("tasks").insert({
      workspace_id: globexId,
      project_id: acmeProjectId, // Belongs to Acme!
      title: "Cross tenant task trigger test",
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("task workspace_id must match its project");
  });

  // A30: read workspace by slug I am not a member of -> 0 rows
  it("A30: read workspace by slug I am not a member of returns 0 rows", async () => {
    const { data, error } = await nadiaClient
      .from("workspaces")
      .select("id, name, slug")
      .eq("slug", "globex");

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // A31: an admin rewrites billing columns on their own workspace -> column grant refuses it
  it("A31: admin cannot upgrade plan or limits without paying", async () => {
    const { error } = await samiClient
      .from("workspaces")
      .update({ plan: "business", seat_limit: 9999, subscription_status: "active" })
      .eq("id", acmeId);

    expect(error).not.toBeNull();
  });

  // A32: an admin demotes the owner (to then take ownership) -> refused, owner unchanged
  it("A32: admin cannot demote or remove the owner", async () => {
    const nadiaId = (await nadiaClient.auth.getUser()).data.user?.id;
    await samiClient.from("memberships").update({ role: "admin" }).eq("workspace_id", acmeId).eq("user_id", nadiaId);
    await samiClient.from("memberships").delete().eq("workspace_id", acmeId).eq("user_id", nadiaId);

    const { data } = await adminClient
      .from("memberships")
      .select("role")
      .eq("workspace_id", acmeId)
      .eq("user_id", nadiaId)
      .single();
    expect(data?.role).toBe("owner");
  });

  // A33: a member forges an audit entry as someone else / as Stripe -> refused
  it("A33: audit entries cannot be forged", async () => {
    const nadiaId = (await nadiaClient.auth.getUser()).data.user?.id;
    const { error } = await ayeshaClient.from("audit_log").insert({
      workspace_id: acmeId,
      actor_id: nadiaId,
      actor_kind: "system",
      action: "billing.subscription.updated",
    });

    expect(error).not.toBeNull();
  });

  // A34: audit rows carry real names, but never a caller-chosen one or an outsider's
  it("A34: audit names are stamped by the database and stay inside the workspace", async () => {
    const attackerId = (await attackerClient.auth.getUser()).data.user!.id;
    const nadiaId = (await nadiaClient.auth.getUser()).data.user!.id;
    const { data: me } = await adminClient.from("profiles").select("full_name").eq("id", attackerId).single();
    const { data: ws, error } = await attackerClient.rpc("create_workspace", {
      p_name: "Audit Names",
      p_slug: `audit-names-${Date.now()}`,
    });
    expect(error).toBeNull();

    try {
      await attackerClient.from("audit_log").insert({
        workspace_id: ws.id,
        action: "member.remove",
        target_type: "user",
        target_id: nadiaId, // not a member here
        metadata: { actor_name: "Forged Name" },
      });
      const { data: rows } = await attackerClient
        .from("audit_log")
        .select("action, metadata")
        .eq("workspace_id", ws.id)
        .order("id");

      expect(rows?.[0].metadata).toMatchObject({ actor_name: me!.full_name, name: "Audit Names" });
      expect(rows?.[1].metadata).toEqual({ actor_name: me!.full_name });
    } finally {
      await adminClient.from("workspaces").delete().eq("id", ws.id);
    }
  });
});
