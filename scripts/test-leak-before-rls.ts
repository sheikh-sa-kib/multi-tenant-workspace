import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function demonstrateLeak() {
  console.log("=== PHASE 1 PROOF: Data Leaks Before RLS is Enabled ===");

  // 1. Sign in as attacker@evil.test (who belongs to NO workspaces)
  const client = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
  const { data: authData, error: authErr } = await client.auth.signInWithPassword({
    email: "attacker@evil.test",
    password: "TestPassword123!",
  });

  if (authErr || !authData.session) {
    console.error("Auth failed:", authErr);
    process.exit(1);
  }

  console.log(`Authenticated as: ${authData.user.email} (UUID: ${authData.user.id})`);
  console.log("Attacker belongs to zero workspaces.");

  // 2. Attacker runs query to select ALL projects across all tenants
  console.log("\nAttempting: SELECT * FROM projects;");
  const { data: projects, error: projErr } = await client
    .from("projects")
    .select("id, name, workspace_id, workspaces(name, slug)");

  if (projErr) {
    console.error("Query failed:", projErr);
  } else {
    console.log(`\nLEAK CONFIRMED! Attacker was able to read ${projects.length} private projects:`);
    projects.slice(0, 8).forEach((p: any) => {
      console.log(` - Project: "${p.name}" belonging to Tenant: "${p.workspaces?.name}" (${p.workspaces?.slug})`);
    });
  }

  // 3. Attacker reads audit log across all tenants
  console.log("\nAttempting: SELECT * FROM audit_log;");
  const { data: audit, error: auditErr } = await client
    .from("audit_log")
    .select("id, action, target_type, target_id, workspace_id");

  if (!auditErr && audit) {
    console.log(`LEAK CONFIRMED! Attacker was able to read ${audit.length} tenant audit log entries!`);
  }
}

demonstrateLeak().catch(console.error);
