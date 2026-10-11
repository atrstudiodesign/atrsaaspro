create or replace function public.clear_revoked_primary_tenant_context()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  fallback_tid uuid;
begin
  if old.is_active = true and new.is_active = false then
    select tm.tenant_id into fallback_tid
    from public.tenant_memberships tm
    where tm.user_id = new.user_id
      and tm.tenant_id <> new.tenant_id
      and tm.is_active = true
      and tm.role <> 'client'
    order by tm.created_at
    limit 1;

    update public.profiles p
    set active_tenant_id = case when p.active_tenant_id = new.tenant_id then fallback_tid else p.active_tenant_id end,
        tenant_id = case when p.tenant_id = new.tenant_id then fallback_tid else p.tenant_id end,
        role = case when p.tenant_id = new.tenant_id then coalesce((select tm2.role from public.tenant_memberships tm2 where tm2.user_id=new.user_id and tm2.tenant_id=fallback_tid and tm2.is_active=true limit 1),'member') else p.role end
    where p.id = new.user_id
      and coalesce(p.is_super_admin,false) = false;
  end if;
  return new;
end;
$$;

revoke all on function public.clear_revoked_primary_tenant_context() from public, anon, authenticated;
grant execute on function public.clear_revoked_primary_tenant_context() to service_role;

drop trigger if exists trg_clear_revoked_primary_tenant_context on public.tenant_memberships;
create trigger trg_clear_revoked_primary_tenant_context
after update of is_active on public.tenant_memberships
for each row
when (old.is_active is distinct from new.is_active)
execute function public.clear_revoked_primary_tenant_context();
