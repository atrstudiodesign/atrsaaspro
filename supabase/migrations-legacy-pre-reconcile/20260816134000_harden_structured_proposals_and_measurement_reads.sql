create or replace function public.create_structured_proposal(
  p_title text,
  p_client_name text,
  p_client_id uuid default null,
  p_opportunity_id uuid default null,
  p_valid_until date default null,
  p_discount numeric default 0,
  p_notes text default '',
  p_terms text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant uuid := public.current_tenant_id();
  v_proposal public.proposals%rowtype;
  v_item jsonb;
  v_subtotal numeric := 0;
  v_qty numeric;
  v_price numeric;
  v_total numeric;
  v_service_id uuid;
begin
  if v_tenant is null then raise exception 'Empresa ativa não encontrada.'; end if;
  if not public.tenant_has_permission(v_tenant, 'crm.write') then
    raise exception 'Sem permissão para criar propostas.' using errcode='42501';
  end if;
  if nullif(trim(p_title),'') is null or nullif(trim(p_client_name),'') is null then
    raise exception 'Título e cliente são obrigatórios.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items)=0 then
    raise exception 'Adicione pelo menos um item à proposta.';
  end if;
  if p_client_id is not null and not exists (
    select 1 from public.clients where id=p_client_id and tenant_id=v_tenant
  ) then raise exception 'Cliente inválido para esta empresa.'; end if;
  if p_opportunity_id is not null and not exists (
    select 1 from public.opportunities where id=p_opportunity_id and tenant_id=v_tenant
  ) then raise exception 'Oportunidade inválida para esta empresa.'; end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(coalesce(nullif(v_item->>'quantity','')::numeric,1),0);
    v_price := greatest(coalesce(nullif(v_item->>'unit_price','')::numeric,0),0);
    v_service_id := nullif(v_item->>'service_id','')::uuid;
    if v_service_id is not null and not exists (
      select 1 from public.services where id=v_service_id and tenant_id=v_tenant
    ) then raise exception 'Serviço inválido para esta empresa.'; end if;
    v_subtotal := v_subtotal + (v_qty * v_price);
  end loop;

  insert into public.proposals(tenant_id,client_id,opportunity_id,title,client_name,status,valid_until,subtotal,discount,total,notes,terms)
  values(v_tenant,p_client_id,p_opportunity_id,trim(p_title),trim(p_client_name),'draft',p_valid_until,v_subtotal,greatest(coalesce(p_discount,0),0),greatest(v_subtotal-greatest(coalesce(p_discount,0),0),0),coalesce(p_notes,''),coalesce(p_terms,''))
  returning * into v_proposal;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(coalesce(nullif(v_item->>'quantity','')::numeric,1),0);
    v_price := greatest(coalesce(nullif(v_item->>'unit_price','')::numeric,0),0);
    v_total := v_qty * v_price;
    insert into public.proposal_items(tenant_id,proposal_id,service_id,description,quantity,unit_price,total,sort_order)
    values(v_tenant,v_proposal.id,nullif(v_item->>'service_id','')::uuid,coalesce(nullif(trim(v_item->>'description'),''),'Item'),v_qty,v_price,v_total,coalesce(nullif(v_item->>'sort_order','')::integer,0));
  end loop;

  return jsonb_build_object('proposal',to_jsonb(v_proposal),'items',(
    select coalesce(jsonb_agg(to_jsonb(pi) order by pi.sort_order,pi.id),'[]'::jsonb)
    from public.proposal_items pi
    where pi.proposal_id=v_proposal.id and pi.tenant_id=v_tenant
  ));
end;
$$;

revoke execute on function public.create_structured_proposal(text,text,uuid,uuid,date,numeric,text,text,jsonb) from public, anon;
grant execute on function public.create_structured_proposal(text,text,uuid,uuid,date,numeric,text,text,jsonb) to authenticated;

drop policy if exists project_measurements_read on public.project_measurements;
create policy project_measurements_read on public.project_measurements
for select to authenticated
using (
  tenant_id = public.current_tenant_id()
  and public.tenant_has_permission(tenant_id,'projects.read')
);

drop policy if exists measurement_items_read on public.measurement_items;
create policy measurement_items_read on public.measurement_items
for select to authenticated
using (
  tenant_id = public.current_tenant_id()
  and public.tenant_has_permission(tenant_id,'projects.read')
);
