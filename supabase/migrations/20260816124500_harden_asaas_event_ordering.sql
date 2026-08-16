alter table public.subscriptions
  add column if not exists last_provider_event_at timestamptz;

alter table public.billing_events
  add column if not exists provider_created_at timestamptz;

create index if not exists billing_events_provider_tenant_processed_idx
  on public.billing_events(provider, tenant_id, processed_at desc);

create index if not exists subscriptions_provider_subscription_idx
  on public.subscriptions(provider, provider_subscription_id)
  where provider_subscription_id is not null and provider_subscription_id <> '';

comment on column public.subscriptions.last_provider_event_at is
'Provider event timestamp last accepted for subscription/tenant billing state; prevents stale webhooks from regressing state.';
comment on column public.billing_events.provider_created_at is
'Original dateCreated supplied by the billing provider webhook when available.';
