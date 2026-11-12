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
      ('clients.read'),('clients.write'),
      ('services.read'),('services.write'),
      ('projects.read'),('projects.write'),
      ('tasks.read'),('tasks.write'),
      ('finance.read'),('finance.write'),
      ('inventory.read'),('inventory.write'),
      ('support.read'),('support.write'),
      ('purchases.read'),('purchases.write'),
      ('rentals.read'),('rentals.write'),
      ('whatsapp.read'),('whatsapp.write'),
      ('automation.read'),('automation.write'),
      ('forms.read'),('forms.write'),
      ('billing.read'),('billing.write'),
      ('reports.read'),('reports.write')
  )
  select coalesce(jsonb_object_agg(keys.permission_key, public.tenant_has_permission(ctx.tenant_id, keys.permission_key)), '{}'::jsonb)
  from ctx cross join keys;
$$;
