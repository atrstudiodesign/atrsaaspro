-- ATR SAAS: self-service onboarding, niche isolation, plan intersection and tenant branding.

insert into public.niches(code,name,description,enabled_modules,field_schema) values
('assistencia_tecnica','Assistência técnica','Ordens de serviço, técnicos, estoque e atendimento.',array['crm','tarefas','financeiro','estoque','atendimento','whatsapp','automacao'],'{}'::jsonb),
('instalacao','Instalação','Projetos de instalação, materiais, equipes e execução.',array['crm','projetos','tarefas','financeiro','estoque','compras','atendimento','automacao'],'{}'::jsonb),
('agencias','Agências','Clientes, projetos, tarefas, atendimento e operação de agência.',array['crm','projetos','tarefas','financeiro','atendimento','whatsapp','automacao'],'{}'::jsonb),
('consultorias','Consultorias','CRM, propostas, projetos, tarefas e relacionamento consultivo.',array['crm','projetos','tarefas','financeiro','atendimento','whatsapp','automacao'],'{}'::jsonb)
on conflict(code) do update set name=excluded.name,description=excluded.description,enabled_modules=excluded.enabled_modules;

update public.niches set name='Engenharia',description='Projetos, Gantt, medições, materiais e execução.',enabled_modules=array['crm','projetos','tarefas','financeiro','estoque','compras','automacao'] where code='engenharia';
update public.niches set description='Produção, estoque, projetos, compras e controle operacional.',enabled_modules=array['crm','projetos','tarefas','financeiro','estoque','compras','automacao'] where code='industria';
update public.niches set description='CRM, projetos, atendimento, tarefas e financeiro.',enabled_modules=array['crm','projetos','tarefas','financeiro','estoque','atendimento','compras','whatsapp','automacao'] where code='servicos';
update public.niches set name='Distribuidoras',description='Vendas, estoque, compras e financeiro.',enabled_modules=array['crm','financeiro','estoque','compras','whatsapp','automacao'] where code='distribuicao';

update public.subscription_plans set features=features||'{"support":true}'::jsonb where code='pro';

create or replace function public.tenant_effective_modules(target_tenant uuid)
returns text[] language sql stable security definer set search_path=public as $$
with tenant_cfg as (
 select t.niche_code,coalesce(t.settings,'{}'::jsonb) settings,coalesce((t.settings->>'subscription_required')::boolean,false) subscription_required
 from public.tenants t where t.id=target_tenant
), niche_cfg as (
 select coalesce(n.enabled_modules,'{}'::text[]) allowed from tenant_cfg t left join public.niches n on n.code=t.niche_code
), requested as (
 select case when jsonb_typeof(t.settings->'enabled_modules')='array' then coalesce(array(select jsonb_array_elements_text(t.settings->'enabled_modules')),'{}'::text[]) else null::text[] end modules,t.subscription_required from tenant_cfg t
), configured as (
 select case when r.modules is null then n.allowed else array(select m from unnest(r.modules)m where m=any(n.allowed)) end modules,r.subscription_required from niche_cfg n cross join requested r
), plan_cfg as (
 select s.status,coalesce(p.features,'{}'::jsonb) features from public.subscriptions s left join public.subscription_plans p on p.id=s.plan_id where s.tenant_id=target_tenant limit 1
)
select case
 when not c.subscription_required then c.modules
 when coalesce((select status from plan_cfg),'')<>'active' then '{}'::text[]
 when coalesce(((select features from plan_cfg)->>'all_modules')::boolean,false) then c.modules
 else array(select m from unnest(c.modules)m where case m
  when 'crm' then coalesce(((select features from plan_cfg)->>'crm')::boolean,false)
  when 'projetos' then coalesce(((select features from plan_cfg)->>'projects')::boolean,false)
  when 'tarefas' then coalesce(((select features from plan_cfg)->>'projects')::boolean,false)
  when 'financeiro' then coalesce(((select features from plan_cfg)->>'finance')::boolean,false)
  when 'atendimento' then coalesce(((select features from plan_cfg)->>'support')::boolean,false)
  when 'estoque' then coalesce(((select features from plan_cfg)->>'inventory')::boolean,false)
  when 'compras' then coalesce(((select features from plan_cfg)->>'inventory')::boolean,false)
  when 'whatsapp' then coalesce(((select features from plan_cfg)->>'whatsapp')::boolean,false)
  when 'automacao' then coalesce(((select features from plan_cfg)->>'automation')::boolean,false)
  when 'locacao' then false else false end)
 end from configured c;
$$;
revoke all on function public.tenant_effective_modules(uuid) from anon;
grant execute on function public.tenant_effective_modules(uuid) to authenticated,service_role;

create or replace function public.tenant_has_permission(target_tenant uuid,permission_key text)
returns boolean language plpgsql stable security definer set search_path=public as $$
declare m_role text;m_permissions jsonb;module_key text;enabled text[];
begin
 if public.is_super_admin() then return true; end if;
 module_key:=case split_part(permission_key,'.',1) when 'crm' then 'crm' when 'clients' then 'clientes' when 'services' then 'servicos' when 'projects' then 'projetos' when 'tasks' then 'tarefas' when 'finance' then 'financeiro' when 'inventory' then 'estoque' when 'support' then 'atendimento' when 'purchases' then 'compras' when 'rentals' then 'locacao' when 'whatsapp' then 'whatsapp' when 'automation' then 'automacao' when 'forms' then 'forms' when 'billing' then 'billing' else split_part(permission_key,'.',1) end;
 if module_key not in ('clientes','servicos','forms','billing','configuracoes','documentos','portal') then enabled:=coalesce(public.tenant_effective_modules(target_tenant),'{}'::text[]);if not(module_key=any(enabled))then return false;end if;end if;
 select m.role,coalesce(m.permissions,'{}'::jsonb) into m_role,m_permissions from public.tenant_memberships m where m.user_id=auth.uid() and m.tenant_id=target_tenant and m.is_active=true limit 1;
 if not found or m_role='client' then return false;end if;if m_role in('owner','admin')then return true;end if;if m_permissions?permission_key then return coalesce((m_permissions->>permission_key)::boolean,false);end if;
 return case m_role
  when 'manager' then permission_key=any(array['crm.read','crm.write','clients.read','clients.write','services.read','services.write','projects.read','projects.write','tasks.read','tasks.write','finance.read','inventory.read','inventory.write','support.read','support.write','purchases.read','purchases.write','rentals.read','rentals.write','whatsapp.read','whatsapp.write','automation.read','automation.write','forms.read','forms.write','billing.read'])
  when 'sales' then permission_key=any(array['crm.read','crm.write','clients.read','clients.write','services.read','projects.read','tasks.read','whatsapp.read','whatsapp.write'])
  when 'operations' then permission_key=any(array['crm.read','clients.read','services.read','projects.read','projects.write','tasks.read','tasks.write','inventory.read','inventory.write','support.read','support.write','purchases.read','purchases.write','rentals.read','rentals.write','whatsapp.read'])
  when 'finance' then permission_key=any(array['crm.read','clients.read','services.read','projects.read','finance.read','finance.write','purchases.read','billing.read'])
  when 'support' then permission_key=any(array['crm.read','clients.read','services.read','projects.read','tasks.read','tasks.write','support.read','support.write','whatsapp.read','whatsapp.write'])
  when 'member' then permission_key=any(array['services.read','projects.read','tasks.read','tasks.write','support.read']) else false end;
end;$$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare new_tenant_id uuid;company_name text;person_name text;niche text;
begin
 company_name:=coalesce(nullif(new.raw_user_meta_data->>'company',''),'Minha empresa');person_name:=coalesce(nullif(new.raw_user_meta_data->>'name',''),split_part(coalesce(new.email,''),'@',1),'Usuário');niche:=coalesce(nullif(new.raw_user_meta_data->>'niche_code',''),'servicos');if not exists(select 1 from public.niches where code=niche)then niche:='servicos';end if;
 insert into public.tenants(name,niche_code,status,email,settings,brand) values(company_name,niche,'trial',coalesce(new.email,''),jsonb_build_object('subscription_required',true,'onboarding_completed',false),jsonb_build_object('accent_color','#00C853','logo_url','')) returning id into new_tenant_id;
 insert into public.profiles(id,tenant_id,active_tenant_id,name,email,role,is_super_admin,permissions) values(new.id,new_tenant_id,new_tenant_id,person_name,coalesce(new.email,''),'admin',false,'{}'::jsonb);
 insert into public.tenant_memberships(tenant_id,user_id,role,is_active,permissions) values(new_tenant_id,new.id,'owner',true,'{}'::jsonb) on conflict(tenant_id,user_id)do update set role='owner',is_active=true;return new;
end;$$;

create or replace function public.protect_tenant_managed_settings() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.role()='authenticated' and not public.is_super_admin() then new.settings:=jsonb_set(coalesce(new.settings,'{}'::jsonb),'{subscription_required}',coalesce(old.settings->'subscription_required','false'::jsonb),true);end if;return new;end;$$;
drop trigger if exists trg_protect_tenant_managed_settings on public.tenants;
create trigger trg_protect_tenant_managed_settings before update of settings on public.tenants for each row execute function public.protect_tenant_managed_settings();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('tenant-branding','tenant-branding',true,2097152,array['image/png','image/jpeg','image/webp']) on conflict(id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

notify pgrst,'reload schema';
