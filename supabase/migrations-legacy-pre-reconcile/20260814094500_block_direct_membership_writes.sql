-- Prevent authenticated users from bypassing team-api role governance via the Data API.
-- Team membership writes are performed by trusted Edge Functions with service_role.
revoke insert, update, delete on table public.tenant_memberships from authenticated;
