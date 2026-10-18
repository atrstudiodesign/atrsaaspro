create table if not exists public.google_sync_targets(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 gsc_property text not null default '',
 ga4_property text not null default '',
 ads_customer_id text not null default '',
 enabled boolean not null default false,
 last_sync_at timestamptz,
 last_error text,
 updated_at timestamptz not null default now(),
 unique(tenant_id)
);
alter table public.google_sync_targets enable row level security;
drop policy if exists google_targets_read on public.google_sync_targets;
create policy google_targets_read on public.google_sync_targets for select to authenticated using(public.user_can_access_tenant(tenant_id));
revoke all on public.google_sync_targets from anon;
grant select on public.google_sync_targets to authenticated;
create table if not exists public.google_sync_runs(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 run_date date not null,
 status text not null check (status in ('running','success','failed')),
 message text,
 created_at timestamptz not null default now(),
 completed_at timestamptz,
 unique(tenant_id,run_date)
);
create index if not exists google_sync_runs_by_tenant on public.google_sync_runs(tenant_id,created_at desc);
alter table public.google_sync_runs enable row level security;
drop policy if exists google_runs_read on public.google_sync_runs;
create policy google_runs_read on public.google_sync_runs for select to authenticated using(public.user_can_access_tenant(tenant_id));
revoke all on public.google_sync_runs from anon;
grant select on public.google_sync_runs to authenticated;