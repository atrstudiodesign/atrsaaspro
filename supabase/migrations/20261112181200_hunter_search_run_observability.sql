create table public.atr_hunter_search_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  actor_id uuid references public.profiles(id) on delete set null,
  product_code text not null,
  niche text not null,
  region text not null,
  provider text not null default 'unknown',
  requested_radius_km integer not null default 0 check (requested_radius_km in (0,5,10,25,50)),
  applied_radius_km numeric(8,2) check (applied_radius_km is null or applied_radius_km between 0 and 50),
  center jsonb not null default '{}'::jsonb,
  cursor_used boolean not null default false,
  status text not null default 'started' check (status in ('started','completed','failed')),
  http_status integer check (http_status is null or http_status between 100 and 599),
  error_code text not null default '',
  error_message text not null default '',
  fallback_reason text not null default '',
  result_count integer not null default 0 check (result_count >= 0),
  imported_count integer not null default 0 check (imported_count >= 0),
  excluded_count integer not null default 0 check (excluded_count >= 0),
  duration_ms bigint check (duration_ms is null or duration_ms >= 0),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index atr_hunter_search_runs_recent on public.atr_hunter_search_runs(tenant_id, created_at desc);
alter table public.atr_hunter_search_runs enable row level security;
revoke all on public.atr_hunter_search_runs from public, anon, authenticated;
grant select on public.atr_hunter_search_runs to authenticated;
grant all on public.atr_hunter_search_runs to service_role;
create policy atr_hunter_owner_search_runs on public.atr_hunter_search_runs
for select to authenticated
using (tenant_id = (select c.tenant_id from public.atr_hunter_config c where c.singleton));
