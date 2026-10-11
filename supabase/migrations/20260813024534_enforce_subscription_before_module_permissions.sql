create or replace function public.tenant_has_permission(target_tenant uuid, permission_key text)
returns boolean
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  m_role text;
  m_permissions jsonb;
  module_key text;
  enabled text[];
  subscription_required boolean := false;
  subscription_status text := '';
begin
  if public.is_super_admin() then return true; end if;

  select coalesce((t.settings->>'subscription_required')::boolean,false)
    into subscription_required
  from public.tenants t where t.id=target_tenant;

  if subscription_required and split_part(permission_key,'.',1) <> 'billing' then
    select coalesce(s.status,'') into subscription_status
    from public.subscriptions s where s.tenant_id=target_tenant limit 1;
    if coalesce(subscription_status,'') <> 'active' then return false; end if;
  end if;

  module_key := case split_part(permission_key,'.',1)
    when 'crm' then 'crm'
    when 'clients' then 'clientes'
    when 'services' then 'servicos'
    when 'projects' then 'projetos'
    when 'tasks' then 'tarefas'
    when 'finance' then 'financeiro'
    when 'inventory' then 'estoque'
    when 'support' then 'atendimento'
    when 'purchases' then 'compras'
    when 'rentals' then 'locacao'
    when 'whatsapp' then 'whatsapp'
    when 'automation' then 'automacao'
    when 'forms' then 'forms'
    when 'billing' then 'billing'
    else split_part(permission_key,'.',1)
  end;

  if module_key not in ('clientes','servicos','forms','billing','configuracoes','documentos','portal') then
    enabled := coalesce(public.tenant_effective_modules(target_tenant),'{}'::text[]);
    if not (module_key = any(enabled)) then return false; end if;
  end if;

  select m.role,coalesce(m.permissions,'{}'::jsonb)
    into m_role,m_permissions
  from public.tenant_memberships m
  where m.user_id=auth.uid() and m.tenant_id=target_tenant and m.is_active=true
  limit 1;

  if not found or m_role='client' then return false; end if;
  if m_role in ('owner','admin') then return true; end if;
  if m_permissions ? permission_key then return coalesce((m_permissions->>permission_key)::boolean,false); end if;

  return case m_role
    when 'manager' then permission_key=any(array['crm.read','crm.write','clients.read','clients.write','services.read','services.write','projects.read','projects.write','tasks.read','tasks.write','finance.read','inventory.read','inventory.write','support.read','support.write','purchases.read','purchases.write','rentals.read','rentals.write','whatsapp.read','whatsapp.write','automation.read','automation.write','forms.read','forms.write','billing.read'])
    when 'sales' then permission_key=any(array['crm.read','crm.write','clients.read','clients.write','services.read','projects.read','tasks.read','whatsapp.read','whatsapp.write'])
    when 'operations' then permission_key=any(array['crm.read','clients.read','services.read','projects.read','projects.write','tasks.read','tasks.write','inventory.read','inventory.write','support.read','support.write','purchases.read','purchases.write','rentals.read','rentals.write','whatsapp.read'])
    when 'finance' then permission_key=any(array['crm.read','clients.read','services.read','projects.read','finance.read','finance.write','purchases.read','billing.read'])
    when 'support' then permission_key=any(array['crm.read','clients.read','services.read','projects.read','tasks.read','tasks.write','support.read','support.write','whatsapp.read','whatsapp.write'])
    when 'member' then permission_key=any(array['services.read','projects.read','tasks.read','tasks.write','support.read'])
    else false
  end;
end;
$$;
notify pgrst,'reload schema';
