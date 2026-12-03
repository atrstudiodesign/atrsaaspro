-- Private editorial catalog for the active tenant. No hook to public publishing.
create table public.shop_site_portfolio (
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 160),
  services text not null default '' check (length(services)<=400),
  domain text check (length(domain)<=253 and domain ~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?[.][a-z]{2,63}$'),
  logo_url text check (length(logo_url)<=500 and logo_url ~ '^https://[a-zA-Z0-9.-]+(/[[:graph:]]*)?$' and logo_url !~ '[?#@]'),
  city text check (length(city)<=100),
  region text check (length(region)<=100),
  country text not null default 'BR' check (country ~ '^[A-Z]{2}$'),
  featured boolean not null default false,
  active boolean not null default false,
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  notes text check (length(notes)<=2000),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (tenant_id,id)
);
create index shop_site_portfolio_list on public.shop_site_portfolio(tenant_id,sort_order,name,id);
alter table public.shop_site_portfolio enable row level security;
revoke all on public.shop_site_portfolio from public,anon,authenticated;
grant select on public.shop_site_portfolio to authenticated;
grant insert (tenant_id,id,name,services,domain,logo_url,city,region,country,featured,active,sort_order,notes)
  on public.shop_site_portfolio to authenticated;
grant update (name,services,domain,logo_url,city,region,country,featured,active,sort_order,notes)
  on public.shop_site_portfolio to authenticated;

create policy shop_portfolio_read on public.shop_site_portfolio for select to authenticated
using (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read')
  and public.tenant_has_permission(tenant_id,'clients.read'));
create policy shop_portfolio_insert on public.shop_site_portfolio for insert to authenticated
with check (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read')
  and public.tenant_has_permission(tenant_id,'clients.read') and public.tenant_has_permission(tenant_id,'clients.write'));
create policy shop_portfolio_update on public.shop_site_portfolio for update to authenticated
using (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read')
  and public.tenant_has_permission(tenant_id,'clients.read') and public.tenant_has_permission(tenant_id,'clients.write'))
with check (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read')
  and public.tenant_has_permission(tenant_id,'clients.read') and public.tenant_has_permission(tenant_id,'clients.write'));

create function shop_demand_private.touch_shop_site_portfolio()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  new.updated_at := greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
  return new;
end;
$$;
revoke all on function shop_demand_private.touch_shop_site_portfolio() from public,anon,authenticated;
create trigger shop_site_portfolio_edit before update on public.shop_site_portfolio
for each row execute function shop_demand_private.touch_shop_site_portfolio();
