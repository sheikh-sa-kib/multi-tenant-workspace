-- 0008_subscriptions.sql
-- Subscriptions mirror, recompute_entitlements, and apply_subscription_if_newer

create table public.subscriptions (
  workspace_id           uuid primary key references public.workspaces(id) on delete cascade,
  stripe_subscription_id text not null,
  stripe_customer_id     text not null,
  status                 text not null,
  price_id               text,
  plan_key               text references public.plans(key),
  quantity               integer not null default 1,
  current_period_start   timestamptz,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  canceled_at            timestamptz,
  trial_end              timestamptz,
  -- ORDER-INDEPENDENCE: timestamp of the latest Stripe event applied
  last_event_at          timestamptz,
  last_event_id          text,
  updated_at             timestamptz not null default now()
);

create unique index subscriptions_stripe_sub_key on public.subscriptions (stripe_subscription_id);

-- Recomputes denormalized entitlements on the workspace
create or replace function public.recompute_entitlements(p_workspace uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan   text;
  v_status text;
begin
  select coalesce(s.plan_key, 'free'), coalesce(s.status, 'active')
    into v_plan, v_status
  from public.workspaces w
  left join public.subscriptions s on s.workspace_id = w.id
  where w.id = p_workspace;

  -- Terminal unpaid states fall back to FREE limits (read-only mode handles write blocks)
  if v_status in ('unpaid', 'incomplete_expired', 'canceled') then
    v_plan := 'free';
  end if;

  update public.workspaces w
     set plan = v_plan,
         subscription_status = v_status,
         seat_limit       = p.seat_limit,
         project_limit    = p.project_limit,
         storage_limit_mb = p.storage_limit_mb,
         updated_at       = now()
    from public.plans p
   where w.id = p_workspace and p.key = v_plan;
end $$;

-- Order-independent subscription application function
create or replace function public.apply_subscription_if_newer(
  p_workspace uuid,
  p_event_id text,
  p_event_at timestamptz,
  p_data jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_applied boolean := false;
begin
  insert into public.subscriptions as s (
    workspace_id, stripe_subscription_id, stripe_customer_id, status, price_id,
    plan_key, quantity, current_period_start, current_period_end,
    cancel_at_period_end, canceled_at, trial_end, last_event_at, last_event_id, updated_at
  )
  values (
    p_workspace,
    p_data->>'stripe_subscription_id',
    p_data->>'stripe_customer_id',
    p_data->>'status',
    p_data->>'price_id',
    p_data->>'plan_key',
    coalesce((p_data->>'quantity')::int, 1),
    (p_data->>'current_period_start')::timestamptz,
    (p_data->>'current_period_end')::timestamptz,
    coalesce((p_data->>'cancel_at_period_end')::boolean, false),
    (p_data->>'canceled_at')::timestamptz,
    (p_data->>'trial_end')::timestamptz,
    p_event_at,
    p_event_id,
    now()
  )
  on conflict (workspace_id) do update set
      stripe_subscription_id = coalesce(excluded.stripe_subscription_id, s.stripe_subscription_id),
      stripe_customer_id     = coalesce(excluded.stripe_customer_id, s.stripe_customer_id),
      status                 = excluded.status,
      price_id               = excluded.price_id,
      plan_key               = excluded.plan_key,
      quantity               = excluded.quantity,
      current_period_start   = excluded.current_period_start,
      current_period_end     = excluded.current_period_end,
      cancel_at_period_end   = excluded.cancel_at_period_end,
      canceled_at            = excluded.canceled_at,
      trial_end              = excluded.trial_end,
      last_event_at          = excluded.last_event_at,
      last_event_id          = excluded.last_event_id,
      updated_at             = now()
    where s.last_event_at is null or s.last_event_at <= excluded.last_event_at;

  get diagnostics v_applied = row_count;
  if v_applied then
    perform public.recompute_entitlements(p_workspace);
  end if;
  return v_applied;
end $$;

revoke execute on function public.recompute_entitlements(uuid) from public, anon;
grant  execute on function public.recompute_entitlements(uuid) to authenticated, service_role;

revoke execute on function public.apply_subscription_if_newer(uuid, text, timestamptz, jsonb) from public, anon;
grant  execute on function public.apply_subscription_if_newer(uuid, text, timestamptz, jsonb) to service_role;
