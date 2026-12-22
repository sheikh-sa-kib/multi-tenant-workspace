import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import crypto from "crypto";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!serviceKey) {
  console.error("Missing SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const SEED_USERS = [
  { email: "nadia@acme.test", password: "TestPassword123!", fullName: "Nadia Rahman" },
  { email: "sami@acme.test", password: "TestPassword123!", fullName: "Sami Ahmed" },
  { email: "rafi@contractor.io", password: "TestPassword123!", fullName: "Rafi Chowdhury" },
  { email: "ayesha@acme.test", password: "TestPassword123!", fullName: "Ayesha Karim" },
  { email: "attacker@evil.test", password: "TestPassword123!", fullName: "Attacker Eve" },
  { email: "dev1@acme.test", password: "TestPassword123!", fullName: "Dev One" },
  { email: "dev2@acme.test", password: "TestPassword123!", fullName: "Dev Two" },
  { email: "dev3@acme.test", password: "TestPassword123!", fullName: "Dev Three" },
  { email: "globex_worker@globex.test", password: "TestPassword123!", fullName: "Globex Worker" },
];

async function seed() {
  console.log("=== Starting Quarters Database Seeder (Schema §7) ===");

  // 1. Create or fetch Auth Users via Supabase Admin Auth API
  console.log("\n1. Ensuring Auth Users exist...");
  const userMap: Record<string, string> = {};

  for (const u of SEED_USERS) {
    const { data: listData } = await supabase.auth.admin.listUsers();
    const existing = listData?.users?.find((x) => x.email === u.email);

    if (existing) {
      userMap[u.email] = existing.id;
      console.log(`  - User ${u.email} already exists (${existing.id})`);
    } else {
      const { data: created, error } = await supabase.auth.admin.createUser({
        email: u.email,
        password: u.password,
        email_confirm: true,
        user_metadata: { full_name: u.fullName },
      });
      if (error) {
        console.error(`  - Failed to create ${u.email}:`, error.message);
      } else if (created.user) {
        userMap[u.email] = created.user.id;
        console.log(`  - Created user ${u.email} (${created.user.id})`);
      }
    }

    // Ensure profile row exists
    if (userMap[u.email]) {
      await supabase.from("profiles").upsert({
        id: userMap[u.email],
        email: u.email,
        full_name: u.fullName,
      });
    }
  }

  const nadiaId = userMap["nadia@acme.test"];
  const samiId = userMap["sami@acme.test"];
  const rafiId = userMap["rafi@contractor.io"];
  const ayeshaId = userMap["ayesha@acme.test"];

  // 2. Clean existing seed tenant tables (idempotent seed)
  console.log("\n2. Cleaning existing workspace data for deterministic re-seed...");
  await supabase.from("workspaces").delete().in("slug", ["acme", "globex", "hooli", "initech"]);

  // 3. Insert Workspaces
  console.log("\n3. Creating 4 Workspaces across 4 distinct billing states...");
  const workspacesToInsert = [
    {
      slug: "acme",
      name: "Acme Studio",
      seal_hue: 0, // Slate
      plan: "team",
      subscription_status: "active",
      seat_limit: 10,
      project_limit: 20,
      storage_limit_mb: 5000,
      stripe_customer_id: "cus_acme_test",
      created_by: nadiaId,
    },
    {
      slug: "globex",
      name: "Globex Industries",
      seal_hue: 6, // Indigo
      plan: "free",
      subscription_status: "active",
      seat_limit: 3,
      project_limit: 2,
      storage_limit_mb: 100,
      stripe_customer_id: "cus_globex_test",
      created_by: rafiId,
    },
    {
      slug: "hooli",
      name: "Hooli",
      seal_hue: 8, // Plum
      plan: "team",
      subscription_status: "past_due",
      grace_ends_at: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
      seat_limit: 10,
      project_limit: 20,
      storage_limit_mb: 5000,
      stripe_customer_id: "cus_hooli_test",
      created_by: samiId,
    },
    {
      slug: "initech",
      name: "Initech",
      seal_hue: 11, // Graphite
      plan: "free",
      subscription_status: "canceled",
      seat_limit: 3,
      project_limit: 2,
      storage_limit_mb: 100,
      stripe_customer_id: "cus_initech_test",
      created_by: nadiaId,
    },
  ];

  const { data: insertedWs, error: wsErr } = await supabase
    .from("workspaces")
    .insert(workspacesToInsert)
    .select();

  if (wsErr) {
    console.error("Failed to insert workspaces:", wsErr);
    process.exit(1);
  }

  const wsMap: Record<string, string> = {};
  insertedWs.forEach((w) => {
    wsMap[w.slug] = w.id;
  });

  const acmeId = wsMap["acme"];
  const globexId = wsMap["globex"];
  const hooliId = wsMap["hooli"];
  const initechId = wsMap["initech"];

  // 4. Memberships
  console.log("\n4. Inserting Memberships (Role matrix representation)...");
  const memberships = [
    // Acme Studio (7 of 10 seats: Nadia=owner, Sami=admin, Rafi=member, dev1, dev2, dev3 = members; Ayesha = viewer free)
    { workspace_id: acmeId, user_id: nadiaId, role: "owner" },
    { workspace_id: acmeId, user_id: samiId, role: "admin" },
    { workspace_id: acmeId, user_id: rafiId, role: "member" },
    { workspace_id: acmeId, user_id: ayeshaId, role: "viewer" },
    { workspace_id: acmeId, user_id: userMap["dev1@acme.test"], role: "member" },
    { workspace_id: acmeId, user_id: userMap["dev2@acme.test"], role: "member" },
    { workspace_id: acmeId, user_id: userMap["dev3@acme.test"], role: "member" },

    // Globex Industries (Rafi=owner, globex_worker=member -> 2 of 3 seats)
    { workspace_id: globexId, user_id: rafiId, role: "owner" },
    { workspace_id: globexId, user_id: userMap["globex_worker@globex.test"], role: "member" },

    // Hooli (Sami=owner)
    { workspace_id: hooliId, user_id: samiId, role: "owner" },

    // Initech (Nadia=owner)
    { workspace_id: initechId, user_id: nadiaId, role: "owner" },
  ];

  const { error: memErr } = await supabase.from("memberships").insert(memberships);
  if (memErr) console.error("Error inserting memberships:", memErr);

  // 5. Projects & Tasks
  console.log("\n5. Creating Projects & Tasks...");
  const acmeProjects = [
    { workspace_id: acmeId, name: "Brand Redesign", description: "Design DNA and typography overhaul", created_by: nadiaId },
    { workspace_id: acmeId, name: "Q3 Infrastructure Migration", description: "Postgres 17 + Supabase upgrade", created_by: samiId },
    { workspace_id: acmeId, name: "Client Portal v2", description: "Customer self-service interface", created_by: rafiId },
    { workspace_id: acmeId, name: "Mobile App Audit", description: "WCAG AA accessibility review", created_by: ayeshaId },
    { workspace_id: acmeId, name: "API Documentation", description: "OpenAPI specs and dev portal", created_by: samiId },
    { workspace_id: acmeId, name: "Analytics Pipeline", description: "Clickhouse event warehouse", created_by: nadiaId },
  ];

  const { data: insProjects } = await supabase.from("projects").insert(acmeProjects).select();

  const globexProjects = [
    { workspace_id: globexId, name: "Widget Assembly", description: "Hardware automation line", created_by: rafiId },
    { workspace_id: globexId, name: "Supply Chain Audit", description: "Logistics cost verification", created_by: rafiId },
  ];
  const { data: insGlobexProjects } = await supabase.from("projects").insert(globexProjects).select();

  // Create ~40 tasks in Acme across projects
  const tasksToInsert: any[] = [];
  const statuses = ["todo", "doing", "done"];

  if (insProjects) {
    for (const proj of insProjects) {
      for (let i = 1; i <= 6; i++) {
        tasksToInsert.push({
          workspace_id: acmeId,
          project_id: proj.id,
          title: `${proj.name} - Phase ${i} execution task`,
          status: statuses[i % 3],
          assignee_id: i % 2 === 0 ? samiId : rafiId,
          created_by: nadiaId,
        });
      }
    }
  }

  // Create 8 tasks in Globex
  if (insGlobexProjects) {
    for (const proj of insGlobexProjects) {
      for (let i = 1; i <= 4; i++) {
        tasksToInsert.push({
          workspace_id: globexId,
          project_id: proj.id,
          title: `${proj.name} Item #${i}`,
          status: statuses[i % 3],
          assignee_id: rafiId,
          created_by: rafiId,
        });
      }
    }
  }

  await supabase.from("tasks").insert(tasksToInsert);

  // 6. Invitations (1 pending, 1 expired, 1 revoked, 1 accepted)
  console.log("\n6. Creating Invitations fixtures...");
  const rawToken = "tok_test_seed_token_1234567890";
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  const invitations = [
    {
      workspace_id: acmeId,
      email: "dev@partner.io",
      role: "member",
      token_hash: tokenHash,
      invited_by: nadiaId,
      expires_at: new Date(Date.now() + 5 * 86400 * 1000).toISOString(),
    },
    {
      workspace_id: acmeId,
      email: "old@freelance.org",
      role: "member",
      token_hash: crypto.createHash("sha256").update("expired_token").digest("hex"),
      invited_by: samiId,
      expires_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString(), // Expired
    },
    {
      workspace_id: acmeId,
      email: "temp@agency.co",
      role: "viewer",
      token_hash: crypto.createHash("sha256").update("revoked_token").digest("hex"),
      invited_by: nadiaId,
      expires_at: new Date(Date.now() + 3 * 86400 * 1000).toISOString(),
      revoked_at: new Date().toISOString(),
    },
    {
      workspace_id: acmeId,
      email: "accepted@partner.io",
      role: "member",
      token_hash: crypto.createHash("sha256").update("accepted_token").digest("hex"),
      invited_by: nadiaId,
      expires_at: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
      accepted_at: new Date().toISOString(),
      accepted_by: userMap["dev1@acme.test"],
    },
  ];

  await supabase.from("invitations").insert(invitations);

  // 7. Subscriptions mirror
  console.log("\n7. Creating Subscriptions fixtures...");
  const subscriptions = [
    {
      workspace_id: acmeId,
      stripe_subscription_id: "sub_acme_test_active",
      stripe_customer_id: "cus_acme_test",
      status: "active",
      price_id: "price_team_seed",
      plan_key: "team",
      quantity: 7,
      current_period_start: new Date(Date.now() - 15 * 86400 * 1000).toISOString(),
      current_period_end: new Date(Date.now() + 15 * 86400 * 1000).toISOString(),
      last_event_at: new Date().toISOString(),
      last_event_id: "evt_seed_acme",
    },
    {
      workspace_id: hooliId,
      stripe_subscription_id: "sub_hooli_test_pastdue",
      stripe_customer_id: "cus_hooli_test",
      status: "past_due",
      price_id: "price_team_seed",
      plan_key: "team",
      quantity: 1,
      current_period_start: new Date(Date.now() - 30 * 86400 * 1000).toISOString(),
      current_period_end: new Date(Date.now() - 1 * 86400 * 1000).toISOString(),
      last_event_at: new Date().toISOString(),
      last_event_id: "evt_seed_hooli",
    },
    {
      workspace_id: initechId,
      stripe_subscription_id: "sub_initech_test_canceled",
      stripe_customer_id: "cus_initech_test",
      status: "canceled",
      price_id: "price_free_seed",
      plan_key: "free",
      quantity: 1,
      canceled_at: new Date(Date.now() - 5 * 86400 * 1000).toISOString(),
      last_event_at: new Date().toISOString(),
      last_event_id: "evt_seed_initech",
    },
  ];

  await supabase.from("subscriptions").insert(subscriptions);

  // 8. Invoices
  console.log("\n8. Creating Invoices fixtures...");
  const invoices = [
    {
      id: "in_acme_001",
      workspace_id: acmeId,
      number: "INV-0042",
      status: "paid",
      amount_due_cents: 4900,
      amount_paid_cents: 4900,
      currency: "usd",
      hosted_invoice_url: "https://stripe.com/invoice/test_001",
      created_at: new Date(Date.now() - 60 * 86400 * 1000).toISOString(),
    },
    {
      id: "in_acme_002",
      workspace_id: acmeId,
      number: "INV-0043",
      status: "paid",
      amount_due_cents: 4900,
      amount_paid_cents: 4900,
      currency: "usd",
      hosted_invoice_url: "https://stripe.com/invoice/test_002",
      created_at: new Date(Date.now() - 30 * 86400 * 1000).toISOString(),
    },
    {
      id: "in_acme_003",
      workspace_id: acmeId,
      number: "INV-0044",
      status: "paid",
      amount_due_cents: 4900,
      amount_paid_cents: 4900,
      currency: "usd",
      hosted_invoice_url: "https://stripe.com/invoice/test_003",
      created_at: new Date().toISOString(),
    },
    {
      id: "in_hooli_001",
      workspace_id: hooliId,
      number: "INV-H001",
      status: "open",
      amount_due_cents: 4900,
      amount_paid_cents: 0,
      currency: "usd",
      hosted_invoice_url: "https://stripe.com/invoice/test_hooli",
      created_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    },
  ];

  await supabase.from("invoices").insert(invoices);

  // 9. Stripe Events (Idempotency ledger fixtures)
  console.log("\n9. Creating Stripe Events fixtures...");
  const stripeEvents = [
    {
      id: "evt_1_checkout_completed",
      type: "checkout.session.completed",
      workspace_id: acmeId,
      payload: { object: "event", type: "checkout.session.completed" },
      status: "processed",
      attempts: 1,
      received_at: new Date(Date.now() - 65 * 86400 * 1000).toISOString(),
      processed_at: new Date(Date.now() - 65 * 86400 * 1000).toISOString(),
    },
    {
      id: "evt_2_sub_created",
      type: "customer.subscription.created",
      workspace_id: acmeId,
      payload: { object: "event", type: "customer.subscription.created" },
      status: "processed",
      attempts: 1,
      received_at: new Date(Date.now() - 65 * 86400 * 1000).toISOString(),
      processed_at: new Date(Date.now() - 65 * 86400 * 1000).toISOString(),
    },
    {
      id: "evt_3_invoice_paid",
      type: "invoice.paid",
      workspace_id: acmeId,
      payload: { object: "event", type: "invoice.paid" },
      status: "processed",
      attempts: 1,
      received_at: new Date().toISOString(),
      processed_at: new Date().toISOString(),
    },
    {
      id: "evt_4_hooli_failed",
      type: "invoice.payment_failed",
      workspace_id: hooliId,
      payload: { object: "event", type: "invoice.payment_failed" },
      status: "processed",
      attempts: 1,
      received_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
      processed_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    },
    {
      id: "evt_5_ignored_type",
      type: "radar.early_fraud_warning.created",
      workspace_id: acmeId,
      payload: { object: "event", type: "radar.early_fraud_warning.created" },
      status: "ignored",
      attempts: 1,
      received_at: new Date().toISOString(),
      processed_at: new Date().toISOString(),
    },
  ];

  await supabase.from("stripe_events").insert(stripeEvents);

  // 10. Audit Log fixtures
  console.log("\n10. Creating Audit Log fixtures (~30 entries for describe() testing)...");
  const auditEntries = [
    { workspace_id: acmeId, actor_id: nadiaId, action: "workspace.create", target_type: "workspace", target_id: acmeId },
    { workspace_id: acmeId, actor_id: nadiaId, action: "member.invite", target_type: "invitation", target_id: "dev@partner.io", metadata: { role: "member" } },
    { workspace_id: acmeId, actor_id: nadiaId, action: "member.role.change", target_type: "user", target_id: samiId, metadata: { from: "member", to: "admin" } },
    { workspace_id: acmeId, actor_id: null, actor_kind: "system", action: "billing.subscription.created", target_type: "subscription", metadata: { from: "free", to: "team" } },
    { workspace_id: acmeId, actor_id: rafiId, action: "project.create", target_type: "project", target_id: "Client Portal v2" },
    { workspace_id: acmeId, actor_id: samiId, action: "project.delete", target_type: "project", target_id: "Q3 migration old" },
    { workspace_id: acmeId, actor_id: nadiaId, action: "task.create", target_type: "task", target_id: "Audit setup" },
    { workspace_id: acmeId, actor_id: nadiaId, action: "workspace.ownership.transfer", target_type: "user", target_id: samiId },
    { workspace_id: globexId, actor_id: rafiId, action: "workspace.create", target_type: "workspace", target_id: globexId },
    { workspace_id: hooliId, actor_id: samiId, action: "workspace.create", target_type: "workspace", target_id: hooliId },
    { workspace_id: hooliId, actor_id: null, actor_kind: "system", action: "billing.payment_failed", target_type: "invoice", metadata: { amount: 4900 } },
  ];

  await supabase.from("audit_log").insert(auditEntries);

  console.log("\n=== Seeding Finished Successfully! ===");
  console.log("Credentials for Testing:");
  console.log("  Nadia (Acme Owner):      nadia@acme.test       / TestPassword123!");
  console.log("  Sami (Acme Admin):       sami@acme.test        / TestPassword123!");
  console.log("  Rafi (Acme Member & Globex Owner): rafi@contractor.io / TestPassword123!");
  console.log("  Ayesha (Acme Viewer):    ayesha@acme.test      / TestPassword123!");
  console.log("  Attacker (No Workspaces): attacker@evil.test   / TestPassword123!");
}

seed().catch((err) => {
  console.error("Seeder error:", err);
  process.exit(1);
});
