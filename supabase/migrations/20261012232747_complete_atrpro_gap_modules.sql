create table if not exists public.seo_sites (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  name text not null,
  domain text not null,
  status text not null default 'active',
  gsc_property text not null default '',
  ga4_property text not null default '',
  target_keywords text[] not null default '{}',
  audit_score numeric not null default 0,
  indexed_pages integer not null default 0,
  issues jsonb not null default '[]'::jsonb,
  last_audit_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, domain)
);

create table if not exists public.marketing_daily_metrics (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  campaign_id uuid references public.marketing_campaigns(id) on delete cascade,
  metric_date date not null,
  spend numeric not null default 0,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  conversions numeric not null default 0,
  revenue numeric not null default 0,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, campaign_id, metric_date)
);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  provider text not null,
  event_key text not null default '',
  external_id text not null default '',
  status text not null default 'received',
  http_status integer,
  attempts integer not null default 0,
  request_id text not null default '',
  payload jsonb not null default '{}'::jsonb,
  error text not null default '',
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.authorized_emails (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  email text not null,
  role text not null default 'member',
  status text not null default 'active',
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, email)
);

create table if not exists public.login_denied_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  email text not null default '',
  email_hash text not null default '',
  ip_hash text not null default '',
  reason text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.integration_oauth_states (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  state text not null unique,
  redirect_to text not null default '/app/conta-google',
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists seo_sites_tenant_idx on public.seo_sites(tenant_id, status, updated_at desc);
create index if not exists marketing_daily_metrics_tenant_date_idx on public.marketing_daily_metrics(tenant_id, metric_date desc);
create index if not exists webhook_events_tenant_received_idx on public.webhook_events(tenant_id, received_at desc);
create index if not exists webhook_events_provider_status_idx on public.webhook_events(provider, status, received_at desc);
create index if not exists authorized_emails_tenant_status_idx on public.authorized_emails(tenant_id, status);
create index if not exists login_denied_events_tenant_created_idx on public.login_denied_events(tenant_id, created_at desc);
create index if not exists integration_oauth_states_state_idx on public.integration_oauth_states(state, expires_at);

alter table public.seo_sites enable row level security;
alter table public.marketing_daily_metrics enable row level security;
alter table public.webhook_events enable row level security;
alter table public.authorized_emails enable row level security;
alter table public.login_denied_events enable row level security;
alter table public.integration_oauth_states enable row level security;

revoke all on public.seo_sites, public.marketing_daily_metrics, public.webhook_events, public.authorized_emails, public.login_denied_events, public.integration_oauth_states from anon, authenticated;
grant select, insert, update, delete on public.seo_sites, public.marketing_daily_metrics, public.webhook_events, public.authorized_emails, public.login_denied_events, public.integration_oauth_states to service_role;

drop policy if exists seo_sites_no_direct_access on public.seo_sites;
create policy seo_sites_no_direct_access on public.seo_sites for all to authenticated using (false) with check (false);
drop policy if exists marketing_daily_metrics_no_direct_access on public.marketing_daily_metrics;
create policy marketing_daily_metrics_no_direct_access on public.marketing_daily_metrics for all to authenticated using (false) with check (false);
drop policy if exists webhook_events_no_direct_access on public.webhook_events;
create policy webhook_events_no_direct_access on public.webhook_events for all to authenticated using (false) with check (false);
drop policy if exists authorized_emails_no_direct_access on public.authorized_emails;
create policy authorized_emails_no_direct_access on public.authorized_emails for all to authenticated using (false) with check (false);
drop policy if exists login_denied_events_no_direct_access on public.login_denied_events;
create policy login_denied_events_no_direct_access on public.login_denied_events for all to authenticated using (false) with check (false);
drop policy if exists integration_oauth_states_no_direct_access on public.integration_oauth_states;
create policy integration_oauth_states_no_direct_access on public.integration_oauth_states for all to authenticated using (false) with check (false);
