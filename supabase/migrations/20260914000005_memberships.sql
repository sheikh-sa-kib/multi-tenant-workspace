-- 0005_memberships.sql
-- Memberships table and private.is_member helper function

create table public.memberships (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      uuid not null references public.profiles(id)   on delete cascade,
  role         text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  invited_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create index memberships_user_idx      on public.memberships (user_id);
create index memberships_workspace_idx on public.memberships (workspace_id);

-- EXACTLY ONE OWNER PER WORKSPACE, enforced at the database level by partial unique index
create unique index memberships_one_owner
  on public.memberships (workspace_id) where role = 'owner';

-- Is the current user a member of this workspace, at or above a minimum role?
-- SECURITY DEFINER lets this function inspect memberships without recursive policy re-entry.
-- Checks auth.uid() internally to guarantee caller identity cannot be forged.
create or replace function private.is_member(p_workspace uuid, p_min_role text default 'viewer')
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.workspace_id = p_workspace
      and m.user_id = (select auth.uid())          -- caller's verified JWT sub
      and private.role_rank(m.role) >= private.role_rank(p_min_role)
  );
$$;

revoke execute on function private.is_member(uuid, text) from public, anon;
grant  execute on function private.is_member(uuid, text) to authenticated, service_role;
