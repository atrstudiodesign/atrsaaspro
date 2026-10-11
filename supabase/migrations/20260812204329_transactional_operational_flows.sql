create or replace function public.record_stock_move(p_product_id uuid,p_kind text,p_quantity numeric,p_project_id uuid default null,p_note text default '') returns jsonb language plpgsql security definer set search_path=public as $$
declare tid uuid; prod public.products%rowtype; mv public.stock_moves%rowtype; delta numeric; total numeric:=0;begin
 tid:=public.current_tenant_id(); if tid is null then raise exception 'Empresa não encontrada'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantidade inválida'; end if;
 if p_kind not in ('entrada','saida','aplicacao') then raise exception 'Tipo de movimento inválido'; end if;
 select * into prod from public.products where id=p_product_id and tenant_id=tid for update; if not found then raise exception 'Produto não encontrado'; end if;
 delta:=case when p_kind='entrada' then p_quantity else -p_quantity end;
 if coalesce(prod.stock,0)+delta<0 then raise exception 'Estoque insuficiente'; end if;
 if p_kind='aplicacao' then
   if p_project_id is null or not exists(select 1 from public.projects where id=p_project_id and tenant_id=tid) then raise exception 'Projeto inválido'; end if;
   total:=coalesce(prod.cost,0)*p_quantity;
 end if;
 insert into public.stock_moves(tenant_id,product_id,product_name,kind,quantity,project_id,note,cost_total) values(tid,prod.id,prod.name,p_kind,p_quantity,p_project_id,nullif(p_note,''),total) returning * into mv;
 update public.products set stock=coalesce(stock,0)+delta where id=prod.id and tenant_id=tid;
 if p_kind='aplicacao' then update public.projects set material_cost=coalesce(material_cost,0)+total where id=p_project_id and tenant_id=tid; end if;
 return to_jsonb(mv);
end$$;

create or replace function public.receive_purchase(p_purchase_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare tid uuid; pur public.purchases%rowtype; prod public.products%rowtype; total numeric; due_date date:=current_date+30;begin
 tid:=public.current_tenant_id(); if tid is null then raise exception 'Empresa não encontrada'; end if;
 select * into pur from public.purchases where id=p_purchase_id and tenant_id=tid for update; if not found then raise exception 'Compra não encontrada'; end if;
 if pur.status='recebido' then raise exception 'Compra já recebida'; end if;
 total:=coalesce(pur.quantity,0)*coalesce(pur.unit_cost,0);
 if pur.product_id is not null then
   select * into prod from public.products where id=pur.product_id and tenant_id=tid for update; if not found then raise exception 'Produto vinculado não encontrado'; end if;
   update public.products set stock=coalesce(stock,0)+coalesce(pur.quantity,0) where id=prod.id;
   insert into public.stock_moves(tenant_id,product_id,product_name,kind,quantity,note,cost_total) values(tid,prod.id,prod.name,'entrada',pur.quantity,'Recebimento — '||pur.description,0);
 end if;
 insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,project_id,client) values(tid,'Compra — '||pur.description,'pagar',total,due_date,'pendente','Compras',pur.project_id,coalesce(pur.supplier,''));
 update public.purchases set status='recebido',received_at=now() where id=pur.id;
 return jsonb_build_object('ok',true,'total',total);
end$$;

create or replace function public.return_rental(p_rental_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare tid uuid; rent public.rentals%rowtype; days int; late_days int; base numeric; fine_value numeric; total_value numeric;begin
 tid:=public.current_tenant_id(); if tid is null then raise exception 'Empresa não encontrada'; end if;
 select * into rent from public.rentals where id=p_rental_id and tenant_id=tid for update; if not found then raise exception 'Locação não encontrada'; end if;
 if rent.status='devolvido' then raise exception 'Locação já devolvida'; end if;
 days:=greatest(1,(rent.end_date-rent.start_date)+1); late_days:=greatest(0,current_date-rent.end_date);
 base:=days*coalesce(rent.daily_rate,0); fine_value:=late_days*coalesce(rent.daily_rate,0)*0.5; total_value:=base+fine_value;
 update public.rentals set status='devolvido',returned_at=now(),late_days=late_days,fine=fine_value,total=total_value where id=rent.id;
 update public.equipments set status='disponivel' where id=rent.equipment_id and tenant_id=tid;
 insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,client) values(tid,'Locação — '||rent.client,'receber',total_value,current_date+7,'pendente','Locação',rent.client);
 return jsonb_build_object('ok',true,'late_days',late_days,'fine',fine_value,'total',total_value);
end$$;

grant execute on function public.record_stock_move(uuid,text,numeric,uuid,text) to authenticated;
grant execute on function public.receive_purchase(uuid) to authenticated;
grant execute on function public.return_rental(uuid) to authenticated;
