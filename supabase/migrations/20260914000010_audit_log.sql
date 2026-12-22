-- 0010_audit_log.sql
-- Audit log table and atomic create_workspace function

create table public.audit_log (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id     uuid references public.profiles(id) on delete set null,
  actor_kind   text not null default 'user' check (actor_kind in ('user', 'system')),
  action       text not null,
  target_type  text,
  target_id    text,
  metadata     jsonb not null default '{}'::jsonb,
  occurred_at  timestamptz not null default now()
);

create index audit_log_workspace_idx on public.audit_log (workspace_id, occurred_at desc);
create index audit_log_actor_idx     on public.audit_log (workspace_id, actor_id, occurred_at desc);

-- Atomic workspace creation: creates workspace + owner membership + audit log entry
-- This ensures ownerless workspaces can never exist.
create or replace function public.create_workspace(p_name text, p_slug text)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ws  public.workspaces;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  insert into public.workspaces (
    slug, name, seal_hue, created_by, plan,
    seat_limit, project_limit, storage_limit_mb
  )
  select
    p_slug,
    p_name,
    (abs(hashtext(p_slug)) % 12)::smallint,
    v_uid,
    'free',
    p.seat_limit,
    p.project_limit,
    p.storage_limit_mb
  from public.plans p
  where p.key = 'free'
  returning * into v_ws;

  insert into public.memberships (workspace_id, user_id, role)
  values (v_ws.id, v_uid, 'owner');

  insert into public.audit_log (workspace_id, actor_id, action, target_type, target_id)
  values (v_ws.id, v_uid, 'workspace.create', 'workspace', v_ws.id::text);

  return v_ws;
end $$;

revoke execute on function public.create_workspace(text, text) from public, anon;
grant  execute on function public.create_workspace(text, text) to authenticated;
