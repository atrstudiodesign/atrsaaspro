create or replace function public.can_manage_tenant(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.tenant_id = target_tenant
        and p.role in ('owner','admin')
    )
    or exists (
      select 1
      from public.tenant_memberships m
      where m.user_id = auth.uid()
        and m.tenant_id = target_tenant
        and m.is_active = true
        and m.role in ('owner','admin')
    );
$$;

grant execute on function public.can_manage_tenant(uuid) to authenticated;

-- A user may edit only their display name in profiles. Sensitive identity,
-- tenant, permission and super-admin columns remain service-role controlled.
revoke update on table public.profiles from authenticated;
grant update (name) on table public.profiles to authenticated;

drop policy if exists profiles_update on public.profiles;
create policy profiles_update_name on public.profiles
for update to authenticated
using (id = auth.uid() or public.is_super_admin())
with check (id = auth.uid() or public.is_super_admin());

-- Tenant configuration is administrative, not a generic member capability.
drop policy if exists tenants_update on public.tenants;
create policy tenants_update on public.tenants
for update to authenticated
using (public.can_manage_tenant(id))
with check (public.can_manage_tenant(id));

-- Membership management can only be done by tenant admins/owners or super admin.
drop policy if exists memberships_admin on public.tenant_memberships;
create policy memberships_admin on public.tenant_memberships
for all to authenticated
using (public.can_manage_tenant(tenant_id))
with check (public.can_manage_tenant(tenant_id));

-- Client portal links are also administrative writes.
drop policy if exists client_user_links_write on public.client_user_links;
create policy client_user_links_write on public.client_user_links
for all to authenticated
using (public.can_manage_tenant(tenant_id))
with check (public.can_manage_tenant(tenant_id));

-- Tenant-specific catalog customization requires admin rights; global services are super-admin only.
drop policy if exists services_write on public.service_catalog;
create policy services_write on public.service_catalog
for all to authenticated
using (
  public.is_super_admin()
  or (tenant_id is not null and public.can_manage_tenant(tenant_id))
)
with check (
  public.is_super_admin()
  or (tenant_id is not null and public.can_manage_tenant(tenant_id))
);

-- WhatsApp account configuration is sensitive. Everyone in the tenant may use
-- conversations/messages through the API, but only admins may alter the account.
drop policy if exists whatsapp_accounts_tenant on public.whatsapp_accounts;
create policy whatsapp_accounts_read on public.whatsapp_accounts
for select to authenticated
using (public.user_can_access_tenant(tenant_id));
create policy whatsapp_accounts_write on public.whatsapp_accounts
for all to authenticated
using (public.can_manage_tenant(tenant_id))
with check (public.can_manage_tenant(tenant_id));

-- Subscription records are read-only to tenant users. Provider/status changes stay service-role/super-admin controlled.
-- Existing policies already enforce this; add indexes supporting tenant isolation paths.
create index if not exists idx_tenant_memberships_user_tenant on public.tenant_memberships(user_id, tenant_id) where is_active = true;
create index if not exists idx_profiles_tenant_role on public.profiles(tenant_id, role);
create index if not exists idx_whatsapp_conversations_tenant_last on public.whatsapp_conversations(tenant_id, last_message_at desc);
create index if not exists idx_whatsapp_messages_tenant_conversation on public.whatsapp_messages(tenant_id, conversation_id, created_at);
create index if not exists idx_audit_logs_tenant_created on public.audit_logs(tenant_id, created_at desc);
