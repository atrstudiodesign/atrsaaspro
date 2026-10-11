create table if not exists public.client_user_links (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(tenant_id,client_id,user_id)
);

alter table public.client_user_links enable row level security;

drop policy if exists client_user_links_read on public.client_user_links;
create policy client_user_links_read on public.client_user_links
for select to authenticated
using (user_id=auth.uid() or public.is_super_admin() or public.user_can_access_tenant(tenant_id));

drop policy if exists client_user_links_write on public.client_user_links;
create policy client_user_links_write on public.client_user_links
for all to authenticated
using (public.is_super_admin() or public.user_can_access_tenant(tenant_id))
with check (public.is_super_admin() or public.user_can_access_tenant(tenant_id));

create index if not exists idx_client_user_links_user on public.client_user_links(user_id,tenant_id,client_id);

revoke all on function public.current_tenant_id() from anon;
revoke all on function public.dashboard_summary() from anon;
revoke all on function public.handle_new_user() from anon, authenticated;
revoke all on function public.is_super_admin() from anon;
revoke all on function public.user_can_access_tenant(uuid) from anon;

grant execute on function public.current_tenant_id() to authenticated;
grant execute on function public.dashboard_summary() to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.user_can_access_tenant(uuid) to authenticated;
