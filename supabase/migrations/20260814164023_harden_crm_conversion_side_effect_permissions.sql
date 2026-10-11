create or replace function public.convert_opportunity(p_opportunity_id uuid)
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare tid uuid;
begin
  tid:=public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'crm.write')
     or not public.tenant_has_permission(tid,'projects.write')
     or not public.tenant_has_permission(tid,'finance.write') then
    raise exception 'Sem permissão para converter oportunidades e gerar projeto/financeiro' using errcode='42501';
  end if;
  return public.convert_opportunity_internal(p_opportunity_id,tid,auth.uid());
end;
$$;

revoke all on function public.convert_opportunity(uuid) from public, anon;
grant execute on function public.convert_opportunity(uuid) to authenticated, service_role;

create or replace function public.approve_proposal(p_proposal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  tid uuid;
  prop public.proposals%rowtype;
  opp public.opportunities%rowtype;
  conversion jsonb := null;
  was_approved boolean := false;
begin
  tid := public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'crm.write') then
    raise exception 'Sem permissão para aprovar propostas' using errcode='42501';
  end if;

  select * into prop
  from public.proposals
  where id=p_proposal_id and tenant_id=tid
  for update;
  if not found then raise exception 'Proposta não encontrada'; end if;

  was_approved := prop.status='approved' or prop.approved_at is not null;

  if prop.opportunity_id is not null then
    select * into opp
    from public.opportunities
    where id=prop.opportunity_id and tenant_id=tid;

    if found and opp.project_id is null then
      if not public.tenant_has_permission(tid,'projects.write')
         or not public.tenant_has_permission(tid,'finance.write') then
        raise exception 'Sem permissão para aprovar proposta e gerar projeto/financeiro' using errcode='42501';
      end if;
    end if;
  end if;

  if not was_approved then
    update public.proposals
    set status='approved', approved_at=now()
    where id=prop.id
    returning * into prop;
  end if;

  if prop.opportunity_id is not null and found then
    conversion := public.convert_opportunity_internal(opp.id, tid, auth.uid());
    select * into opp
    from public.opportunities
    where id=prop.opportunity_id and tenant_id=tid;
  end if;

  return jsonb_build_object(
    'proposal', to_jsonb(prop),
    'project_id', opp.project_id,
    'conversion', conversion,
    'already_approved', was_approved
  );
end;
$$;

revoke all on function public.approve_proposal(uuid) from public, anon;
grant execute on function public.approve_proposal(uuid) to authenticated, service_role;
