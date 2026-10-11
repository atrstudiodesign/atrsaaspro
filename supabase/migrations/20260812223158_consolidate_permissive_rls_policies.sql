-- Split ALL policies into write-only policies so SELECT has a single permissive policy per table.

-- client_portal_users
DROP POLICY IF EXISTS portal_user_admin ON public.client_portal_users;
DROP POLICY IF EXISTS portal_user_own ON public.client_portal_users;
CREATE POLICY portal_user_select ON public.client_portal_users
FOR SELECT TO authenticated
USING ((user_id = (SELECT auth.uid())) OR is_super_admin() OR user_can_access_tenant(tenant_id));
CREATE POLICY portal_user_insert ON public.client_portal_users
FOR INSERT TO authenticated
WITH CHECK (is_super_admin() OR user_can_access_tenant(tenant_id));
CREATE POLICY portal_user_update ON public.client_portal_users
FOR UPDATE TO authenticated
USING (is_super_admin() OR user_can_access_tenant(tenant_id))
WITH CHECK (is_super_admin() OR user_can_access_tenant(tenant_id));
CREATE POLICY portal_user_delete ON public.client_portal_users
FOR DELETE TO authenticated
USING (is_super_admin() OR user_can_access_tenant(tenant_id));

-- client_user_links
DROP POLICY IF EXISTS client_user_links_write ON public.client_user_links;
DROP POLICY IF EXISTS client_user_links_read ON public.client_user_links;
CREATE POLICY client_user_links_select ON public.client_user_links
FOR SELECT TO authenticated
USING ((user_id = (SELECT auth.uid())) OR is_super_admin() OR user_can_access_tenant(tenant_id));
CREATE POLICY client_user_links_insert ON public.client_user_links
FOR INSERT TO authenticated
WITH CHECK (can_manage_tenant(tenant_id));
CREATE POLICY client_user_links_update ON public.client_user_links
FOR UPDATE TO authenticated
USING (can_manage_tenant(tenant_id))
WITH CHECK (can_manage_tenant(tenant_id));
CREATE POLICY client_user_links_delete ON public.client_user_links
FOR DELETE TO authenticated
USING (can_manage_tenant(tenant_id));

-- service_catalog
DROP POLICY IF EXISTS services_write ON public.service_catalog;
DROP POLICY IF EXISTS services_read ON public.service_catalog;
CREATE POLICY services_select ON public.service_catalog
FOR SELECT TO authenticated
USING ((tenant_id IS NULL) OR user_can_access_tenant(tenant_id));
CREATE POLICY services_insert ON public.service_catalog
FOR INSERT TO authenticated
WITH CHECK (is_super_admin() OR (tenant_id IS NOT NULL AND can_manage_tenant(tenant_id)));
CREATE POLICY services_update ON public.service_catalog
FOR UPDATE TO authenticated
USING (is_super_admin() OR (tenant_id IS NOT NULL AND can_manage_tenant(tenant_id)))
WITH CHECK (is_super_admin() OR (tenant_id IS NOT NULL AND can_manage_tenant(tenant_id)));
CREATE POLICY services_delete ON public.service_catalog
FOR DELETE TO authenticated
USING (is_super_admin() OR (tenant_id IS NOT NULL AND can_manage_tenant(tenant_id)));

-- subscription_plans
DROP POLICY IF EXISTS plans_admin ON public.subscription_plans;
DROP POLICY IF EXISTS plans_read ON public.subscription_plans;
CREATE POLICY plans_select ON public.subscription_plans
FOR SELECT TO authenticated
USING (active = true OR is_super_admin());
CREATE POLICY plans_insert ON public.subscription_plans
FOR INSERT TO authenticated
WITH CHECK (is_super_admin());
CREATE POLICY plans_update ON public.subscription_plans
FOR UPDATE TO authenticated
USING (is_super_admin()) WITH CHECK (is_super_admin());
CREATE POLICY plans_delete ON public.subscription_plans
FOR DELETE TO authenticated
USING (is_super_admin());

-- subscriptions
DROP POLICY IF EXISTS subscriptions_admin ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_tenant ON public.subscriptions;
CREATE POLICY subscriptions_select ON public.subscriptions
FOR SELECT TO authenticated
USING (is_super_admin() OR user_can_access_tenant(tenant_id));
CREATE POLICY subscriptions_insert ON public.subscriptions
FOR INSERT TO authenticated
WITH CHECK (is_super_admin());
CREATE POLICY subscriptions_update ON public.subscriptions
FOR UPDATE TO authenticated
USING (is_super_admin()) WITH CHECK (is_super_admin());
CREATE POLICY subscriptions_delete ON public.subscriptions
FOR DELETE TO authenticated
USING (is_super_admin());

-- tenant_memberships
DROP POLICY IF EXISTS memberships_admin ON public.tenant_memberships;
DROP POLICY IF EXISTS memberships_read ON public.tenant_memberships;
CREATE POLICY memberships_select ON public.tenant_memberships
FOR SELECT TO authenticated
USING ((user_id = (SELECT auth.uid())) OR is_super_admin() OR can_manage_tenant(tenant_id));
CREATE POLICY memberships_insert ON public.tenant_memberships
FOR INSERT TO authenticated
WITH CHECK (can_manage_tenant(tenant_id));
CREATE POLICY memberships_update ON public.tenant_memberships
FOR UPDATE TO authenticated
USING (can_manage_tenant(tenant_id)) WITH CHECK (can_manage_tenant(tenant_id));
CREATE POLICY memberships_delete ON public.tenant_memberships
FOR DELETE TO authenticated
USING (can_manage_tenant(tenant_id));

-- whatsapp_accounts
DROP POLICY IF EXISTS whatsapp_accounts_write ON public.whatsapp_accounts;
DROP POLICY IF EXISTS whatsapp_accounts_read ON public.whatsapp_accounts;
CREATE POLICY whatsapp_accounts_select ON public.whatsapp_accounts
FOR SELECT TO authenticated
USING (user_can_access_tenant(tenant_id));
CREATE POLICY whatsapp_accounts_insert ON public.whatsapp_accounts
FOR INSERT TO authenticated
WITH CHECK (can_manage_tenant(tenant_id));
CREATE POLICY whatsapp_accounts_update ON public.whatsapp_accounts
FOR UPDATE TO authenticated
USING (can_manage_tenant(tenant_id)) WITH CHECK (can_manage_tenant(tenant_id));
CREATE POLICY whatsapp_accounts_delete ON public.whatsapp_accounts
FOR DELETE TO authenticated
USING (can_manage_tenant(tenant_id));
