revoke execute on function public.protect_tenant_managed_settings() from public, anon, authenticated;
revoke execute on function public.tenant_effective_modules(uuid) from public, anon;
grant execute on function public.tenant_effective_modules(uuid) to authenticated, service_role;
