-- Internal drafts and intake checklist; no financial state, side effects or public access.
create table public.shop_order_drafts (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null,
  client_id uuid references public.clients(id) on delete set null,
  onboarding_contact boolean not null default false,
  onboarding_brief boolean not null default false,
  onboarding_scope boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (tenant_id,id)
);
create index shop_order_drafts_created_idx on public.shop_order_drafts(tenant_id, created_at desc);
create index shop_order_drafts_client_idx on public.shop_order_drafts(client_id);

create table public.shop_order_draft_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  order_id uuid not null,
  service_id uuid references public.service_catalog(id) on delete set null,
  service_name text not null check (char_length(service_name) between 1 and 240),
  quantity integer not null check (quantity between 1 and 99),
  foreign key (tenant_id,order_id) references public.shop_order_drafts(tenant_id,id) on delete cascade,
  unique (tenant_id,order_id,service_id)
);
create index shop_order_draft_items_service_idx on public.shop_order_draft_items(service_id);

alter table public.shop_order_drafts enable row level security;
alter table public.shop_order_draft_items enable row level security;
revoke all on public.shop_order_drafts, public.shop_order_draft_items from public, anon, authenticated;
grant select on public.shop_order_drafts, public.shop_order_draft_items to authenticated;
grant insert (tenant_id,id,client_id) on public.shop_order_drafts to authenticated;
grant insert (tenant_id,order_id,service_id,service_name,quantity) on public.shop_order_draft_items to authenticated;
grant update (onboarding_contact,onboarding_brief,onboarding_scope) on public.shop_order_drafts to authenticated;

create policy shop_order_read on public.shop_order_drafts for select to authenticated
using (tenant_id=(select public.current_tenant_id())
  and public.tenant_has_permission(tenant_id,'clients.read')
  and public.tenant_has_permission(tenant_id,'services.read'));
create policy shop_order_insert on public.shop_order_drafts for insert to authenticated
with check (tenant_id=(select public.current_tenant_id())
  and public.tenant_has_permission(tenant_id,'clients.read')
  and public.tenant_has_permission(tenant_id,'services.read')
  and public.tenant_has_permission(tenant_id,'services.write')
  and exists(select 1 from public.clients c where c.id=shop_order_drafts.client_id and c.tenant_id=shop_order_drafts.tenant_id));
create policy shop_order_update on public.shop_order_drafts for update to authenticated
using (tenant_id=(select public.current_tenant_id())
  and public.tenant_has_permission(tenant_id,'clients.read')
  and public.tenant_has_permission(tenant_id,'services.read')
  and public.tenant_has_permission(tenant_id,'services.write'))
with check (tenant_id=(select public.current_tenant_id())
  and public.tenant_has_permission(tenant_id,'clients.read')
  and public.tenant_has_permission(tenant_id,'services.read')
  and public.tenant_has_permission(tenant_id,'services.write'));
create policy shop_order_items_read on public.shop_order_draft_items for select to authenticated
using (tenant_id=(select public.current_tenant_id())
  and public.tenant_has_permission(tenant_id,'clients.read')
  and public.tenant_has_permission(tenant_id,'services.read'));
create policy shop_order_items_insert on public.shop_order_draft_items for insert to authenticated
with check (tenant_id=(select public.current_tenant_id())
  and public.tenant_has_permission(tenant_id,'clients.read')
  and public.tenant_has_permission(tenant_id,'services.read')
  and public.tenant_has_permission(tenant_id,'services.write')
  and exists(select 1 from public.shop_catalog_selections chosen
    join public.service_catalog service on service.id=chosen.service_id
    where chosen.tenant_id=shop_order_draft_items.tenant_id
      and chosen.service_id=shop_order_draft_items.service_id
      and (service.tenant_id is null or service.tenant_id=shop_order_draft_items.tenant_id)
      and service.active and left(service.name,240)=shop_order_draft_items.service_name));

create function public.shop_create_order_draft(p_id uuid,p_client uuid,p_items jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  active_tenant uuid := public.current_tenant_id();
  saved_id uuid;
  written integer;
  expected jsonb;
  previous jsonb;
  previous_client uuid;
begin
  if active_tenant is null or p_id is null or p_client is null
     or not coalesce(public.tenant_has_permission(active_tenant,'clients.read'),false)
     or not coalesce(public.tenant_has_permission(active_tenant,'services.read'),false)
     or not coalesce(public.tenant_has_permission(active_tenant,'services.write'),false) then
    raise exception 'Sem permissão para criar rascunho.' using errcode='42501';
  end if;
  if coalesce(jsonb_typeof(p_items),'') <> 'array' then
    raise exception 'Informe os itens do rascunho.' using errcode='22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 20
     or exists (select 1 from jsonb_to_recordset(p_items) as line(service_id uuid,quantity integer)
                where line.service_id is null or line.quantity is null or line.quantity not between 1 and 99)
     or (select count(distinct line.service_id) from jsonb_to_recordset(p_items) as line(service_id uuid,quantity integer)) <> jsonb_array_length(p_items) then
    raise exception 'Use de 1 a 20 serviços distintos com quantidade de 1 a 99.' using errcode='22023';
  end if;
  if not exists(select 1 from public.clients c where c.id=p_client and c.tenant_id=active_tenant) then
    raise exception 'Cliente não disponível na empresa ativa.' using errcode='42501';
  end if;

  insert into public.shop_order_drafts(tenant_id,id,client_id)
  values(active_tenant,p_id,p_client) on conflict (tenant_id,id) do nothing returning id into saved_id;
  if saved_id is null then
    select client_id into previous_client from public.shop_order_drafts where tenant_id=active_tenant and id=p_id;
    select jsonb_agg(jsonb_build_array(line.service_id,line.quantity) order by line.service_id)
      into expected from jsonb_to_recordset(p_items) as line(service_id uuid,quantity integer);
    select jsonb_agg(jsonb_build_array(i.service_id,i.quantity) order by i.service_id)
      into previous from public.shop_order_draft_items i where i.tenant_id=active_tenant and i.order_id=p_id;
    if previous_client is distinct from p_client or previous is distinct from expected then
      raise exception 'Esse rascunho já existe com outros dados. Atualize a lista.' using errcode='23505';
    end if;
    return p_id;
  end if;

  insert into public.shop_order_draft_items(tenant_id,order_id,service_id,service_name,quantity)
  select active_tenant,p_id,service.id,left(service.name,240),line.quantity
  from jsonb_to_recordset(p_items) as line(service_id uuid,quantity integer)
  join public.shop_catalog_selections chosen on chosen.tenant_id=active_tenant and chosen.service_id=line.service_id
  join public.service_catalog service on service.id=chosen.service_id and (service.tenant_id is null or service.tenant_id=active_tenant) and service.active;
  get diagnostics written = row_count;
  if written <> jsonb_array_length(p_items) then
    raise exception 'Um ou mais serviços não estão ativos na seleção da loja.' using errcode='22023';
  end if;
  return p_id;
end;
$$;
revoke all on function public.shop_create_order_draft(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.shop_create_order_draft(uuid,uuid,jsonb) to authenticated;
