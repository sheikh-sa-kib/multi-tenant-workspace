-- 20261222000002_audit_log_names.sql
-- The activity feed read `Someone created workspace "<id>"`: audit rows stored only ids. Names are
-- now stamped on the row, so they are readable exactly by whoever can read the row, and they
-- survive the person leaving (profiles RLS hides former members).

create or replace function private.stamp_audit_names() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  if new.actor_id is not null then
    select coalesce(nullif(full_name, ''), email) into v_name
      from public.profiles where id = new.actor_id;
    -- Always overwrite: a caller must not be able to sign a row with someone else's name
    new.metadata := new.metadata || jsonb_build_object('actor_name', v_name);
  end if;

  if new.action = 'workspace.create' then
    select name into v_name from public.workspaces where id = new.workspace_id;
    new.metadata := new.metadata || jsonb_build_object('name', v_name);
  end if;

  -- target_id is caller-supplied: resolve it only for members of this workspace
  if new.target_type = 'user' and not new.metadata ? 'target_name' then
    select coalesce(nullif(p.full_name, ''), p.email) into v_name
      from public.memberships m join public.profiles p on p.id = m.user_id
     where m.workspace_id = new.workspace_id and m.user_id::text = new.target_id;
    if found then
      new.metadata := new.metadata || jsonb_build_object('target_name', v_name);
    end if;
  end if;

  return new;
end $$;

-- "of metadata": deleting a profile nulls actor_id and must not touch the stored name
create trigger audit_log_stamp_names
  before insert or update of metadata on public.audit_log
  for each row execute function private.stamp_audit_names();

-- Backfill existing rows through the trigger
update public.audit_log set metadata = metadata;
