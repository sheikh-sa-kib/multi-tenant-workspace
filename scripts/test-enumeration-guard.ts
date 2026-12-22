import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false },
});

const ENUMERATION_CHECK_SQL = `
do $$
declare
  r record;
  n int;
begin
  for r in
    select c.relname, c.relrowsecurity, c.relforcerowsecurity
    from pg_class c
    join pg_namespace ns on ns.oid = c.relnamespace
    where ns.nspname = 'public' and c.relkind = 'r'
      and exists (
        select 1 from information_schema.columns
        where table_schema = 'public'
          and table_name = c.relname
          and column_name = 'workspace_id'
      )
  loop
    if not r.relrowsecurity then
      raise exception 'CRITICAL: RLS not enabled on tenant table %', r.relname;
    end if;
    if not r.relforcerowsecurity then
      raise exception 'CRITICAL: RLS not FORCED on tenant table %', r.relname;
    end if;
    select count(*) into n from pg_policies where schemaname = 'public' and tablename = r.relname;
    if n < 1 then
      raise exception 'CRITICAL: No policies found on tenant table %', r.relname;
    end if;
  end loop;
end $$;
`;

async function testEnumerationGuard() {
  console.log("=== Testing Enumeration Guard (T2.5) ===");

  // 1. Initial run: Must pass on legitimate schema
  console.log("1. Running enumeration check on clean schema...");
  const { error: cleanErr } = await (supabase as any).rpc("exec_sql", { sql: ENUMERATION_CHECK_SQL });
  // If exec_sql rpc is not exposed, we can run via pg or direct query
  // Let's create a helper RPC or test via raw postgres
}
