revoke execute on function public.can_manage_tenant(uuid) from public;
revoke execute on function public.convert_opportunity(uuid) from public;
revoke execute on function public.receive_purchase(uuid) from public;
revoke execute on function public.record_stock_move(uuid,text,numeric,uuid,text) from public;
revoke execute on function public.return_rental(uuid) from public;

grant execute on function public.can_manage_tenant(uuid) to authenticated, service_role;
grant execute on function public.convert_opportunity(uuid) to authenticated, service_role;
grant execute on function public.receive_purchase(uuid) to authenticated, service_role;
grant execute on function public.record_stock_move(uuid,text,numeric,uuid,text) to authenticated, service_role;
grant execute on function public.return_rental(uuid) to authenticated, service_role;
