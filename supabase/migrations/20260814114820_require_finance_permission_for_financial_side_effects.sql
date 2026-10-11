create or replace function public.receive_purchase(p_purchase_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  tid uuid;
  pur public.purchases%rowtype;
  prod public.products%rowtype;
  total numeric;
  due_date date := current_date+30;
begin
  tid := public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'purchases.write') or not public.tenant_has_permission(tid,'finance.write') then
    raise exception 'Sem permissão para receber compras e gerar financeiro' using errcode='42501';
  end if;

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
$function$;

create or replace function public.return_rental(p_rental_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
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
  if not public.tenant_has_permission(v_tid,'rentals.write') or not public.tenant_has_permission(v_tid,'finance.write') then
    raise exception 'Sem permissão para devolver locações e gerar financeiro' using errcode='42501';
  end if;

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
$function$;
