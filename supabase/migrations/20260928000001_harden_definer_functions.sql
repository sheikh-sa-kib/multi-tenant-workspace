-- 20260928000001_harden_definer_functions.sql
-- Two SECURITY DEFINER functions (they bypass RLS) accepted any workspace id from any signed-in
-- user:
--  * recompute_entitlements re-derives plan/status/limits from the subscriptions row, so any
--    user could run it for any workspace -- e.g. to clear the past_due status that
--    invoice.payment_failed writes. Only the Stripe webhook (service role) calls it.
--  * claim_seat_check disclosed another tenant's seat limit and member count (attack A10) and
--    row-locked that tenant's workspace. Callers must now be members of the workspace; a
--    foreign workspace gets the same answer as a missing one.

revoke execute on function public.recompute_entitlements(uuid) from authenticated;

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
  if (select auth.uid()) is not null and not private.is_member(p_workspace) then
    return jsonb_build_object('ok', false, 'error', 'workspace_not_found');
  end if;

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
