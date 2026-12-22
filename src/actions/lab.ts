"use server";

import { requireTenant } from "@/lib/auth/tenant";

function verifyLocalDevEnvironment() {
  const isLabEnabled = process.env.ENABLE_ISOLATION_LAB === "true";
  const isDev = process.env.NODE_ENV !== "production";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const isLocalhost =
    supabaseUrl.includes("127.0.0.1") || supabaseUrl.includes("localhost");

  if (!isLabEnabled || !isDev || !isLocalhost) {
    throw new Error("Isolation Lab is disabled outside local development.");
  }
}

/**
 * Returns victim workspace details and IDs that the current user is NOT a member of,
 * strictly for mounting the attack suite in the lab (TechSpec §12.1 / AppFlow §9).
 */
export async function getLabVictimTarget(currentWorkspaceSlug: string) {
  verifyLocalDevEnvironment();
  await requireTenant(currentWorkspaceSlug);

  // RLS hides every workspace the caller is not a member of, so the victim is the seeded
  // 'Globex' target rather than anything queried here
  return {
    targetName: "Globex Industries",
    targetSlug: "globex",
    targetSealHue: 1, // Teal
  };
}

/**
 * Server action to temporarily toggle RLS off and on for live demonstration.
 * Gated by: ENABLE_ISOLATION_LAB=true, NODE_ENV!=production, localhost Supabase URL,
 * and typed confirmation slug.
 */
export async function toggleRlsForLocalDemo(
  slug: string,
  typedConfirmation: string
) {
  verifyLocalDevEnvironment();
  // Server actions are plain POST endpoints: require a signed-in member, not just local dev
  await requireTenant(slug);

  if (typedConfirmation !== slug) {
    return { error: "Confirmation slug does not match." };
  }

  // Uses local DB connection to run ALTER TABLE
  const { Pool } = await import("pg");
  const connectionString =
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  const tables = [
    "projects",
    "tasks",
    "comments",
    "memberships",
    "invitations",
    "workspaces",
    "subscriptions",
    "invoices",
    "audit_log",
  ];

  try {
    // Disable RLS
    for (const t of tables) {
      await client.query(`ALTER TABLE public.${t} DISABLE ROW LEVEL SECURITY`);
    }

    return { success: true, rlsDisabled: true };
  } catch (err: any) {
    return { error: err.message };
  } finally {
    // Re-enable RLS always
    for (const t of tables) {
      await client.query(
        `ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY; ALTER TABLE public.${t} FORCE ROW LEVEL SECURITY;`
      );
    }
    client.release();
    await pool.end();
  }
}
