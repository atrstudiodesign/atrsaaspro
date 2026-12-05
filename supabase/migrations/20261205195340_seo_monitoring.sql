alter table public.seo_sites add column if not exists monitor_config jsonb not null default '{}'::jsonb;
alter table public.seo_sites add constraint seo_sites_id_tenant_unique unique (id, tenant_id);

create table public.seo_monitor_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  site_id uuid not null,
  site_domain text not null,
  hour_bucket timestamptz not null,
  created_at timestamptz not null default now(),
  status text not null default 'running' check (status in ('running','complete','partial','failed')),
  errors text[] not null default '{}',
  unique(site_id, site_domain, hour_bucket),
  foreign key(site_id, tenant_id) references public.seo_sites(id, tenant_id) on delete cascade
);
create table public.seo_page_observations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  site_id uuid not null,
  site_domain text not null,
  run_id uuid not null references public.seo_monitor_runs(id) on delete cascade,
  url text not null,
  source text not null,
  observed_at timestamptz not null default now(),
  snapshot jsonb not null,
  previous jsonb,
  previous_at timestamptz,
  alerts text[] not null default '{}',
  unique(run_id, url),
  foreign key(site_id, tenant_id) references public.seo_sites(id, tenant_id) on delete cascade
);
create index seo_page_history on public.seo_page_observations(site_id, site_domain, observed_at desc);
create index seo_page_previous on public.seo_page_observations(site_id, site_domain, url, observed_at desc);

create table public.seo_monitor_tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  site_id uuid not null,
  observation_id uuid not null references public.seo_page_observations(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  responsible text not null default '',
  done boolean not null default false,
  created_at timestamptz not null default now(),
  unique(site_id, observation_id),
  foreign key(site_id, tenant_id) references public.seo_sites(id, tenant_id) on delete cascade
);

alter table public.seo_monitor_runs enable row level security;
alter table public.seo_page_observations enable row level security;
alter table public.seo_monitor_tasks enable row level security;
revoke all on public.seo_monitor_runs, public.seo_page_observations, public.seo_monitor_tasks from anon, authenticated;
grant select, insert, update, delete on public.seo_monitor_runs, public.seo_page_observations, public.seo_monitor_tasks to service_role;

create table public.seo_monitor_metrics (
  site_id uuid primary key,
  tenant_id uuid not null,
  site_domain text not null,
  property text not null,
  collected_at timestamptz not null default now(),
  channels jsonb not null,
  foreign key(site_id, tenant_id) references public.seo_sites(id, tenant_id) on delete cascade
);
alter table public.seo_monitor_metrics enable row level security;
revoke all on public.seo_monitor_metrics from anon, authenticated;
grant select, insert, update, delete on public.seo_monitor_metrics to service_role;

create or replace function public.seo_monitor_due_sites()
returns setof public.seo_sites language sql stable security invoker set search_path=public as $$
  select s.* from public.seo_sites s
  where s.status='active' and s.monitor_config @> '{"scheduled":true}'
    and not exists (
      select 1 from public.seo_monitor_runs r
      where r.site_id=s.id and r.site_domain=s.domain and r.hour_bucket=date_trunc('hour',now())
    )
  order by (select max(r.created_at) from public.seo_monitor_runs r where r.site_id=s.id) nulls first, s.id
  limit 4
$$;
revoke all on function public.seo_monitor_due_sites() from public, anon, authenticated;
grant execute on function public.seo_monitor_due_sites() to service_role;

create or replace function public.seo_monitor_latest_pages(target_site uuid, target_tenant uuid, target_domain text)
returns setof public.seo_page_observations language sql stable security invoker set search_path=public as $$
  select distinct on (o.url) o.*
  from public.seo_page_observations o
  where o.site_id=target_site and o.tenant_id=target_tenant and o.site_domain=target_domain
  order by o.url, o.observed_at desc
$$;
revoke all on function public.seo_monitor_latest_pages(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.seo_monitor_latest_pages(uuid,uuid,text) to service_role;

create or replace function public.seo_monitor_portfolio(target_tenant uuid)
returns table(site_id uuid, alerts_count bigint, last_collected_at timestamptz)
language sql stable security invoker set search_path=public as $$
  select s.id, count(o.id) filter(where o.source='site' and cardinality(o.alerts)>0), max(o.observed_at)
  from public.seo_sites s
  left join lateral public.seo_monitor_latest_pages(s.id,s.tenant_id,s.domain) o on true
  where s.tenant_id=target_tenant
  group by s.id
$$;
revoke all on function public.seo_monitor_portfolio(uuid) from public, anon, authenticated;
grant execute on function public.seo_monitor_portfolio(uuid) to service_role;

-- Store the shared scheduler credential in Vault. Never return it to callers.
do $$
begin
  if not exists(select 1 from vault.secrets where name='atr_seo_monitor_worker') then
    perform vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'atr_seo_monitor_worker');
  end if;
end
$$;

create or replace function public.seo_monitor_worker_authorized(candidate text)
returns boolean language sql stable security invoker set search_path=public as $$
  select coalesce(public.read_integration_secret('atr_seo_monitor_worker')=candidate,false)
$$;
revoke all on function public.seo_monitor_worker_authorized(text) from public, anon, authenticated;
grant execute on function public.seo_monitor_worker_authorized(text) to service_role;

select cron.schedule('atr-seo-monitor-worker','8,23,38,53 * * * *',$job$
  select net.http_post(
    url:='https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/growth-admin-api?path=/seo-monitor-worker',
    headers:=jsonb_build_object('Authorization','Bearer '||decrypted_secret,'Content-Type','application/json'),
    timeout_milliseconds:=120000
  )
  from vault.decrypted_secrets
  where name='atr_seo_monitor_worker' and exists(select 1 from public.seo_monitor_due_sites());
$job$);
