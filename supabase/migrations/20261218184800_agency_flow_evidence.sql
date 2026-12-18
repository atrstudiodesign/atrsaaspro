-- Read-only evidence; no finance mutations or monetary sum.
create function public.agency_flow_evidence_v1(p_tenant uuid,p_financial boolean)
returns jsonb language sql stable security definer set search_path=''
as $$
with cohort as (
  select p.id,p.opportunity_id
  from public.proposals p
  where p.tenant_id=p_tenant and p.archived_at is null
    and p.created_at >= now() - interval '90 days'
),
linked as (
 select c.id,c.opportunity_id from cohort c
 join public.opportunities o on o.id=c.opportunity_id and o.tenant_id=p_tenant
),
signed as (
 select l.opportunity_id,sc.id
 from linked l join public.commercial_contracts sc on sc.proposal_id=l.id and sc.tenant_id=p_tenant
 where sc.archived_at is null and sc.signed_at is not null and sc.status='signed'
),
unambiguous as (
 select opportunity_id from signed group by opportunity_id having count(distinct id)=1
),
project_scope as (
 select p.id,p.opportunity_id
 from public.projects p join unambiguous u on u.opportunity_id=p.opportunity_id
 where p.tenant_id=p_tenant and p_financial is true
),
receipts as (
 select f.asaas_payment_id
 from public.finance f
 join project_scope p on p.id=f.project_id
 where p_financial is true and f.tenant_id=p_tenant and f.kind='receber' and f.status='pago'
 and f.amount>0 and f.asaas_status='RECEIVED' and f.asaas_synced_at is not null
 and nullif(btrim(f.asaas_payment_id),'') is not null
 and not exists(
   select 1 from public.finance dup where dup.tenant_id=p_tenant
   and dup.asaas_payment_id=f.asaas_payment_id and dup.id<>f.id
 )
)
select jsonb_build_object(
 'window_days',90,'count_proposals',(select count(*) from cohort),
 'count_linked_proposals',(select count(*) from linked),
 'count_signed_contracts',(select count(*) from signed),
 'receipt_access',p_financial is true,
 'count_receipts',case when p_financial is true then (select count(*) from receipts) else null end
);
$$;
revoke all on function public.agency_flow_evidence_v1(uuid,boolean) from public, anon, authenticated, service_role;
grant execute on function public.agency_flow_evidence_v1(uuid,boolean) to service_role;
