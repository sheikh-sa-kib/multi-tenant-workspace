-- 0001_extensions_and_private_schema.sql
-- Citext extension, private schema, and role ranking helper

create extension if not exists citext;

create schema if not exists private;

-- Role rank helper: translates role string into an integer rank for comparison
create or replace function private.role_rank(p_role text)
returns int language sql immutable set search_path = '' as $$
  select case p_role
    when 'owner' then 40
    when 'admin' then 30
    when 'member' then 20
    when 'viewer' then 10
    else 0
  end;
$$;

revoke execute on function private.role_rank(text) from public, anon;
grant  execute on function private.role_rank(text) to authenticated, service_role;
