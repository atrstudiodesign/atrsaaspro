-- ATR Social Studio: dados comerciais e editoriais isolados por tenant.
-- Toda leitura e gravação ocorre na Edge Function autenticada; nenhuma política pública.
create table if not exists public.atr_social_workspaces (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_name text not null check (char_length(trim(client_name)) between 2 and 140),
  instagram_url text not null default '',
  briefing text not null default '',
  knowledge_base text not null default '',
  drive_url text not null default '',
  competitor_notes text not null default '',
  meeting_notes text not null default '',
  deliverables jsonb not null default '{}'::jsonb check (jsonb_typeof(deliverables) = 'object'),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists atr_social_workspaces_tenant_idx on public.atr_social_workspaces (tenant_id, updated_at desc);
alter table public.atr_social_workspaces enable row level security;
revoke all on public.atr_social_workspaces from anon, authenticated;
comment on table public.atr_social_workspaces is 'Social Studio; acesso exclusivamente pela Edge Function com autorização de Super Admin e filtro de tenant.';
