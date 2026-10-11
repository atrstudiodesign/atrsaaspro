alter function public.current_tenant_id() security definer;
alter function public.is_super_admin() security definer;
alter function public.user_can_access_tenant(uuid) security definer;
alter function public.can_manage_tenant(uuid) security definer;
alter function public.tenant_effective_modules(uuid) security definer;
alter function public.tenant_has_permission(uuid, text) security definer;

alter function public.current_tenant_permissions() security invoker;
alter function public.dashboard_summary() security invoker;

revoke execute on function public.current_tenant_id() from anon;
revoke execute on function public.is_super_admin() from anon;
revoke execute on function public.user_can_access_tenant(uuid) from anon;
revoke execute on function public.can_manage_tenant(uuid) from anon;
revoke execute on function public.tenant_effective_modules(uuid) from anon;
revoke execute on function public.tenant_has_permission(uuid, text) from anon;
revoke execute on function public.current_tenant_permissions() from anon;
revoke execute on function public.dashboard_summary() from anon;

grant execute on function public.current_tenant_id() to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.user_can_access_tenant(uuid) to authenticated;
grant execute on function public.can_manage_tenant(uuid) to authenticated;
grant execute on function public.tenant_effective_modules(uuid) to authenticated;
grant execute on function public.tenant_has_permission(uuid, text) to authenticated;
grant execute on function public.current_tenant_permissions() to authenticated;
grant execute on function public.dashboard_summary() to authenticated;
