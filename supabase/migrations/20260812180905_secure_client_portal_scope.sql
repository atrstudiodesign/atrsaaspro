alter table public.projects add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.tickets add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.finance add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.opportunities add column if not exists client_id uuid references public.clients(id) on delete set null;

create table if not exists public.client_portal_users (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  permissions jsonb not null default jsonb_build_object('projects',true,'proposals',true,'tickets',true,'finance',true),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(tenant_id,user_id),
  unique(client_id,user_id)
);
create index if not exists idx_client_portal_user on public.client_portal_users(user_id,is_active);
alter table public.client_portal_users enable row level security;

do $$ declare r record; begin
 for r in select policyname from pg_policies where schemaname='public' and tablename='client_portal_users' loop execute format('drop policy if exists %I on public.client_portal_users',r.policyname); end loop;
end $$;
create policy portal_user_own on public.client_portal_users for select to authenticated using (user_id=auth.uid() or public.is_super_admin());
create policy portal_user_admin on public.client_portal_users for all to authenticated using (public.is_super_admin() or public.user_can_access_tenant(tenant_id)) with check (public.is_super_admin() or public.user_can_access_tenant(tenant_id));
