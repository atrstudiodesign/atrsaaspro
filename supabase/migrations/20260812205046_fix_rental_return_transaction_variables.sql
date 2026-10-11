create or replace function public.return_rental(p_rental_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare
 v_tid uuid;
 v_rent public.rentals%rowtype;
 v_days int;
 v_late_days int;
 v_base numeric;
 v_fine numeric;
 v_total numeric;
begin
 v_tid:=public.current_tenant_id();
 if v_tid is null then raise exception 'Empresa não encontrada'; end if;
 select * into v_rent from public.rentals where id=p_rental_id and tenant_id=v_tid for update;
 if not found then raise exception 'Locação não encontrada'; end if;
 if v_rent.status='devolvido' then raise exception 'Locação já devolvida'; end if;
 v_days:=greatest(1,(v_rent.end_date-v_rent.start_date)+1);
 v_late_days:=greatest(0,current_date-v_rent.end_date);
 v_base:=v_days*coalesce(v_rent.daily_rate,0);
 v_fine:=v_late_days*coalesce(v_rent.daily_rate,0)*0.5;
 v_total:=v_base+v_fine;
 update public.rentals set status='devolvido',returned_at=now(),late_days=v_late_days,fine=v_fine,total=v_total where id=v_rent.id and tenant_id=v_tid;
 update public.equipments set status='disponivel' where id=v_rent.equipment_id and tenant_id=v_tid;
 insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,client) values(v_tid,'Locação — '||v_rent.client,'receber',v_total,current_date+7,'pendente','Locação',v_rent.client);
 return jsonb_build_object('ok',true,'late_days',v_late_days,'fine',v_fine,'total',v_total);
end$$;
grant execute on function public.return_rental(uuid) to authenticated;
