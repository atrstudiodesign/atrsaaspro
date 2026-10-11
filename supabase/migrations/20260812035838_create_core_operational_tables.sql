create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select tenant_id from public.profiles where id = auth.uid();
$$;

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  company text default '',
  email text default '',
  phone text default '',
  source text default 'Site',
  status text not null default 'novo' check (status in ('novo','contato','qualificado','descartado')),
  notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  title text not null,
  client text not null,
  value numeric(14,2) not null default 0,
  stage text not null default 'oportunidade' check (stage in ('lead','contato','oportunidade','proposta','venda','perdido')),
  owner text default '',
  expected_close date,
  notes text default '',
  project_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  client text not null,
  status text not null default 'planejamento' check (status in ('planejamento','execucao','vistoria','concluido')),
  budget numeric(14,2) not null default 0,
  material_cost numeric(14,2) not null default 0,
  labor_cost numeric(14,2) not null default 0,
  expenses numeric(14,2) not null default 0,
  start_date date,
  end_date date,
  opportunity_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  title text not null,
  project_id uuid references public.projects(id) on delete set null,
  start_date date,
  assignee text default '',
  priority text not null default 'media' check (priority in ('baixa','media','alta','urgente')),
  status text not null default 'todo' check (status in ('todo','doing','review','done')),
  due_date date,
  hours numeric(10,2) not null default 0,
  description text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.finance (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  description text not null,
  kind text not null check (kind in ('receber','pagar')),
  amount numeric(14,2) not null default 0,
  due_date date not null,
  status text not null default 'pendente' check (status in ('pendente','pago','atrasado')),
  category text default 'Geral',
  project_id uuid references public.projects(id) on delete set null,
  client text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_leads_tenant on public.leads(tenant_id, created_at desc);
create index if not exists idx_opportunities_tenant on public.opportunities(tenant_id, created_at desc);
create index if not exists idx_projects_tenant on public.projects(tenant_id, created_at desc);
create index if not exists idx_tasks_tenant on public.tasks(tenant_id, due_date);
create index if not exists idx_finance_tenant on public.finance(tenant_id, due_date);

alter table public.leads enable row level security;
alter table public.opportunities enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.finance enable row level security;

create policy "leads_tenant_all" on public.leads for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "opportunities_tenant_all" on public.opportunities for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "projects_tenant_all" on public.projects for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "tasks_tenant_all" on public.tasks for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "finance_tenant_all" on public.finance for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
