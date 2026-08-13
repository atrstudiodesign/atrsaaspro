alter table public.subscriptions
  add column if not exists provider_checkout_id text not null default '';

create index if not exists idx_subscriptions_provider_checkout_id
  on public.subscriptions(provider_checkout_id)
  where provider_checkout_id <> '';
