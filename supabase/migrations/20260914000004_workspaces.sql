-- 0004_workspaces.sql
-- Workspaces table

create table public.workspaces (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name                text not null check (length(btrim(name)) between 1 and 80),
  seal_hue            smallint not null default 0 check (seal_hue between 0 and 11),
  plan                text not null default 'free' references public.plans(key),
  -- Denormalized entitlements recomputed whenever subscription changes
  seat_limit          integer not null default 3,
  project_limit       integer not null default 2,
  storage_limit_mb    integer not null default 100,
  -- Billing mirror
  stripe_customer_id  text,
  subscription_status text not null default 'active'
                        check (subscription_status in ('trialing', 'active', 'past_due',
                               'incomplete', 'incomplete_expired', 'unpaid', 'canceled')),
  grace_ends_at       timestamptz,
  created_by          uuid not null references public.profiles(id) on delete restrict,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz
);

create unique index workspaces_slug_key on public.workspaces (slug) where deleted_at is null;
create unique index workspaces_stripe_customer_key on public.workspaces (stripe_customer_id)
  where stripe_customer_id is not null;
