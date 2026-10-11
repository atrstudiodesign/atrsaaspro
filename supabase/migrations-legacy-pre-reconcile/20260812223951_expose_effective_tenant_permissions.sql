create or replace function public.current_tenant_permissions()
returns jsonb
language sql
stable
security definer
set search_path=public
as $$
  with ctx as (select public.current_tenant_id() as tenant_id),
  keys(permission_key) as (
    values
      ('crm.read'),('crm.write'),
      ('projects.read'),('projects.write'),
      ('tasks.read'),('tasks.write'),
      ('finance.read'),('finance.write'),
      ('inventory.read'),('inventory.write'),
      ('support.read'),('support.write'),
      ('purchases.read'),('purchases.write'),
      ('rentals.read'),('rentals.write'),
      ('automation.read'),('automation.write')
  )
  select coalesce(jsonb_object_agg(keys.permission_key, public.tenant_has_permission(ctx.tenant_id, keys.permission_key)), '{}'::jsonb)
  from ctx cross join keys;
$$;
revoke execute on function public.current_tenant_permissions() from public, anon;
grant execute on function public.current_tenant_permissions() to authenticated, service_role;
