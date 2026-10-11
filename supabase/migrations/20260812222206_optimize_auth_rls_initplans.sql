alter policy memberships_read on public.tenant_memberships
using ((user_id = (select auth.uid())) or is_super_admin());

alter policy profiles_read on public.profiles
using ((id = (select auth.uid())) or is_super_admin() or user_can_access_tenant(tenant_id));

alter policy profiles_update_name on public.profiles
using ((id = (select auth.uid())) or is_super_admin())
with check ((id = (select auth.uid())) or is_super_admin());

alter policy portal_user_own on public.client_portal_users
using ((user_id = (select auth.uid())) or is_super_admin());

alter policy client_user_links_read on public.client_user_links
using ((user_id = (select auth.uid())) or is_super_admin() or user_can_access_tenant(tenant_id));

alter policy notifications_tenant on public.notifications
using (user_can_access_tenant(tenant_id) and ((user_id is null) or (user_id = (select auth.uid())) or can_manage_tenant(tenant_id)))
with check (user_can_access_tenant(tenant_id));
