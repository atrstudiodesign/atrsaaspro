create or replace function public.record_stock_move(p_product_id uuid, p_kind text, p_quantity numeric, p_project_id uuid default null::uuid, p_note text default ''::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  tid uuid;
  prod public.products%rowtype;
  mv public.stock_moves%rowtype;
  delta numeric;
  total numeric := 0;
begin
  tid := public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'inventory.write') then
    raise exception 'Sem permissão para movimentar estoque' using errcode='42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'Quantidade inválida'; end if;
  if p_kind not in ('entrada','saida','aplicacao') then raise exception 'Tipo de movimento inválido'; end if;

  select * into prod
  from public.products
  where id=p_product_id and tenant_id=tid
  for update;
  if not found then raise exception 'Produto não encontrado'; end if;

  if p_project_id is not null and not exists (
    select 1 from public.projects where id=p_project_id and tenant_id=tid
  ) then
    raise exception 'Projeto inválido para esta empresa';
  end if;

  delta := case when p_kind='entrada' then p_quantity else -p_quantity end;
  if coalesce(prod.stock,0)+delta < 0 then raise exception 'Estoque insuficiente'; end if;

  if p_kind='aplicacao' then
    if not public.tenant_has_permission(tid,'projects.write') then
      raise exception 'Sem permissão para lançar custo em projeto' using errcode='42501';
    end if;
    if p_project_id is null then raise exception 'Projeto obrigatório para aplicação'; end if;
    total := coalesce(prod.cost,0)*p_quantity;
  end if;

  insert into public.stock_moves(tenant_id,product_id,product_name,kind,quantity,project_id,note,cost_total)
  values(tid,prod.id,prod.name,p_kind,p_quantity,p_project_id,nullif(p_note,''),total)
  returning * into mv;

  update public.products
  set stock=coalesce(stock,0)+delta
  where id=prod.id and tenant_id=tid;

  if p_kind='aplicacao' then
    update public.projects
    set material_cost=coalesce(material_cost,0)+total
    where id=p_project_id and tenant_id=tid;
  end if;

  return to_jsonb(mv);
end;
$function$;

revoke all on function public.record_stock_move(uuid,text,numeric,uuid,text) from public;
revoke all on function public.record_stock_move(uuid,text,numeric,uuid,text) from anon;
grant execute on function public.record_stock_move(uuid,text,numeric,uuid,text) to authenticated;
grant execute on function public.record_stock_move(uuid,text,numeric,uuid,text) to service_role;
