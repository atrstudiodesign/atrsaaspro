-- Require an active owner/admin membership before allowing tenant management.
-- Super admins remain globally authorized.
create or replace function public.can_manage_tenant(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select public.is_super_admin()
    or exists (
      select 1
      from public.tenant_memberships m
      where m.user_id = auth.uid()
        and m.tenant_id = target_tenant
        and m.is_active = true
        and m.role in ('owner','admin')
    );
$function$;

revoke all on function public.can_manage_tenant(uuid) from public;
revoke execute on function public.can_manage_tenant(uuid) from anon;
grant execute on function public.can_manage_tenant(uuid) to authenticated, service_role;
