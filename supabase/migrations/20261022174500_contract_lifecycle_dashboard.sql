alter table public.commercial_contracts
  add column if not exists effective_start date,
  add column if not exists effective_end date,
  add column if not exists renewal_mode text not null default 'manual',
  add column if not exists renewal_notice_days integer not null default 30,
  add column if not exists owner_name text not null default '',
  add column if not exists next_action_at date,
  add column if not exists next_action_note text not null default '';

do $$ begin
  alter table public.commercial_contracts add constraint commercial_contracts_renewal_mode_check
    check (renewal_mode in ('none','manual','automatic'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.commercial_contracts add constraint commercial_contracts_renewal_notice_days_check
    check (renewal_notice_days between 0 and 365);
exception when duplicate_object then null; end $$;

update public.commercial_contracts
set effective_start = coalesce(effective_start,start_forecast,created_at::date),
    effective_end = coalesce(effective_end,valid_until)
where effective_start is null or effective_end is null;

create index if not exists commercial_contracts_renewal_idx
  on public.commercial_contracts(tenant_id,effective_end,next_action_at,status)
  where archived_at is null;

comment on column public.commercial_contracts.effective_start is 'Data efetiva de início do contrato.';
comment on column public.commercial_contracts.effective_end is 'Data prevista de término/renovação do contrato.';
comment on column public.commercial_contracts.renewal_mode is 'none, manual ou automatic.';
comment on column public.commercial_contracts.renewal_notice_days is 'Antecedência padrão para alerta de renovação.';
comment on column public.commercial_contracts.next_action_at is 'Próxima data operacional para follow-up contratual.';


create or replace function public.create_contract_snapshot(p_proposal_id uuid)
returns public.commercial_contracts
language plpgsql
security definer
set search_path=public
as $contract$
declare
  tid uuid := public.current_tenant_id();
  p public.proposals%rowtype;
  tpl public.proposal_templates%rowtype;
  v_version integer;
  v_items jsonb;
  v_contract public.commercial_contracts%rowtype;
begin
  if tid is null then raise exception 'Empresa ativa não encontrada.'; end if;
  if not public.tenant_has_permission(tid,'crm.write') then
    raise exception 'Sem permissão para gerar contrato.' using errcode='42501';
  end if;

  select * into p from public.proposals
  where id=p_proposal_id and tenant_id=tid;
  if p.id is null then raise exception 'Proposta não encontrada.'; end if;

  if p.template_id is not null then
    select * into tpl from public.proposal_templates
    where id=p.template_id and tenant_id=tid;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_proposal_id::text,0));
  select coalesce(max(version),0)+1 into v_version
  from public.commercial_contracts
  where tenant_id=tid and proposal_id=p_proposal_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'service_id',pi.service_id,
      'description',pi.description,
      'quantity',pi.quantity,
      'unit_price',pi.unit_price,
      'total',pi.total,
      'sort_order',pi.sort_order
    ) order by pi.sort_order,pi.id
  ),'[]'::jsonb) into v_items
  from public.proposal_items pi
  where pi.tenant_id=tid and pi.proposal_id=p_proposal_id;

  insert into public.commercial_contracts(
    tenant_id,proposal_id,client_id,template_id,contract_number,version,title,client_name,
    contract_type,service_category,scope,contract_terms,acceptance_terms,payment_method,
    payment_terms,delivery_days,start_forecast,warranty_days,valid_until,items,subtotal,
    discount,total,notes,status,source_snapshot,created_by,
    effective_start,effective_end,renewal_mode,renewal_notice_days,next_action_at,next_action_note
  ) values (
    tid,p.id,p.client_id,p.template_id,
    concat('CTR-',coalesce(p.number::text,upper(substr(replace(p.id::text,'-',''),1,8))),'-V',v_version),
    v_version,p.title,p.client_name,
    coalesce(nullif(tpl.contract_title,''),'Contrato de Prestação de Serviços'),
    coalesce(tpl.category,''),p.scope,
    coalesce(nullif(tpl.contract_terms,''),p.terms),
    coalesce(nullif(tpl.acceptance_terms,''),'O aceite confirma ciência e concordância com o escopo, valores, prazos e condições deste instrumento.'),
    p.payment_method,p.payment_terms,p.delivery_days,p.start_forecast,p.warranty_days,p.valid_until,
    v_items,p.subtotal,p.discount,p.total,p.notes,
    case when p.signed_at is not null then 'signed' else 'draft' end,
    jsonb_build_object(
      'proposal',to_jsonb(p),
      'template',case when tpl.id is null then null else to_jsonb(tpl) end,
      'captured_at',now()
    ),
    auth.uid(),
    coalesce(p.start_forecast,current_date),
    p.valid_until,
    'manual',
    30,
    case when p.valid_until is not null then greatest(current_date,p.valid_until-30) else null end,
    case when p.valid_until is not null then 'Revisar renovação/encerramento do contrato' else '' end
  )
  returning * into v_contract;

  return v_contract;
end;
$contract$;

revoke all on function public.create_contract_snapshot(uuid) from public,anon;
grant execute on function public.create_contract_snapshot(uuid) to authenticated;
