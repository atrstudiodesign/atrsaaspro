create table if not exists public.tenant_integrations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  provider text not null,
  status text not null default 'not_configured',
  config jsonb not null default '{}'::jsonb,
  secret_refs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, provider)
);

create index if not exists idx_tenant_integrations_tenant_provider
  on public.tenant_integrations (tenant_id, provider);

alter table public.tenant_integrations enable row level security;

drop policy if exists tenant_integrations_no_direct_access on public.tenant_integrations;
create policy tenant_integrations_no_direct_access
  on public.tenant_integrations
  for all
  to authenticated
  using (false)
  with check (false);

revoke all on public.tenant_integrations from anon, authenticated;
grant select, insert, update, delete on public.tenant_integrations to service_role;
