create table if not exists public.marketing_ad_accounts (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id),
 client_id uuid not null,
 platform text not null check (platform in ('google_ads','meta_ads')),
 account_name text not null,
 external_account_id text not null,
 account_type text not null default 'standard',
 status text not null default 'pending' check (status in ('active','paused','suspended','pending')),
 monthly_budget numeric(14,2) not null default 0 check (monthly_budget >= 0),
 currency text not null default 'BRL',
 notes text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint marketing_ad_accounts_unique_external unique(tenant_id,platform,external_account_id)
);
create unique index if not exists clients_tenant_id_id_marketing_unique on public.clients(tenant_id,id);
do $$ begin
 if not exists(select 1 from pg_constraint where conname='marketing_ad_accounts_client_tenant_fk') then
 alter table public.marketing_ad_accounts add constraint marketing_ad_accounts_client_tenant_fk foreign key(tenant_id,client_id) references public.clients(tenant_id,id);
 end if;
end $$;
create table if not exists public.marketing_campaigns (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id),
 client_id uuid not null,
 ad_account_id uuid not null,
 campaign_name text not null,
 campaign_type text not null default 'search',
 status text not null default 'draft' check(status in ('active','paused','ended','draft','review')),
 daily_budget numeric(14,2) not null default 0 check(daily_budget >= 0),
 total_spent numeric(14,2) not null default 0 check(total_spent >= 0),
 impressions bigint not null default 0 check(impressions >= 0),
 clicks bigint not null default 0 check(clicks >= 0),
 conversions numeric(14,2) not null default 0 check(conversions >= 0),
 cpc numeric(14,4) not null default 0,
 cpm numeric(14,4) not null default 0,
 ctr numeric(14,4) not null default 0,
 roas numeric(14,4) not null default 0,
 start_date date,
 end_date date,
 notes text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint marketing_campaigns_dates check(end_date is null or start_date is null or end_date >= start_date),
 constraint marketing_campaigns_client_tenant_fk foreign key(tenant_id,client_id) references public.clients(tenant_id,id)
);
create unique index if not exists marketing_ad_accounts_tenant_client_id_idx on public.marketing_ad_accounts(tenant_id,client_id,id);
do $$ begin
 if not exists(select 1 from pg_constraint where conname='marketing_campaigns_account_client_fk') then
 alter table public.marketing_campaigns add constraint marketing_campaigns_account_client_fk foreign key(tenant_id,client_id,ad_account_id) references public.marketing_ad_accounts(tenant_id,client_id,id);
 end if;
end $$;
create index if not exists marketing_campaigns_tenant_idx on public.marketing_campaigns(tenant_id,client_id);
alter table public.marketing_ad_accounts enable row level security;
alter table public.marketing_campaigns enable row level security;
create policy marketing_ad_accounts_read on public.marketing_ad_accounts for select to authenticated using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.read'));
create policy marketing_ad_accounts_insert on public.marketing_ad_accounts for insert to authenticated with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));
create policy marketing_ad_accounts_update on public.marketing_ad_accounts for update to authenticated using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write')) with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));
create policy marketing_ad_accounts_delete on public.marketing_ad_accounts for delete to authenticated using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));
create policy marketing_campaigns_read on public.marketing_campaigns for select to authenticated using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.read'));
create policy marketing_campaigns_insert on public.marketing_campaigns for insert to authenticated with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));
create policy marketing_campaigns_update on public.marketing_campaigns for update to authenticated using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write')) with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));
create policy marketing_campaigns_delete on public.marketing_campaigns for delete to authenticated using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));
