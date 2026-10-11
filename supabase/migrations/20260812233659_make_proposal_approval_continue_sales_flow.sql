create or replace function public.convert_opportunity_internal(p_opportunity_id uuid,p_tenant_id uuid,p_actor_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare opp public.opportunities%rowtype; proj public.projects%rowtype; inv public.finance%rowtype; task_count int:=0; actor_name text:='';
begin
  select * into opp from public.opportunities where id=p_opportunity_id and tenant_id=p_tenant_id for update;
  if not found then raise exception 'Oportunidade não encontrada'; end if;
  if opp.project_id is not null then
    select * into proj from public.projects where id=opp.project_id and tenant_id=p_tenant_id;
    return jsonb_build_object('project',to_jsonb(proj),'tasks_created',0,'already_converted',true,'opportunity',jsonb_build_object('id',opp.id,'project_id',opp.project_id));
  end if;
  if p_actor_id is not null then select coalesce(name,'') into actor_name from public.profiles where id=p_actor_id; end if;
  insert into public.projects(tenant_id,name,client,client_id,status,budget,material_cost,labor_cost,expenses,start_date,opportunity_id)
  values(p_tenant_id,opp.title,opp.client,opp.client_id,'planejamento',coalesce(opp.value,0),0,0,0,current_date,opp.id) returning * into proj;
  insert into public.tasks(tenant_id,title,project_id,assignee,priority,status,hours,description)
  select p_tenant_id,title,proj.id,actor_name,priority,'todo',0,'Gerado automaticamente pela conversão da oportunidade'
  from (values ('Kick-off com cliente','alta'),('Levantamento de materiais','media'),('Execução','media'),('Vistoria final','media')) as x(title,priority);
  get diagnostics task_count=row_count;
  insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,project_id,client,client_id)
  values(p_tenant_id,'Faturamento — '||opp.title,'receber',coalesce(opp.value,0),current_date+30,'pendente','Vendas',proj.id,coalesce(opp.client,''),opp.client_id) returning * into inv;
  update public.opportunities set stage='venda',project_id=proj.id where id=opp.id;
  return jsonb_build_object('project',to_jsonb(proj),'tasks_created',task_count,'invoice_id',inv.id,'already_converted',false,'opportunity',jsonb_build_object('id',opp.id,'title',opp.title,'client',opp.client,'value',opp.value,'project_id',proj.id));
end;$$;
revoke all on function public.convert_opportunity_internal(uuid,uuid,uuid) from public,anon,authenticated;

create or replace function public.convert_opportunity(p_opportunity_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare tid uuid;
begin
  tid:=public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'crm.write') then raise exception 'Sem permissão para converter oportunidades' using errcode='42501'; end if;
  return public.convert_opportunity_internal(p_opportunity_id,tid,auth.uid());
end;$$;
revoke all on function public.convert_opportunity(uuid) from public,anon;
grant execute on function public.convert_opportunity(uuid) to authenticated;

create or replace function public.proposal_approved_continue_flow() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status='approved' and old.status is distinct from new.status and new.opportunity_id is not null then
    perform public.convert_opportunity_internal(new.opportunity_id,new.tenant_id,auth.uid());
  end if;
  return new;
end;$$;
revoke all on function public.proposal_approved_continue_flow() from public,anon,authenticated;
drop trigger if exists trg_proposal_approved_continue_flow on public.proposals;
create trigger trg_proposal_approved_continue_flow after update of status on public.proposals for each row execute function public.proposal_approved_continue_flow();

create or replace function public.approve_proposal(p_proposal_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare tid uuid; prop public.proposals%rowtype; opp public.opportunities%rowtype;
begin
  tid:=public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'crm.write') then raise exception 'Sem permissão para aprovar propostas' using errcode='42501'; end if;
  select * into prop from public.proposals where id=p_proposal_id and tenant_id=tid for update;
  if not found then raise exception 'Proposta não encontrada'; end if;
  if prop.status<>'approved' then update public.proposals set status='approved',approved_at=now() where id=prop.id returning * into prop; end if;
  if prop.opportunity_id is not null then select * into opp from public.opportunities where id=prop.opportunity_id and tenant_id=tid; end if;
  return jsonb_build_object('proposal',to_jsonb(prop),'project_id',opp.project_id,'already_approved',prop.approved_at is not null);
end;$$;
revoke all on function public.approve_proposal(uuid) from public,anon;
grant execute on function public.approve_proposal(uuid) to authenticated;
notify pgrst,'reload schema';
