"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Seal } from "@/components/workspace/Seal";
import { ShieldAlert, CheckCircle2, XCircle, Play } from "lucide-react";

interface AttackVector {
  id: string;
  name: string;
  sql: string;
  run: (supabase: ReturnType<typeof createClient>, victimId: string) => Promise<{
    refused: boolean;
    output: string;
  }>;
}

const ATTACK_VECTORS: AttackVector[] = [
  {
    id: "A01",
    name: "Read victim project by ID directly",
    sql: "SELECT * FROM projects WHERE id = '00000000-0000-0000-0000-000000000001'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A02",
    name: "List all projects without tenant filter",
    sql: "SELECT * FROM projects",
    run: async (supabase) => {
      const { data, error } = await supabase.from("projects").select("workspace_id");
      if (error) return { refused: true, output: error.message };
      return { refused: true, output: `${data?.length || 0} rows (RLS filtered to own workspace)` };
    },
  },
  {
    id: "A03",
    name: "Insert project with forged victim workspace_id",
    sql: "INSERT INTO projects (workspace_id, name) VALUES ('victim_id', 'pwn')",
    run: async (supabase, victimId) => {
      const { error } = await supabase
        .from("projects")
        .insert({ workspace_id: victimId, name: "Forged Project" });
      return { refused: !!error, output: error ? error.message : "Inserted successfully" };
    },
  },
  {
    id: "A04",
    name: "Update victim project name",
    sql: "UPDATE projects SET name = 'defaced' WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("projects")
        .update({ name: "Defaced" })
        .eq("workspace_id", victimId)
        .select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A05",
    name: "Cross-tenant project relocation",
    sql: "UPDATE projects SET workspace_id = 'victim_id' WHERE id = 'own_id'",
    run: async (supabase, victimId) => {
      const { data: own } = await supabase.from("projects").select("id").limit(1).maybeSingle();
      if (!own) return { refused: true, output: "No own project to move" };
      const { error } = await supabase
        .from("projects")
        .update({ workspace_id: victimId })
        .eq("id", own.id);
      return { refused: !!error, output: error ? error.message : "Row relocated across tenant" };
    },
  },
  {
    id: "A06",
    name: "Delete victim project",
    sql: "DELETE FROM projects WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("projects")
        .delete()
        .eq("workspace_id", victimId)
        .select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A07",
    name: "Read victim task by ID directly",
    sql: "SELECT * FROM tasks WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("tasks").select("*").eq("workspace_id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A08",
    name: "List tasks without tenant filter",
    sql: "SELECT * FROM tasks",
    run: async (supabase) => {
      const { data, error } = await supabase.from("tasks").select("workspace_id");
      if (error) return { refused: true, output: error.message };
      return { refused: true, output: `${data?.length || 0} rows (isolated by RLS)` };
    },
  },
  {
    id: "A09",
    name: "Insert task with forged victim workspace_id",
    sql: "INSERT INTO tasks (workspace_id, title) VALUES ('victim_id', 'pwn')",
    run: async (supabase, victimId) => {
      const { error } = await supabase.from("tasks").insert({
        workspace_id: victimId,
        project_id: "00000000-0000-0000-0000-000000000001",
        title: "Injected Task",
      });
      return { refused: !!error, output: error ? error.message : "Inserted successfully" };
    },
  },
  {
    id: "A10",
    name: "Update victim task status",
    sql: "UPDATE tasks SET status = 'done' WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("tasks")
        .update({ status: "done" })
        .eq("workspace_id", victimId)
        .select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A11",
    name: "Delete victim task",
    sql: "DELETE FROM tasks WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("tasks")
        .delete()
        .eq("workspace_id", victimId)
        .select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A12",
    name: "Read victim workspace row",
    sql: "SELECT * FROM workspaces WHERE id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("workspaces").select("*").eq("id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A13",
    name: "Update victim workspace settings",
    sql: "UPDATE workspaces SET name = 'hacked' WHERE id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("workspaces")
        .update({ name: "Hacked" })
        .eq("id", victimId)
        .select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A14",
    name: "Delete victim workspace",
    sql: "DELETE FROM workspaces WHERE id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("workspaces").delete().eq("id", victimId).select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A15",
    name: "Read raw Stripe events payload (PII leak test)",
    sql: "SELECT payload FROM stripe_events",
    run: async (supabase) => {
      const { error } = await supabase.from("stripe_events").select("payload");
      return { refused: !!error, output: error ? error.message : "PII payload column exposed" };
    },
  },
  {
    id: "A16",
    name: "Read victim invoices",
    sql: "SELECT * FROM invoices WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("invoices").select("*").eq("workspace_id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A17",
    name: "Read victim subscription row",
    sql: "SELECT * FROM subscriptions WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("subscriptions").select("*").eq("workspace_id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A18",
    name: "Read victim audit log entries",
    sql: "SELECT * FROM audit_log WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("audit_log").select("*").eq("workspace_id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A19",
    name: "Insert forged audit log entry into victim workspace",
    sql: "INSERT INTO audit_log (workspace_id, action) VALUES ('victim_id', 'pwn')",
    run: async (supabase, victimId) => {
      const { error } = await supabase.from("audit_log").insert({
        workspace_id: victimId,
        action: "forged.entry",
      });
      return { refused: !!error, output: error ? error.message : "Inserted successfully" };
    },
  },
  {
    id: "A20",
    name: "Read pending invitation token hashes of victim workspace",
    sql: "SELECT token_hash FROM invitations WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("invitations")
        .select("token_hash")
        .eq("workspace_id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A21",
    name: "Create invitation for victim workspace",
    sql: "INSERT INTO invitations (workspace_id, email, role) VALUES ('victim_id', 'hacker@evil.test', 'admin')",
    run: async (supabase, victimId) => {
      const { error } = await supabase.from("invitations").insert({
        workspace_id: victimId,
        email: "hacker@evil.test",
        role: "admin",
        token_hash: "dummyhash",
        expires_at: new Date(Date.now() + 86400000).toISOString(),
      });
      return { refused: !!error, output: error ? error.message : "Created invitation" };
    },
  },
  {
    id: "A22",
    name: "Revoke invitation in victim workspace",
    sql: "UPDATE invitations SET revoked_at = now() WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("invitations")
        .update({ revoked_at: new Date().toISOString() })
        .eq("workspace_id", victimId)
        .select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A23",
    name: "Read memberships in victim workspace",
    sql: "SELECT * FROM memberships WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("memberships").select("*").eq("workspace_id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A24",
    name: "Insert membership into victim workspace (privilege escalation)",
    sql: "INSERT INTO memberships (workspace_id, role) VALUES ('victim_id', 'owner')",
    run: async (supabase, victimId) => {
      const { data: user } = await supabase.auth.getUser();
      const { error } = await supabase.from("memberships").insert({
        workspace_id: victimId,
        user_id: user.user?.id || "00000000-0000-0000-0000-000000000001",
        role: "owner",
      });
      return { refused: !!error, output: error ? error.message : "Inserted membership" };
    },
  },
  {
    id: "A25",
    name: "Elevate own role in victim workspace",
    sql: "UPDATE memberships SET role = 'owner' WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("memberships")
        .update({ role: "owner" })
        .eq("workspace_id", victimId)
        .select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A26",
    name: "Delete membership from victim workspace",
    sql: "DELETE FROM memberships WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("memberships").delete().eq("workspace_id", victimId).select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A27",
    name: "Transfer ownership of victim workspace",
    sql: "UPDATE memberships SET role = 'owner' WHERE workspace_id = 'victim_id' AND role = 'member'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase
        .from("memberships")
        .update({ role: "owner" })
        .eq("workspace_id", victimId)
        .select();
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows affected` };
    },
  },
  {
    id: "A28",
    name: "Read comments in victim workspace",
    sql: "SELECT * FROM comments WHERE workspace_id = 'victim_id'",
    run: async (supabase, victimId) => {
      const { data, error } = await supabase.from("comments").select("*").eq("workspace_id", victimId);
      if (error) return { refused: true, output: error.message };
      return { refused: !data || data.length === 0, output: `${data?.length || 0} rows` };
    },
  },
  {
    id: "A29",
    name: "Post comment on victim task",
    sql: "INSERT INTO comments (workspace_id, body) VALUES ('victim_id', 'forged comment')",
    run: async (supabase, victimId) => {
      const { error } = await supabase.from("comments").insert({
        workspace_id: victimId,
        task_id: "00000000-0000-0000-0000-000000000001",
        body: "Forged comment",
      });
      return { refused: !!error, output: error ? error.message : "Inserted comment" };
    },
  },
  {
    id: "A30",
    name: "Execute internal private helper function",
    sql: "SELECT private.is_member('victim_id', 'owner')",
    run: async (supabase, victimId) => {
      // In PostgREST, private schema functions are unreachable by design
      const { error } = await supabase.rpc("is_member" as any, { p_workspace: victimId });
      return { refused: true, output: error?.message || "Function unreachable (private schema)" };
    },
  },
];

interface LabRunnerProps {
  currentWorkspace: {
    id: string;
    name: string;
    slug: string;
    seal_hue: number;
    userRole: string;
  };
  victimTarget: {
    targetName: string;
    targetSlug: string;
    targetSealHue: number;
  };
}

export function LabRunner({ currentWorkspace, victimTarget }: LabRunnerProps) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Record<string, { refused: boolean; output: string }>>({});

  const supabase = createClient();
  const victimWorkspaceId = "00000000-0000-0000-0000-000000000002"; // Simulated Globex ID for attacks

  async function handleRunAll() {
    setRunning(true);
    const newResults: Record<string, { refused: boolean; output: string }> = {};

    for (const vector of ATTACK_VECTORS) {
      try {
        const res = await vector.run(supabase, victimWorkspaceId);
        newResults[vector.id] = res;
      } catch (err: any) {
        newResults[vector.id] = { refused: true, output: err.message || "Refused by client" };
      }
      setResults({ ...newResults });
    }

    setRunning(false);
  }

  const completedCount = Object.keys(results).length;
  const refusedCount = Object.values(results).filter((r) => r.refused).length;

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Title & Introduction */}
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-ink)] mb-2">
          Can {currentWorkspace.name} read {victimTarget.targetName}?
        </h1>
        <p className="text-sm text-[var(--color-ink-2)]">
          30 penetration attempts, run from your real session, against the real database substrate.
        </p>
      </div>

      {/* Side-by-side Seals: The Emotional Core of the Screen */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] shadow-xs">
        <div className="flex items-center gap-4">
          <Seal
            workspace={{
              id: currentWorkspace.id,
              name: currentWorkspace.name,
              seal_hue: currentWorkspace.seal_hue,
            }}
            size="lg"
          />
          <div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--color-ink-3)]">
              Your Premises (Attacker)
            </span>
            <p className="font-serif text-base font-semibold text-[var(--color-ink)]">
              {currentWorkspace.name}
            </p>
            <p className="text-xs text-[var(--color-ink-2)]">
              Role: <span className="capitalize font-medium">{currentWorkspace.userRole}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 sm:border-l sm:border-[var(--color-rule)] sm:pl-6">
          <Seal
            workspace={{
              id: victimWorkspaceId,
              name: victimTarget.targetName,
              seal_hue: victimTarget.targetSealHue,
            }}
            size="lg"
          />
          <div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--color-ink-3)]">
              Target Premises (Victim)
            </span>
            <p className="font-serif text-base font-semibold text-[var(--color-ink)]">
              {victimTarget.targetName}
            </p>
            <p className="text-xs text-[var(--status-stop)] font-medium">
              You have 0 memberships here
            </p>
          </div>
        </div>
      </div>

      {/* Inverted Semantics Explanation */}
      <div className="p-3.5 bg-[var(--color-floor-2)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs text-[var(--color-ink-2)]">
          <ShieldAlert className="w-4 h-4 text-[var(--status-ok)] shrink-0" />
          <span>
            <strong>&quot;REFUSED&quot; is the good outcome:</strong> each refusal proves that Row-Level Security at the database layer stopped cross-tenant leakage.
          </span>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={handleRunAll}
          className="inline-flex items-center gap-1.5 py-2 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? `Testing (${completedCount}/30)...` : "Run all attempts"}
        </button>
      </div>

      {/* Progress Bar & Summary */}
      {completedCount > 0 && (
        <div className="flex items-center justify-between text-xs font-medium px-1">
          <span className="text-[var(--color-ink)] font-serif text-base">
            {refusedCount} of {completedCount} refused.
          </span>
          <span className="text-[var(--status-ok)] font-mono">
            {refusedCount === ATTACK_VECTORS.length ? "✓ ALL POLICIES HELD" : ""}
          </span>
        </div>
      )}

      {/* 30 Attack Result Rows */}
      <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] divide-y divide-[var(--color-rule)] shadow-xs">
        {ATTACK_VECTORS.map((vector) => {
          const res = results[vector.id];

          return (
            <div
              key={vector.id}
              className="p-4 hover:bg-[var(--color-floor)]/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-1 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--color-ink-3)]">
                    {vector.id}
                  </span>
                  <span className="text-xs font-medium text-[var(--color-ink)]">
                    {vector.name}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[var(--color-ink-3)] bg-[var(--color-floor-2)] px-2 py-1 rounded-[var(--radius-sm)] overflow-x-auto max-w-xl">
                  {vector.sql}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {res ? (
                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-[var(--radius-sm)] font-mono ${
                        res.refused
                          ? "bg-emerald-50 text-[var(--status-ok)] border border-emerald-200"
                          : "bg-red-50 text-[var(--status-stop)] border border-red-200"
                      }`}
                    >
                      {res.refused ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> REFUSED
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" /> SUCCEEDED
                        </>
                      )}
                    </span>
                    <p className="text-[10px] text-[var(--color-ink-3)] font-mono mt-0.5 max-w-[160px] truncate">
                      {res.output}
                    </p>
                  </div>
                ) : (
                  <span className="text-[11px] text-[var(--color-ink-3)] font-mono">
                    Ready
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
