create table if not exists public.google_insight_snapshots (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 source text not null check(source in ('search_console','analytics','ads')),
 property_id text not null,
 period_start date not null,
 period_end date not null,
 metrics jsonb not null default '{}'::jsonb,
 synced_at timestamptz not null default now(),
 unique(tenant_id,source,property_id,period_start,period_end)
);
create index if not exists idx_google_insights_history on public.google_insight_snapshots(tenant_id,synced_at desc);
alter table public.google_insight_snapshots enable row level security;
drop policy if exists google_insights_tenant_read on public.google_insight_snapshots;
create policy google_insights_tenant_read on public.google_insight_snapshots for select to authenticated using (public.user_can_access_tenant(tenant_id));
revoke all on public.google_insight_snapshots from anon;
grant select on public.google_insight_snapshots to authenticated;