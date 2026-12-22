-- 0009_stripe_events_invoices.sql
-- Stripe idempotency events table, invoices table, and security_invoker view

create table public.stripe_events (
  id            text primary key,          -- Stripe's evt_… id (THE idempotency key)
  type          text not null,
  api_version   text,
  workspace_id  uuid references public.workspaces(id) on delete set null,
  payload       jsonb not null,
  status        text not null default 'received'
                  check (status in ('received', 'processed', 'ignored', 'failed')),
  attempts      integer not null default 0,
  last_error    text,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz
);

create index stripe_events_workspace_idx on public.stripe_events (workspace_id, received_at desc);
create index stripe_events_status_idx on public.stripe_events (status, received_at desc)
  where status in ('failed', 'received');

create table public.invoices (
  id                 text primary key,     -- Stripe invoice id (in_…)
  workspace_id       uuid not null references public.workspaces(id) on delete cascade,
  number             text,
  status             text not null,
  amount_due_cents   integer not null,
  amount_paid_cents  integer not null,
  currency           char(3) not null,
  hosted_invoice_url text,
  invoice_pdf        text,
  period_start       timestamptz,
  period_end         timestamptz,
  created_at         timestamptz not null default now()
);

create index invoices_workspace_idx on public.invoices (workspace_id, created_at desc);

-- View masking customer PII in payload, with security_invoker = true so it respects RLS
create or replace view public.stripe_events_public with (security_invoker = true) as
  select id, type, workspace_id, status, attempts, received_at, processed_at
  from public.stripe_events;

grant select on public.stripe_events_public to authenticated;
