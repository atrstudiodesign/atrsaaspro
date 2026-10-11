create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  sku text default '',
  category text not null default 'Geral',
  unit text not null default 'un',
  cost numeric(14,2) not null default 0,
  price numeric(14,2) not null default 0,
  stock numeric(14,3) not null default 0,
  min_stock numeric(14,3) not null default 0,
  supplier text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.stock_moves (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null default '',
  kind text not null check (kind in ('entrada','saida','aplicacao')),
  quantity numeric(14,3) not null check (quantity > 0),
  project_id uuid references public.projects(id) on delete set null,
  note text default '',
  cost_total numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  subject text not null,
  client text not null,
  description text default '',
  priority text not null default 'media' check (priority in ('baixa','media','alta','critica')),
  sla_hours integer not null default 24 check (sla_hours > 0),
  technician text default '',
  status text not null default 'aberto' check (status in ('aberto','andamento','aguardando','resolvido')),
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  description text not null,
  supplier text not null,
  product_id uuid references public.products(id) on delete set null,
  quantity numeric(14,3) not null default 1 check (quantity > 0),
  unit_cost numeric(14,2) not null default 0,
  status text not null default 'necessidade' check (status in ('necessidade','cotacao','pedido','recebido')),
  project_id uuid references public.projects(id) on delete set null,
  received_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.equipments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  code text default '',
  daily_rate numeric(14,2) not null default 0,
  status text not null default 'disponivel' check (status in ('disponivel','locado','manutencao')),
  created_at timestamptz not null default now()
);

create table if not exists public.rentals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  equipment_id uuid not null references public.equipments(id) on delete restrict,
  client text not null,
  start_date date not null,
  end_date date not null,
  daily_rate numeric(14,2) not null default 0,
  status text not null default 'retirado' check (status in ('reservado','retirado','devolvido')),
  returned_at timestamptz,
  late_days integer not null default 0,
  fine numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.automations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  trigger text not null,
  condition text default '',
  actions text[] not null default '{}',
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_products_tenant on public.products(tenant_id, created_at desc);
create index if not exists idx_stock_moves_tenant on public.stock_moves(tenant_id, created_at desc);
create index if not exists idx_tickets_tenant on public.tickets(tenant_id, created_at desc);
create index if not exists idx_purchases_tenant on public.purchases(tenant_id, created_at desc);
create index if not exists idx_equipments_tenant on public.equipments(tenant_id, created_at desc);
create index if not exists idx_rentals_tenant on public.rentals(tenant_id, created_at desc);
create index if not exists idx_automations_tenant on public.automations(tenant_id, created_at desc);

alter table public.products enable row level security;
alter table public.stock_moves enable row level security;
alter table public.tickets enable row level security;
alter table public.purchases enable row level security;
alter table public.equipments enable row level security;
alter table public.rentals enable row level security;
alter table public.automations enable row level security;

create policy "products_tenant_all" on public.products for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "stock_moves_tenant_all" on public.stock_moves for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "tickets_tenant_all" on public.tickets for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "purchases_tenant_all" on public.purchases for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "equipments_tenant_all" on public.equipments for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "rentals_tenant_all" on public.rentals for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
create policy "automations_tenant_all" on public.automations for all to authenticated
using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id());
