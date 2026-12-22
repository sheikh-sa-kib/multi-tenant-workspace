-- 0006_invitations.sql
-- Invitations table and claim_seat_check entitlement function

create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email        citext not null,
  role         text not null check (role in ('admin', 'member', 'viewer')),  -- never 'owner'
  token_hash   text not null,
  invited_by   uuid not null references public.profiles(id) on delete restrict,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  accepted_by  uuid references public.profiles(id) on delete set null,
  revoked_at   timestamptz,
  constraint invitation_terminal_state check (
    not (accepted_at is not null and revoked_at is not null)
  )
);

create unique index invitations_token_key on public.invitations (token_hash);
create unique index invitations_one_pending
  on public.invitations (workspace_id, email)
  where accepted_at is null and revoked_at is null;
create index invitations_workspace_idx on public.invitations (workspace_id);

-- Claim seat check helper: locks workspace row to eliminate race conditions
create or replace function public.claim_seat_check(p_workspace uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int;
  v_used  int;
begin
  -- Lock workspace row so two concurrent operations cannot both see a free seat
  select seat_limit into v_limit from public.workspaces where id = p_workspace for update;
  if v_limit is null then
    return jsonb_build_object('ok', false, 'error', 'workspace_not_found');
  end if;

  -- Count non-viewer members
  select count(*) into v_used
    from public.memberships
   where workspace_id = p_workspace and role <> 'viewer';

  -- Pending unexpired invitations count toward the seat limit
  select v_used + count(*) into v_used
    from public.invitations
   where workspace_id = p_workspace
     and accepted_at is null
     and revoked_at is null
     and expires_at > now()
     and role <> 'viewer';

  return jsonb_build_object('ok', v_used < v_limit, 'limit', v_limit, 'used', v_used);
end $$;

revoke execute on function public.claim_seat_check(uuid) from public, anon;
grant  execute on function public.claim_seat_check(uuid) to authenticated, service_role;
