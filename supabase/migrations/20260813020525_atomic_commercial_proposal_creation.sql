create or replace function public.create_commercial_proposal(
  p_title text,
  p_client_name text,
  p_client_id uuid default null,
  p_opportunity_id uuid default null,
  p_valid_until date default null,
  p_discount numeric default 0,
  p_notes text default '',
  p_terms text default '',
  p_scope text default '',
  p_payment_method text default '',
  p_delivery_days integer default null,
  p_start_forecast date default null,
  p_warranty_days integer default null,
  p_payment_terms text default '',
  p_internal_notes text default '',
  p_template_id uuid default null,
  p_items jsonb default '[]'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  tid uuid;
  result jsonb;
  proposal_id uuid;
  updated_proposal public.proposals%rowtype;
begin
  tid := public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'crm.write') then
    raise exception 'Sem permissão para criar propostas' using errcode='42501';
  end if;
  if p_template_id is not null and not exists (
    select 1 from public.proposal_templates where id=p_template_id and tenant_id=tid and active=true
  ) then raise exception 'Template de proposta inválido para esta empresa'; end if;

  result := public.create_structured_proposal(
    p_title,p_client_name,p_client_id,p_opportunity_id,p_valid_until,
    coalesce(p_discount,0),coalesce(p_notes,''),coalesce(p_terms,''),coalesce(p_items,'[]'::jsonb)
  );
  proposal_id := (result->'proposal'->>'id')::uuid;
  if proposal_id is null then raise exception 'Não foi possível identificar a proposta criada'; end if;

  update public.proposals set
    scope=coalesce(p_scope,''),
    payment_method=coalesce(p_payment_method,''),
    delivery_days=p_delivery_days,
    start_forecast=p_start_forecast,
    warranty_days=p_warranty_days,
    payment_terms=coalesce(p_payment_terms,''),
    internal_notes=coalesce(p_internal_notes,''),
    template_id=p_template_id
  where id=proposal_id and tenant_id=tid
  returning * into updated_proposal;

  return jsonb_set(result,'{proposal}',to_jsonb(updated_proposal),true);
end;
$$;
revoke all on function public.create_commercial_proposal(text,text,uuid,uuid,date,numeric,text,text,text,text,integer,date,integer,text,text,uuid,jsonb) from public,anon;
grant execute on function public.create_commercial_proposal(text,text,uuid,uuid,date,numeric,text,text,text,text,integer,date,integer,text,text,uuid,jsonb) to authenticated,service_role;
