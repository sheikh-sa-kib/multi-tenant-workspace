-- 20260914000011_assert_rls_and_policies.sql
-- Enables and FORCES Row Level Security on all tenant tables,
-- defines strict per-command policies using (select private.is_member(...)),
-- and executes the automated enumeration verification block.

-- ============================================================================
-- 1. profiles
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.profiles force  row level security;

create policy profiles_select_self on public.profiles
  for select to authenticated using ( id = (select auth.uid()) );

create policy profiles_select_comember on public.profiles
  for select to authenticated
  using ( exists (
    select 1 from public.memberships m1
    join public.memberships m2 on m2.workspace_id = m1.workspace_id
    where m1.user_id = (select auth.uid()) and m2.user_id = profiles.id
  ) );

create policy profiles_update_self on public.profiles
  for update to authenticated
  using ( id = (select auth.uid()) )
  with check ( id = (select auth.uid()) );

-- ============================================================================
-- 2. plans (global reference)
-- ============================================================================
alter table public.plans enable row level security;
create policy plans_read on public.plans
  for select to authenticated using ( true );

-- ============================================================================
-- 3. workspaces
-- ============================================================================
alter table public.workspaces enable row level security;
alter table public.workspaces force  row level security;

create policy workspaces_select on public.workspaces
  for select to authenticated
  using ( (select private.is_member(id, 'viewer')) );

create policy workspaces_update on public.workspaces
  for update to authenticated
  using      ( (select private.is_member(id, 'admin')) )
  with check ( (select private.is_member(id, 'admin')) );

-- No INSERT policy for authenticated: workspaces are created atomically via create_workspace()
-- No DELETE policy for authenticated: deletion is a soft delete via the update policy

-- ============================================================================
-- 4. memberships
-- ============================================================================
alter table public.memberships enable row level security;
alter table public.memberships force  row level security;

-- NOTE: This policy does not recurse because private.is_member is SECURITY DEFINER.
create policy memberships_select on public.memberships
  for select to authenticated
  using ( user_id = (select auth.uid()) or (select private.is_member(workspace_id, 'viewer')) );

create policy memberships_insert on public.memberships
  for insert to authenticated
  with check ( (select private.is_member(workspace_id, 'admin')) );

create policy memberships_update on public.memberships
  for update to authenticated
  using      ( (select private.is_member(workspace_id, 'admin')) )
  with check ( (select private.is_member(workspace_id, 'admin')) );

create policy memberships_delete on public.memberships
  for delete to authenticated
  using ( user_id = (select auth.uid()) or (select private.is_member(workspace_id, 'admin')) );

-- ============================================================================
-- 5. invitations
-- ============================================================================
alter table public.invitations enable row level security;
alter table public.invitations force  row level security;

create policy invitations_select on public.invitations
  for select to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) );

create policy invitations_insert on public.invitations
  for insert to authenticated
  with check ( (select private.is_member(workspace_id, 'admin')) );

create policy invitations_update on public.invitations
  for update to authenticated
  using      ( (select private.is_member(workspace_id, 'admin')) )
  with check ( (select private.is_member(workspace_id, 'admin')) );

create policy invitations_delete on public.invitations
  for delete to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) );

-- ============================================================================
-- 6. projects
-- ============================================================================
alter table public.projects enable row level security;
alter table public.projects force  row level security;

create policy projects_select on public.projects
  for select to authenticated
  using ( (select private.is_member(workspace_id, 'viewer')) );

create policy projects_insert on public.projects
  for insert to authenticated
  with check ( (select private.is_member(workspace_id, 'member')) );

-- USING filters visibility; WITH CHECK constrains writing so rows cannot be moved across workspaces
create policy projects_update on public.projects
  for update to authenticated
  using (
    (select private.is_member(workspace_id, 'admin'))
    or ((select private.is_member(workspace_id, 'member')) and created_by = (select auth.uid()))
  )
  with check (
    (select private.is_member(workspace_id, 'admin'))
    or ((select private.is_member(workspace_id, 'member')) and created_by = (select auth.uid()))
  );

create policy projects_delete on public.projects
  for delete to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) );

-- ============================================================================
-- 7. tasks
-- ============================================================================
alter table public.tasks enable row level security;
alter table public.tasks force  row level security;

create policy tasks_select on public.tasks
  for select to authenticated
  using ( (select private.is_member(workspace_id, 'viewer')) );

create policy tasks_insert on public.tasks
  for insert to authenticated
  with check ( (select private.is_member(workspace_id, 'member')) );

create policy tasks_update on public.tasks
  for update to authenticated
  using (
    (select private.is_member(workspace_id, 'admin'))
    or ((select private.is_member(workspace_id, 'member')) and (created_by = (select auth.uid()) or assignee_id = (select auth.uid())))
  )
  with check (
    (select private.is_member(workspace_id, 'admin'))
    or ((select private.is_member(workspace_id, 'member')) and (created_by = (select auth.uid()) or assignee_id = (select auth.uid())))
  );

create policy tasks_delete on public.tasks
  for delete to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) );

-- ============================================================================
-- 8. comments
-- ============================================================================
alter table public.comments enable row level security;
alter table public.comments force  row level security;

create policy comments_select on public.comments
  for select to authenticated
  using ( (select private.is_member(workspace_id, 'viewer')) );

create policy comments_insert on public.comments
  for insert to authenticated
  with check ( (select private.is_member(workspace_id, 'member')) );

create policy comments_update on public.comments
  for update to authenticated
  using ( author_id = (select auth.uid()) )
  with check ( author_id = (select auth.uid()) );

create policy comments_delete on public.comments
  for delete to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) or author_id = (select auth.uid()) );

-- ============================================================================
-- 9. subscriptions (Stripe mirror - write restricted to service-role)
-- ============================================================================
alter table public.subscriptions enable row level security;
alter table public.subscriptions force  row level security;

create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) );

-- ============================================================================
-- 10. stripe_events & invoices
-- ============================================================================
alter table public.stripe_events enable row level security;
alter table public.stripe_events force  row level security;

-- Authenticated users access stripe_events via non-sensitive columns only; payload contains PII and is unreachable
revoke all on public.stripe_events from authenticated, anon, public;
grant select (id, type, workspace_id, status, attempts, received_at, processed_at)
  on public.stripe_events to authenticated;

create policy stripe_events_select on public.stripe_events
  for select to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) );

alter table public.invoices enable row level security;
alter table public.invoices force  row level security;

create policy invoices_select on public.invoices
  for select to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) );

-- ============================================================================
-- 11. audit_log (append-only by omission of update and delete policies)
-- ============================================================================
alter table public.audit_log enable row level security;
alter table public.audit_log force  row level security;

create policy audit_log_select on public.audit_log
  for select to authenticated
  using ( (select private.is_member(workspace_id, 'admin')) );

create policy audit_log_insert on public.audit_log
  for insert to authenticated
  with check ( (select private.is_member(workspace_id, 'viewer')) );

-- ============================================================================
-- 12. Enumeration Guard Verification (Schema §6 / T2.1)
-- ============================================================================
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
