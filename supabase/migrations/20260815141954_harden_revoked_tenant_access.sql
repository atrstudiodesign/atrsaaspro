create or replace function public.current_tenant_id()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  requested uuid;
  primary_tid uuid;
  super_admin boolean := false;
begin
  if uid is null then return null; end if;

  select p.active_tenant_id, p.tenant_id, coalesce(p.is_super_admin,false)
    into requested, primary_tid, super_admin
  from public.profiles p
  where p.id = uid;

  if super_admin then
    return coalesce(requested, primary_tid);
  end if;

  if requested is not null and exists (
    select 1 from public.tenant_memberships tm
    where tm.user_id = uid
      and tm.tenant_id = requested
      and tm.is_active = true
      and tm.role <> 'client'
  ) then
    return requested;
  end if;

  if primary_tid is not null and exists (
    select 1 from public.tenant_memberships tm
    where tm.user_id = uid
      and tm.tenant_id = primary_tid
      and tm.is_active = true
      and tm.role <> 'client'
  ) then
    return primary_tid;
  end if;

  return null;
end;
$$;

revoke all on function public.current_tenant_id() from public;
grant execute on function public.current_tenant_id() to authenticated, service_role;

create or replace function public.user_can_access_tenant(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_tenant is not null
     and auth.uid() is not null
     and (
       exists (
         select 1 from public.profiles p
         where p.id = auth.uid() and p.is_super_admin = true
       )
       or exists (
         select 1 from public.tenant_memberships tm
         where tm.user_id = auth.uid()
           and tm.tenant_id = target_tenant
           and tm.is_active = true
           and tm.role <> 'client'
       )
     );
$$;

revoke all on function public.user_can_access_tenant(uuid) from public;
grant execute on function public.user_can_access_tenant(uuid) to authenticated, service_role;
