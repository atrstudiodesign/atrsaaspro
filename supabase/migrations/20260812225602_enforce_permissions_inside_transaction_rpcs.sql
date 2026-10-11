create or replace function public.convert_opportunity(p_opportunity_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  tid uuid;
  opp public.opportunities%rowtype;
  proj public.projects%rowtype;
  inv public.finance%rowtype;
  task_count int := 0;
begin
  tid := public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'crm.write') then raise exception 'Sem permissão para converter oportunidades' using errcode='42501'; end if;

  select * into opp from public.opportunities where id=p_opportunity_id and tenant_id=tid for update;
  if not found then raise exception 'Oportunidade não encontrada'; end if;
  if opp.project_id is not null then raise exception 'Oportunidade já convertida em projeto'; end if;

  insert into public.projects(tenant_id,name,client,status,budget,material_cost,labor_cost,expenses,start_date,opportunity_id)
  values(tid,opp.title,opp.client,'planejamento',coalesce(opp.value,0),0,0,0,current_date,opp.id)
  returning * into proj;

  insert into public.tasks(tenant_id,title,project_id,assignee,priority,status,hours,description)
  select tid,title,proj.id,coalesce((select name from public.profiles where id=auth.uid()),''),priority,'todo',0,'Gerado automaticamente pela conversão da oportunidade'
  from (values ('Kick-off com cliente','alta'),('Levantamento de materiais','media'),('Execução','media'),('Vistoria final','media')) as x(title,priority);
  get diagnostics task_count=row_count;

  insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,project_id,client)
  values(tid,'Faturamento — '||opp.title,'receber',coalesce(opp.value,0),current_date+30,'pendente','Vendas',proj.id,coalesce(opp.client,''))
  returning * into inv;

  update public.opportunities set stage='venda',project_id=proj.id where id=opp.id;
  return jsonb_build_object('project',to_jsonb(proj),'tasks_created',task_count,'invoice_id',inv.id,'opportunity',jsonb_build_object('id',opp.id,'title',opp.title,'client',opp.client,'value',opp.value,'project_id',proj.id));
end;
$$;

create or replace function public.record_stock_move(p_product_id uuid, p_kind text, p_quantity numeric, p_project_id uuid default null, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  tid uuid;
  prod public.products%rowtype;
  mv public.stock_moves%rowtype;
  delta numeric;
  total numeric := 0;
begin
  tid := public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'inventory.write') then raise exception 'Sem permissão para movimentar estoque' using errcode='42501'; end if;
  if p_quantity is null or p_quantity<=0 then raise exception 'Quantidade inválida'; end if;
  if p_kind not in ('entrada','saida','aplicacao') then raise exception 'Tipo de movimento inválido'; end if;

  select * into prod from public.products where id=p_product_id and tenant_id=tid for update;
  if not found then raise exception 'Produto não encontrado'; end if;

  delta := case when p_kind='entrada' then p_quantity else -p_quantity end;
  if coalesce(prod.stock,0)+delta<0 then raise exception 'Estoque insuficiente'; end if;

  if p_kind='aplicacao' then
    if p_project_id is null or not exists(select 1 from public.projects where id=p_project_id and tenant_id=tid) then raise exception 'Projeto inválido'; end if;
    total := coalesce(prod.cost,0)*p_quantity;
  end if;

  insert into public.stock_moves(tenant_id,product_id,product_name,kind,quantity,project_id,note,cost_total)
  values(tid,prod.id,prod.name,p_kind,p_quantity,p_project_id,nullif(p_note,''),total)
  returning * into mv;
  update public.products set stock=coalesce(stock,0)+delta where id=prod.id and tenant_id=tid;
  if p_kind='aplicacao' then update public.projects set material_cost=coalesce(material_cost,0)+total where id=p_project_id and tenant_id=tid; end if;
  return to_jsonb(mv);
end;
$$;

create or replace function public.receive_purchase(p_purchase_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  tid uuid;
  pur public.purchases%rowtype;
  prod public.products%rowtype;
  total numeric;
  due_date date := current_date+30;
begin
  tid := public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'purchases.write') then raise exception 'Sem permissão para receber compras' using errcode='42501'; end if;

  select * into pur from public.purchases where id=p_purchase_id and tenant_id=tid for update;
  if not found then raise exception 'Compra não encontrada'; end if;
  if pur.status='recebido' then raise exception 'Compra já recebida'; end if;
  total := coalesce(pur.quantity,0)*coalesce(pur.unit_cost,0);

  if pur.product_id is not null then
    select * into prod from public.products where id=pur.product_id and tenant_id=tid for update;
    if not found then raise exception 'Produto vinculado não encontrado'; end if;
    update public.products set stock=coalesce(stock,0)+coalesce(pur.quantity,0) where id=prod.id;
    insert into public.stock_moves(tenant_id,product_id,product_name,kind,quantity,note,cost_total)
    values(tid,prod.id,prod.name,'entrada',pur.quantity,'Recebimento — '||pur.description,0);
  end if;

  insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,project_id,client)
  values(tid,'Compra — '||pur.description,'pagar',total,due_date,'pendente','Compras',pur.project_id,coalesce(pur.supplier,''));
  update public.purchases set status='recebido',received_at=now() where id=pur.id;
  return jsonb_build_object('ok',true,'total',total);
end;
$$;

create or replace function public.return_rental(p_rental_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_tid uuid;
  v_rent public.rentals%rowtype;
  v_days int;
  v_late_days int;
  v_base numeric;
  v_fine numeric;
  v_total numeric;
begin
  v_tid := public.current_tenant_id();
  if v_tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(v_tid,'rentals.write') then raise exception 'Sem permissão para devolver locações' using errcode='42501'; end if;

  select * into v_rent from public.rentals where id=p_rental_id and tenant_id=v_tid for update;
  if not found then raise exception 'Locação não encontrada'; end if;
  if v_rent.status='devolvido' then raise exception 'Locação já devolvida'; end if;

  v_days := greatest(1,(v_rent.end_date-v_rent.start_date)+1);
  v_late_days := greatest(0,current_date-v_rent.end_date);
  v_base := v_days*coalesce(v_rent.daily_rate,0);
  v_fine := v_late_days*coalesce(v_rent.daily_rate,0)*0.5;
  v_total := v_base+v_fine;

  update public.rentals set status='devolvido',returned_at=now(),late_days=v_late_days,fine=v_fine,total=v_total where id=v_rent.id and tenant_id=v_tid;
  update public.equipments set status='disponivel' where id=v_rent.equipment_id and tenant_id=v_tid;
  insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,client)
  values(v_tid,'Locação — '||v_rent.client,'receber',v_total,current_date+7,'pendente','Locação',v_rent.client);
  return jsonb_build_object('ok',true,'late_days',v_late_days,'fine',v_fine,'total',v_total);
end;
$$;

revoke execute on function public.convert_opportunity(uuid) from public, anon;
revoke execute on function public.record_stock_move(uuid,text,numeric,uuid,text) from public, anon;
revoke execute on function public.receive_purchase(uuid) from public, anon;
revoke execute on function public.return_rental(uuid) from public, anon;
grant execute on function public.convert_opportunity(uuid) to authenticated, service_role;
grant execute on function public.record_stock_move(uuid,text,numeric,uuid,text) to authenticated, service_role;
grant execute on function public.receive_purchase(uuid) to authenticated, service_role;
grant execute on function public.return_rental(uuid) to authenticated, service_role;
