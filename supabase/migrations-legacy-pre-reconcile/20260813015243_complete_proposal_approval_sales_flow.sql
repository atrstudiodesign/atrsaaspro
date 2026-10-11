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
  if not was_approved then
    update public.proposals
    set status='approved', approved_at=now()
    where id=prop.id
    returning * into prop;
  end if;

  if prop.opportunity_id is not null then
    select * into opp
    from public.opportunities
    where id=prop.opportunity_id and tenant_id=tid;

    if found then
      conversion := public.convert_opportunity_internal(opp.id, tid, auth.uid());
      select * into opp
      from public.opportunities
      where id=prop.opportunity_id and tenant_id=tid;
    end if;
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
