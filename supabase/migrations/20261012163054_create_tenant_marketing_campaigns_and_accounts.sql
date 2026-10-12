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
 campaign_type text not nul¶»§q«^