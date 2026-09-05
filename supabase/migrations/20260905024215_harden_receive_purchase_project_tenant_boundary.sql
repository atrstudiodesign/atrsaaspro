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

  if pur.project_id is not null and not exists (
    select 1 from public.projects where id=pur.project_id and tenant_id=tid
  ) then
    raise exception 'Projeto vinculado não pertence a esta empresa' using errcode='42501';
  end if;

  total := coalesce(pur.quantity,0)*coalesce(pur.unit_cost,0);

  if pur.product_id is not null then
    select * into prod from public.products where id=pur.product_id and tenant_id=tid for update;
    if not found then raise exception 'Produto vinculado não encontrado'; end if;
    update public.products set stock=coalesce(stock,0)+coalesce(pur.quantity,0) where id=prod.id and tenant_id=tid;
    insert into public.stock_moves(tenant_id,product_id,product_name,kind,quantity,note,cost_total)
    values(tid,prod.id,prod.name,'entrada',pur.quantity,'Recebimento — '||pur.description,0);
  end if;

  insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,project_id,client)
  values(tid,'Compra — '||pur.description,'pagar',total,due_date,'pendente','Compras',pur.project_id,coalesce(pur.supplier,''));
  update public.purchases set status='recebido',received_at=now() where id=pur.id and tenant_id=tid;
  return jsonb_build_object('ok',true,'total',total);
end;
$function$;

revoke all on function public.receive_purchase(uuid) from public, anon;
grant execute on function public.receive_purchase(uuid) to authenticated, service_role;
