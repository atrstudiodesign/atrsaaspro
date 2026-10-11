insert into public.niches(code,name,description,enabled_modules,field_schema) values
('assistencia_tecnica','Assistência técnica','Ordens de serviço, técnicos, estoque e atendimento.',array['crm','tarefas','financeiro','estoque','atendimento','whatsapp','automacao'], '{}'::jsonb),
('instalacao','Instalação','Projetos de instalação, materiais, equipes e execução.',array['crm','projetos','tarefas','financeiro','estoque','compras','atendimento','automacao'], '{}'::jsonb),
('agencias','Agências','Clientes, projetos, tarefas, atendimento e operação de agência.',array['crm','projetos','tarefas','financeiro','atendimento','whatsapp','automacao'], '{}'::jsonb),
('consultorias','Consultorias','CRM, propostas, projetos, tarefas e relacionamento consultivo.',array['crm','projetos','tarefas','financeiro','atendimento','whatsapp','automacao'], '{}'::jsonb)
on conflict (code) do update set name=excluded.name,description=excluded.description,enabled_modules=excluded.enabled_modules;

update public.niches set
 name='Engenharia', description='Projetos, Gantt, medições, materiais e execução.',
 enabled_modules=array['crm','projetos','tarefas','financeiro','estoque','compras','automacao']
where code='engenharia';
update public.niches set description='Produção, estoque, projetos, compras e controle operacional.', enabled_modules=array['crm','projetos','tarefas','financeiro','estoque','compras','automacao'] where code='industria';
update public.niches set description='CRM, projetos, atendimento, tarefas e financeiro.', enabled_modules=array['crm','projetos','tarefas','financeiro','estoque','atendimento','compras','whatsapp','automacao'] where code='servicos';
update public.niches set name='Distribuidoras', description='Vendas, estoque, compras e financeiro.', enabled_modules=array['crm','financeiro','estoque','compras','whatsapp','automacao'] where code='distribuicao';

create or replace function public.tenant_effective_modules(target_tenant uuid)
returns text[]
language sql
stable
security definer
set search_path=public
as $$
  with tenant_cfg as (
    select t.niche_code, coalesce(t.settings,'{}'::jsonb) as settings
    from public.tenants t where t.id=target_tenant
  ), niche_cfg as (
    select coalesce(n.enabled_modules,'{}'::text[]) as allowed
    from tenant_cfg t left join public.niches n on n.code=t.niche_code
  ), requested as (
    select case
      when jsonb_typeof(t.settings->'enabled_modules')='array'
        then coalesce(array(select jsonb_array_elements_text(t.settings->'enabled_modules')),'{}'::text[])
      else null::text[]
    end as modules
    from tenant_cfg t
  )
  select case
    when r.modules is null then n.allowed
    else array(select m from unnest(r.modules) m where m=any(n.allowed))
  end
  from niche_cfg n cross join requested r;
$$;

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
begin
  if public.is_super_admin() then return true; end if;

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

  select m.role, coalesce(m.permissions,'{}'::jsonb)
    into m_role, m_permissions
  from public.tenant_memberships m
  where m.user_id=auth.uid() and m.tenant_id=target_tenant and m.is_active=true
  limit 1;

  if not found or m_role='client' then return false; end if;
  if m_role in ('owner','admin') then return true; end if;
  if m_permissions ? permission_key then return coalesce((m_permissions->>permission_key)::boolean,false); end if;

  return case m_role
    when 'manager' then permission_key = any(array['crm.read','crm.write','clients.read','clients.write','services.read','services.write','projects.read','projects.write','tasks.read','tasks.write','finance.read','inventory.read','inventory.write','support.read','support.write','purchases.read','purchases.write','rentals.read','rentals.write','whatsapp.read','whatsapp.write','automation.read','automation.write','forms.read','forms.write','billing.read'])
    when 'sales' then permission_key = any(array['crm.read','crm.write','clients.read','clients.write','services.read','projects.read','tasks.read','whatsapp.read','whatsapp.write'])
    when 'operations' then permission_key = any(array['crm.read','clients.read','services.read','projects.read','projects.write','tasks.read','tasks.write','inventory.read','inventory.write','support.read','support.write','purchases.read','purchases.write','rentals.read','rentals.write','whatsapp.read'])
    when 'finance' then permission_key = any(array['crm.read','clients.read','services.read','projects.read','finance.read','finance.write','purchases.read','billing.read'])
    when 'support' then permission_key = any(array['crm.read','clients.read','services.read','projects.read','tasks.read','tasks.write','support.read','support.write','whatsapp.read','whatsapp.write'])
    when 'member' then permission_key = any(array['services.read','projects.read','tasks.read','tasks.write','support.read'])
    else false
  end;
end;
$$;

revoke all on function public.tenant_effective_modules(uuid) from anon;
grant execute on function public.tenant_effective_modules(uuid) to authenticated, service_role;
notify pgrst,'reload schema';
