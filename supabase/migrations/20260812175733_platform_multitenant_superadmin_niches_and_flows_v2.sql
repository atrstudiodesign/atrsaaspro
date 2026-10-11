create extension if not exists pgcrypto;

alter table public.tenants add column if not exists niche_code text not null default 'servicos';
alter table public.tenants add column if not exists status text not null default 'active' check (status in ('trial','active','past_due','suspended','cancelled'));
alter table public.tenants add column if not exists legal_name text default '';
alter table public.tenants add column if not exists tax_id text default '';
alter table public.tenants add column if not exists phone text default '';
alter table public.tenants add column if not exists email text default '';
alter table public.tenants add column if not exists address jsonb not null default '{}'::jsonb;
alter table public.tenants add column if not exists brand jsonb not null default '{}'::jsonb;
alter table public.tenants add column if not exists settings jsonb not null default '{}'::jsonb;

alter table public.profiles add column if not exists is_super_admin boolean not null default false;
alter table public.profiles add column if not exists permissions jsonb not null default '{}'::jsonb;

create table if not exists public.niches (
  code text primary key,
  name text not null,
  description text default '',
  enabled_modules text[] not null default '{}',
  field_schema jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

insert into public.niches(code,name,description,enabled_modules,field_schema) values
('servicos','Serviços','Empresas de serviços, manutenção, assistência e consultoria',array['crm','projetos','tarefas','financeiro','estoque','atendimento','compras','automacao'],jsonb_build_object('client_fields',array['document','phone','email','address'],'project_fields',array['service_location','technician','sla'])),
('marketing','Marketing e Agências','Agências, tráfego, SEO, social media e produção digital',array['crm','projetos','tarefas','financeiro','atendimento','automacao'],jsonb_build_object('client_fields',array['brand','website','socials'],'project_fields',array['channels','campaign_objective','monthly_budget'])),
('industria','Indústria','Produção, materiais, engenharia e operação industrial',array['crm','projetos','tarefas','financeiro','estoque','compras','automacao'],jsonb_build_object('project_fields',array['plant','technical_standard','production_order'])),
('engenharia','Engenharia e Obras','Projetos técnicos, obras, medições, materiais e equipes',array['crm','projetos','tarefas','financeiro','estoque','compras','automacao'],jsonb_build_object('project_fields',array['site_address','engineer','art_number','measurement_cycle'])),
('comercio','Comércio','Vendas, estoque, compras, atendimento e financeiro',array['crm','financeiro','estoque','atendimento','compras','automacao'],jsonb_build_object('client_fields',array['document','phone','email'],'product_fields',array['barcode','brand','supplier'])),
('distribuicao','Distribuidores','Carteira comercial, estoque, compras, pedidos e entregas',array['crm','financeiro','estoque','compras','automacao'],jsonb_build_object('client_fields',array['route','seller','credit_limit'],'product_fields',array['barcode','case_pack','brand'])),
('locacao','Locação','Equipamentos, contratos, disponibilidade, devoluções e cobrança',array['crm','financeiro','estoque','atendimento','locacao','automacao'],jsonb_build_object('equipment_fields',array['serial','maintenance_cycle','deposit_value'])),
('financeiro','Financeiro e Consultoria','Consultorias financeiras, contábeis e administrativas',array['crm','projetos','tarefas','financeiro','atendimento','automacao'],jsonb_build_object('client_fields',array['document','regime','contact'],'project_fields',array['competence','deliverables']))
on conflict (code) do update set name=excluded.name,description=excluded.description,enabled_modules=excluded.enabled_modules,field_schema=excluded.field_schema;

create table if not exists public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','manager','sales','operations','finance','support','member','client')),
  permissions jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(tenant_id,user_id)
);

insert into public.tenant_memberships(tenant_id,user_id,role,is_active)
select tenant_id,id,case when role='admin' then 'owner' else 'member' end,true from public.profiles
on conflict (tenant_id,user_id) do nothing;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select p.is_super_admin from public.profiles p where p.id=auth.uid()),false)
$$;

create or replace function public.user_can_access_tenant(target_tenant uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select public.is_super_admin() or exists(
    select 1 from public.tenant_memberships m
    where m.user_id=auth.uid() and m.tenant_id=target_tenant and m.is_active=true
  )
$$;

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  kind text not null default 'company' check (kind in ('person','company')),
  name text not null,
  legal_name text default '',
  tax_id text default '',
  email text default '',
  phone text default '',
  whatsapp text default '',
  address jsonb not null default '{}'::jsonb,
  niche_data jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}',
  notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  code text not null,
  name text not null,
  category text not null default 'Serviços',
  description text default '',
  unit text not null default 'serviço',
  base_price numeric(14,2) not null default 0,
  recurring boolean not null default false,
  active boolean not null default true,
  source text not null default 'manual',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(tenant_id,code)
);

create table if not exists public.proposals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  number bigint generated by default as identity,
  title text not null,
  client_name text not null,
  status text not null default 'draft' check (status in ('draft','sent','viewed','approved','rejected','expired')),
  valid_until date,
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  notes text default '',
  terms text default '',
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.proposal_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  proposal_id uuid not null references public.proposals(id) on delete cascade,
  service_id uuid references public.service_catalog(id) on delete set null,
  description text not null,
  quantity numeric(14,3) not null default 1,
  unit_price numeric(14,2) not null default 0,
  total numeric(14,2) generated always as (quantity * unit_price) stored,
  sort_order integer not null default 0
);

create table if not exists public.service_orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  ticket_id uuid references public.tickets(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  number bigint generated by default as identity,
  title text not null,
  client_name text not null,
  status text not null default 'open' check (status in ('open','scheduled','in_progress','waiting','done','cancelled')),
  technician text default '',
  scheduled_at timestamptz,
  service_address jsonb not null default '{}'::jsonb,
  problem_reported text default '',
  diagnosis text default '',
  solution text default '',
  notes text default '',
  signature jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.workflow_rules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  module text not null,
  trigger_event text not null,
  conditions jsonb not null default '{}'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  mode text not null default 'automatic' check (mode in ('automatic','manual','approval')),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  rule_id uuid references public.workflow_rules(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  status text not null default 'queued' check (status in ('queued','running','success','failed','cancelled','waiting_approval')),
  input jsonb not null default '{}'::jsonb,
  output jsonb not null default '{}'::jsonb,
  error text default '',
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.custom_forms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  niche_code text references public.niches(code),
  name text not null,
  module text not null,
  schema jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  form_id uuid not null references public.custom_forms(id) on delete cascade,
  entity_type text default '',
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  submitted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.whatsapp_accounts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  provider text not null default 'meta_cloud',
  phone_number_id text not null,
  business_account_id text default '',
  display_phone text default '',
  token_secret_ref text not null default '',
  webhook_verify_secret_ref text not null default '',
  status text not null default 'disconnected' check (status in ('disconnected','connecting','connected','error')),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(tenant_id,phone_number_id)
);

create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  account_id uuid references public.whatsapp_accounts(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  wa_contact_id text not null,
  contact_name text default '',
  last_message_at timestamptz,
  unread_count integer not null default 0,
  status text not null default 'open' check (status in ('open','pending','closed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(tenant_id,wa_contact_id)
);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,
  provider_message_id text,
  direction text not null check (direction in ('inbound','outbound')),
  message_type text not null default 'text',
  body text default '',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','sent','delivered','read','failed','received')),
  created_at timestamptz not null default now()
);
create unique index if not exists whatsapp_messages_provider_uidx on public.whatsapp_messages(provider_message_id) where provider_message_id is not null;

create table if not exists public.audit_logs (
  id bigserial primary key,
  tenant_id uuid references public.tenants(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  price_monthly numeric(14,2) not null default 0,
  limits jsonb not null default '{}'::jsonb,
  features jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid unique not null references public.tenants(id) on delete cascade,
  plan_id uuid references public.subscription_plans(id) on delete set null,
  provider text default '',
  provider_customer_id text default '',
  provider_subscription_id text default '',
  status text not null default 'trial' check (status in ('trial','active','past_due','cancelled','suspended')),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_memberships_user on public.tenant_memberships(user_id,tenant_id);
create index if not exists idx_clients_tenant on public.clients(tenant_id,created_at desc);
create index if not exists idx_services_tenant on public.service_catalog(tenant_id,active);
create index if not exists idx_proposals_tenant on public.proposals(tenant_id,created_at desc);
create index if not exists idx_service_orders_tenant on public.service_orders(tenant_id,created_at desc);
create index if not exists idx_workflow_rules_tenant on public.workflow_rules(tenant_id,enabled);
create index if not exists idx_workflow_runs_tenant on public.workflow_runs(tenant_id,created_at desc);
create index if not exists idx_forms_tenant on public.custom_forms(tenant_id,module);
create index if not exists idx_whatsapp_conv_tenant on public.whatsapp_conversations(tenant_id,last_message_at desc);
create index if not exists idx_whatsapp_msg_conv on public.whatsapp_messages(conversation_id,created_at);
create index if not exists idx_audit_tenant on public.audit_logs(tenant_id,created_at desc);

alter table public.niches enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.clients enable row level security;
alter table public.service_catalog enable row level security;
alter table public.proposals enable row level security;
alter table public.proposal_items enable row level security;
alter table public.service_orders enable row level security;
alter table public.workflow_rules enable row level security;
alter table public.workflow_runs enable row level security;
alter table public.custom_forms enable row level security;
alter table public.form_submissions enable row level security;
alter table public.whatsapp_accounts enable row level security;
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.audit_logs enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;

-- Clear policies on the newly managed tables so the migration is idempotent.
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies where schemaname='public' and tablename in ('niches','tenant_memberships','clients','service_catalog','proposals','proposal_items','service_orders','workflow_rules','workflow_runs','custom_forms','form_submissions','whatsapp_accounts','whatsapp_conversations','whatsapp_messages','audit_logs','subscription_plans','subscriptions')
  loop execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename); end loop;
end $$;

create policy niches_read on public.niches for select to authenticated using (true);
create policy memberships_read on public.tenant_memberships for select to authenticated using (user_id=auth.uid() or public.is_super_admin());
create policy memberships_admin on public.tenant_memberships for all to authenticated using (public.is_super_admin() or public.user_can_access_tenant(tenant_id)) with check (public.is_super_admin() or public.user_can_access_tenant(tenant_id));
create policy clients_tenant on public.clients for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy services_read on public.service_catalog for select to authenticated using (tenant_id is null or public.user_can_access_tenant(tenant_id));
create policy services_write on public.service_catalog for all to authenticated using (public.is_super_admin() or (tenant_id is not null and public.user_can_access_tenant(tenant_id))) with check (public.is_super_admin() or (tenant_id is not null and public.user_can_access_tenant(tenant_id)));
create policy proposals_tenant on public.proposals for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy proposal_items_tenant on public.proposal_items for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy service_orders_tenant on public.service_orders for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy workflow_rules_tenant on public.workflow_rules for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy workflow_runs_tenant on public.workflow_runs for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy custom_forms_tenant on public.custom_forms for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy submissions_tenant on public.form_submissions for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy whatsapp_accounts_tenant on public.whatsapp_accounts for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy whatsapp_conversations_tenant on public.whatsapp_conversations for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy whatsapp_messages_tenant on public.whatsapp_messages for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id));
create policy audit_read on public.audit_logs for select to authenticated using (public.is_super_admin() or public.user_can_access_tenant(tenant_id));
create policy plans_read on public.subscription_plans for select to authenticated using (active=true or public.is_super_admin());
create policy plans_admin on public.subscription_plans for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy subscriptions_tenant on public.subscriptions for select to authenticated using (public.is_super_admin() or public.user_can_access_tenant(tenant_id));
create policy subscriptions_admin on public.subscriptions for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies where schemaname='public' and tablename in ('leads','opportunities','projects','tasks','finance','products','stock_moves','tickets','purchases','equipments','rentals','automations')
  loop execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename); end loop;
end $$;

do $$
declare tbl text;
begin
  foreach tbl in array array['leads','opportunities','projects','tasks','finance','products','stock_moves','tickets','purchases','equipments','rentals','automations']
  loop execute format('create policy %I on public.%I for all to authenticated using (public.user_can_access_tenant(tenant_id)) with check (public.user_can_access_tenant(tenant_id))', tbl||'_tenant_access', tbl); end loop;
end $$;

do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname='public' and tablename='tenants' loop execute format('drop policy if exists %I on public.tenants', r.policyname); end loop;
  for r in select policyname from pg_policies where schemaname='public' and tablename='profiles' loop execute format('drop policy if exists %I on public.profiles', r.policyname); end loop;
end $$;

create policy tenants_access on public.tenants for select to authenticated using (public.is_super_admin() or public.user_can_access_tenant(id));
create policy tenants_update on public.tenants for update to authenticated using (public.is_super_admin() or public.user_can_access_tenant(id)) with check (public.is_super_admin() or public.user_can_access_tenant(id));
create policy profiles_read on public.profiles for select to authenticated using (id=auth.uid() or public.is_super_admin() or public.user_can_access_tenant(tenant_id));
create policy profiles_update on public.profiles for update to authenticated using (id=auth.uid() or public.is_super_admin()) with check (id=auth.uid() or public.is_super_admin());

insert into public.subscription_plans(code,name,price_monthly,limits,features) values
('starter','Starter',97,jsonb_build_object('users',3,'companies',1,'storage_gb',5),jsonb_build_object('crm',true,'projects',true,'finance',true,'support',true)),
('pro','Pro',197,jsonb_build_object('users',15,'companies',3,'storage_gb',50),jsonb_build_object('crm',true,'projects',true,'finance',true,'inventory',true,'whatsapp',true,'automation',true)),
('business','Business',397,jsonb_build_object('users',100,'companies',10,'storage_gb',200),jsonb_build_object('all_modules',true,'whatsapp',true,'automation',true,'client_portal',true,'priority_support',true))
on conflict(code) do update set name=excluded.name,price_monthly=excluded.price_monthly,limits=excluded.limits,features=excluded.features;
