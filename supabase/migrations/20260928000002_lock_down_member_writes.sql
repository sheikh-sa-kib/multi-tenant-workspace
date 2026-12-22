-- 20260928000002_lock_down_member_writes.sql
-- Supabase grants `authenticated` every privilege on public tables, so RLS alone decided these
-- writes, and several policies allowed more than the app ever does. Each attack below was
-- reproduced against migrations 0001-0011 as a real authenticated user:
--  1. workspaces_update let any admin rewrite plan, seat/project/storage limits and
--     subscription_status: a free upgrade to Business. Billing columns are the Stripe
--     webhook's (service role); users may write only what the settings and delete actions write.
--  2. memberships_update/_delete let an admin demote or remove the owner and then promote
--     themselves: an ownership takeover. The owner row and the owner role now change only
--     through transfer_ownership(), called by the owner, which does both updates atomically
--     (the app used to do them as two separate requests, able to leave the workspace ownerless).
--  3. audit_log_insert let any member (even a viewer) write rows as any actor, including
--     actor_kind 'system'. User rows are pinned to the caller. actor_id also defaults to
--     auth.uid() now: the app's inserts never set it, so every user entry had a NULL actor.
--  4. comments_update let an author rewrite workspace_id/task_id, moving a comment into
--     another tenant's workspace. Only the body is editable.

-- 1. Billing columns: service role only
revoke update on public.workspaces from authenticated;
grant update (name, seal_hue, updated_at, deleted_at) on public.workspaces to authenticated;

-- 2. Owner row / owner role only via transfer_ownership()
revoke update on public.memberships from authenticated;
grant update (role) on public.memberships to authenticated;

drop policy memberships_insert on public.memberships;
create policy memberships_insert on public.memberships
  for insert to authenticated
  with check ( (select private.is_member(workspace_id, 'admin')) and role <> 'owner' );

drop policy memberships_update on public.memberships;
create policy memberships_update on public.memberships
  for update to authenticated
  using      ( (select private.is_member(workspace_id, 'admin')) and role <> 'owner' )
  with check ( (select private.is_member(workspace_id, 'admin')) and role <> 'owner' );

drop policy memberships_delete on public.memberships;
create policy memberships_delete on public.memberships
  for delete to authenticated
  using ( role <> 'owner'
          and (user_id = (select auth.uid()) or (select private.is_member(workspace_id, 'admin'))) );

create or replace function public.transfer_ownership(p_workspace uuid, p_new_owner uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_workspace, 'owner') then
    raise exception 'only the owner can transfer ownership' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.memberships
     where workspace_id = p_workspace and user_id = p_new_owner and role <> 'owner'
  ) then
    raise exception 'the new owner must already be a member' using errcode = 'P0002';
  end if;

  -- Demote first: the partial unique index allows only one owner at a time
  update public.memberships set role = 'admin'
   where workspace_id = p_workspace and role = 'owner';
  update public.memberships set role = 'owner'
   where workspace_id = p_workspace and user_id = p_new_owner;
end $$;

revoke execute on function public.transfer_ownership(uuid, uuid) from public, anon;
grant  execute on function public.transfer_ownership(uuid, uuid) to authenticated;

-- 3. Audit rows written by users are attributed to the caller
alter table public.audit_log alter column actor_id set default auth.uid();

drop policy audit_log_insert on public.audit_log;
create policy audit_log_insert on public.audit_log
  for insert to authenticated
  with check ( (select private.is_member(workspace_id, 'viewer'))
               and actor_kind = 'user'
               and actor_id = (select auth.uid()) );

revoke update, delete on public.audit_log from authenticated;

-- 4. Comments: only the body is editable
revoke update on public.comments from authenticated;
grant update (body) on public.comments to authenticated;
