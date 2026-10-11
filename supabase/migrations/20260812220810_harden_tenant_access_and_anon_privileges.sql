create or replace function public.user_can_access_tenant(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or exists(
    select 1
    from public.tenant_memberships m
    where m.user_id = auth.uid()
      and m.tenant_id = target_tenant
      and m.is_active = true
      and m.role <> 'client'
  )
$$;

revoke execute on function public.user_can_access_tenant(uuid) from anon;
revoke execute on function public.can_manage_tenant(uuid) from anon;
revoke execute on function public.current_tenant_id() from anon;
revoke execute on function public.is_super_admin() from anon;
revoke execute on function public.dashboard_summary() from anon;
revoke execute on function public.convert_opportunity(uuid) from anon;
revoke execute on function public.receive_purchase(uuid) from anon;
revoke execute on function public.record_stock_move(uuid,text,numeric,uuid,text) from anon;
revoke execute on function public.return_rental(uuid) from anon;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

notify pgrst, 'reload schema';
