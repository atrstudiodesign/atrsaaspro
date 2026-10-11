create or replace function public.convert_opportunity(p_opportunity_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare tid uuid; opp public.opportunities%rowtype; proj public.projects%rowtype; inv public.finance%rowtype; task_count int:=0;begin
 tid:=public.current_tenant_id(); if tid is null then raise exception 'Empresa não encontrada'; end if;
 select * into opp from public.opportunities where id=p_opportunity_id and tenant_id=tid for update; if not found then raise exception 'Oportunidade não encontrada'; end if;
 if opp.project_id is not null then raise exception 'Oportunidade já convertida em projeto'; end if;
 insert into public.projects(tenant_id,name,client,status,budget,material_cost,labor_cost,expenses,start_date,opportunity_id) values(tid,opp.title,opp.client,'planejamento',coalesce(opp.value,0),0,0,0,current_date,opp.id) returning * into proj;
 insert into public.tasks(tenant_id,title,project_id,assignee,priority,status,hours,description)
 select tid,title,proj.id,coalesce((select name from public.profiles where id=auth.uid()),''),priority,'todo',0,'Gerado automaticamente pela conversão da oportunidade'
 from (values ('Kick-off com cliente','alta'),('Levantamento de materiais','media'),('Execução','media'),('Vistoria final','media')) as x(title,priority);
 get diagnostics task_count=row_count;
 insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,project_id,client) values(tid,'Faturamento — '||opp.title,'receber',coalesce(opp.value,0),current_date+30,'pendente','Vendas',proj.id,coalesce(opp.client,'')) returning * into inv;
 update public.opportunities set stage='venda',project_id=proj.id where id=opp.id;
 return jsonb_build_object('project',to_jsonb(proj),'tasks_created',task_count,'invoice_id',inv.id,'opportunity',jsonb_build_object('id',opp.id,'title',opp.title,'client',opp.client,'value',opp.value,'project_id',proj.id));
end$$;
grant execute on function public.convert_opportunity(uuid) to authenticated;
