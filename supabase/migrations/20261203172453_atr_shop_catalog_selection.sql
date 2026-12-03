-- The internal shop assortment references existing services without modifying their prices.
create table public.shop_catalog_selections (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  service_id uuid not null references public.service_catalog(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tenant_id, service_id)
);

create index shop_catalog_selections_service_idx on public.shop_catalog_selections(service_id);

alter table public.shop_catalog_selections enable row level security;
revoke all on table public.shop_catalog_selections from public, anon, authenticated;
grant select, insert, delete on table public.shop_catalog_selections to authenticated;

create policy shop_catalog_select on public.shop_catalog_selections
  for select to authenticated
  using (tenant_id = (select public.current_tenant_id()) and public.tenant_has_permission(tenant_id, 'services.read'));

create policy shop_catalog_insert on public.shop_catalog_selections
  for insert to authenticated
  with check (
    tenant_id = (select public.current_tenant_id())
    and public.tenant_has_permission(tenant_id, 'services.read')
    and public.tenant_has_permission(tenant_id, 'services.write')
    and exists (
      select 1 from public.service_catalog as service
      where service.id = shop_catalog_selections.service_id
        and service.active
        and (service.tenant_id = shop_catalog_selections.tenant_id or service.tenant_id is null)
    )
  );

create policy shop_catalog_delete on public.shop_catalog_selections
  for delete to authenticated
  using (
    tenant_id = (select public.current_tenant_id())
    and public.tenant_has_permission(tenant_id, 'services.read')
    and public.tenant_has_permission(tenant_id, 'services.write')
  );
