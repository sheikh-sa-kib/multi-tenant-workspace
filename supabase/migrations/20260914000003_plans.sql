-- 0003_plans.sql
-- Plans reference table

create table public.plans (
  key              text primary key check (key in ('free', 'team', 'business')),
  name             text not null,
  seat_limit       integer not null,
  project_limit    integer not null,     -- 1000000 as sentinel for unlimited
  storage_limit_mb integer not null,
  monthly_cents    integer not null,
  stripe_price_id  text,                 -- populated from env or seed
  sort_order       smallint not null
);

insert into public.plans (key, name, seat_limit, project_limit, storage_limit_mb, monthly_cents, stripe_price_id, sort_order)
values
  ('free', 'Free', 3, 2, 100, 0, null, 1),
  ('team', 'Team', 10, 20, 5000, 4900, null, 2),
  ('business', 'Business', 50, 1000000, 50000, 19900, null, 3)
on conflict (key) do nothing;
