alter policy tenants_access on public.tenants
using (public.is_super_admin() or id = public.current_tenant_id());
alter policy tenants_update on public.tenants
using (public.is_super_admin() or (id = public.current_tenant_id() and public.can_manage_tenant(id)))
with check (public.is_super_admin() or (id = public.current_tenant_id() and public.can_manage_tenant(id)));

alter policy memberships_select on public.tenant_memberships
using (
  user_id = (select auth.uid())
  or public.is_super_admin()
  or (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id))
);
alter policy memberships_insert on public.tenant_memberships
with check (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));
alter policy memberships_update on public.tenant_memberships
using (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id))
with check (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));
alter policy memberships_delete on public.tenant_memberships
using (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));

alter policy profiles_read on public.profiles
using (
  id = (select auth.uid())
  or public.is_super_admin()
  or (tenant_id = public.current_tenant_id() and public.user_can_access_tenant(tenant_id))
);

alter policy client_user_links_select on public.client_user_links
using (
  user_id = (select auth.uid())
  or public.is_super_admin()
  or (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id))
);
alter policy client_user_links_insert on public.client_user_links
with check (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));
alter policy client_user_links_update on public.client_user_links
using (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id))
with check (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));
alter policy client_user_links_delete on public.client_user_links
using (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));

alter policy portal_user_select on public.client_portal_users
using (
  user_id = (select auth.uid())
  or public.is_super_admin()
  or (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id))
);
alter policy portal_user_insert on public.client_portal_users
with check (public.is_super_admin() or (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id)));
alter policy portal_user_update on public.client_portal_users
using (public.is_super_admin() or (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id)))
with check (public.is_super_admin() or (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id)));
alter policy portal_user_delete on public.client_portal_users
using (public.is_super_admin() or (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id)));

alter policy audit_read on public.audit_logs
using (public.is_super_admin() or (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id)));

alter policy notifications_tenant on public.notifications
using (
  tenant_id = public.current_tenant_id()
  and public.user_can_access_tenant(tenant_id)
  and (user_id is null or user_id = (select auth.uid()) or public.can_manage_tenant(tenant_id))
)
with check (
  tenant_id = public.current_tenant_id()
  and public.user_can_access_tenant(tenant_id)
);

alter policy subscriptions_select on public.subscriptions
using (
  public.is_super_admin()
  or (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'billing.read'))
);

alter policy plans_select on public.subscription_plans
using (
  public.is_super_admin()
  or (active = true and public.tenant_has_permission(public.current_tenant_id(),'billing.read'))
);
