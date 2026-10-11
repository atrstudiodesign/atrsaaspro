alter table public.subscription_plans add column if not exists provider_price_id text not null default '';
alter table public.subscriptions add column if not exists current_period_start timestamptz;
alter table public.subscriptions add column if not exists cancel_at_period_end boolean not null default false;
alter table public.subscriptions add column if not exists last_invoice_status text not null default '';
alter table public.subscriptions add column if not exists updated_at timestamptz not null default now();

create table if not exists public.billing_events (
  id text primary key,
  provider text not null,
  event_type text not null,
  tenant_id uuid references public.tenants(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);
alter table public.billing_events enable row level security;
drop policy if exists billing_events_super_admin on public.billing_events;
create policy billing_events_super_admin on public.billing_events for select to authenticated using (public.is_super_admin());
revoke all on public.billing_events from anon;
grant select on public.billing_events to authenticated;
create index if not exists subscriptions_provider_subscription_idx on public.subscriptions(provider,provider_subscription_id);
create index if not exists subscription_plans_provider_price_idx on public.subscription_plans(provider_price_id) where provider_price_id<>'';
notify pgrst,'reload schema';
