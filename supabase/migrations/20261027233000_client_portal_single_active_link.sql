-- Ensure a portal user cannot hold two active client links within the same tenant.
-- Inactive historical links remain preserved for auditing and reactivation.
CREATE UNIQUE INDEX IF NOT EXISTS uq_client_user_links_one_active_per_tenant
ON public.client_user_links (tenant_id, user_id)
WHERE is_active = true;
