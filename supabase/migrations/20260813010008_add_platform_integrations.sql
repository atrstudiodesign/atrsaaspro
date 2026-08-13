create table if not exists public.platform_integrations (
  id uuid primary key default gen_random_uuid(),
  provider text not null unique,
  status text not null default 'not_configured',
  config jsonb not null default '{}'::jsonb,
  secret_refs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.platform_integrations enable row level security;
revoke all on public.platform_integrations from anon, authenticated;
grant select, insert, update, delete on public.platform_integrations to service_role;
