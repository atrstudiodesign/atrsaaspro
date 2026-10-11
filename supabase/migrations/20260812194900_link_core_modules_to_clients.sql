alter table public.opportunities add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.projects add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.tickets add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.finance add column if not exists client_id uuid references public.clients(id) on delete set null;
create index if not exists idx_opportunities_client on public.opportunities(tenant_id,client_id);
create index if not exists idx_projects_client on public.projects(tenant_id,client_id);
create index if not exists idx_tickets_client on public.tickets(tenant_id,client_id);
create index if not exists idx_finance_client on public.finance(tenant_id,client_id);
