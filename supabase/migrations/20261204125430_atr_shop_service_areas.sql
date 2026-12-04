-- Internal catalog only: no public reader, publishing hook, or destructive action.
create table public.shop_service_areas (
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 160),
  slug text not null check (length(slug)<=160 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null check (kind in ('city','neighborhood','region','state')),
  city text not null default '' check (length(city)<=100),
  region text not null default '' check (length(region)<=100),
  seo_title text not null default '' check (length(seo_title)<=160),
  seo_description text not null default '' check (length(seo_description)<=320),
  seo_intro text not null default '' check (length(seo_intro)<=2000),
  active boolean not null default false,
  featured boolean not null default false,
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (tenant_id,id),
  unique (tenant_id,slug)
);
create index shop_service_areas_list on public.shop_service_areas(tenant_id,sort_order,name,id);
alter table public.shop_service_areas enable row level security;
revoke all on public.shop_service_areas from public,anon,authenticated;
grant select on public.shop_service_areas to authenticated;
grant insert (tenant_id,id,name,slug,kind,city,region,seo_title,seo_description,seo_intro,active,featured,sort_order)
  on public.shop_service_areas to authenticated;
grant update (name,slug,kind,city,region,seo_title,seo_description,seo_intro,active,featured,sort_order)
  on public.shop_service_areas to authenticated;
create policy shop_service_areas_read on public.shop_service_areas for select to authenticated
  using (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read'));
create policy shop_service_areas_insert on public.shop_service_areas for insert to authenticated
  with check (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read')
    and public.tenant_has_permission(tenant_id,'services.write'));
create policy shop_service_areas_update on public.shop_service_areas for update to authenticated
  using (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read')
    and public.tenant_has_permission(tenant_id,'services.write'))
  with check (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read')
    and public.tenant_has_permission(tenant_id,'services.write'));
create function shop_demand_private.touch_shop_service_area()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  new.updated_at := greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
  return new;
end;
$$;
revoke all on function shop_demand_private.touch_shop_service_area() from public,anon,authenticated;
create trigger shop_service_areas_edit before update on public.shop_service_areas
for each row execute function shop_demand_private.touch_shop_service_area();
