alter table public.profiles add column if not exists active_tenant_id uuid references public.tenants(id) on delete set null;
update public.profiles set active_tenant_id=tenant_id where active_tenant_id is null;
create index if not exists idx_profiles_active_tenant_id on public.profiles(active_tenant_id);

create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path=public
as $$
  select case
    when p.active_tenant_id is not null
      and (
        p.is_super_admin = true
        or exists (
          select 1 from public.tenant_memberships m
          where m.user_id = p.id
            and m.tenant_id = p.active_tenant_id
            and m.is_active = true
            and m.role <> 'client'
        )
      )
    then p.active_tenant_id
    else p.tenant_id
  end
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke execute on function public.current_tenant_id() from public, anon;
grant execute on function public.current_tenant_id() to authenticated, service_role;
