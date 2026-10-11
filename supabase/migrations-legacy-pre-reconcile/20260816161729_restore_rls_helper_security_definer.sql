-- Restore SECURITY DEFINER only for internal RLS/context helpers.
-- dashboard_summary() and current_tenant_permissions() remain SECURITY INVOKER.
-- These helpers are intentionally definer because they are referenced by RLS
-- policies on tables they also inspect; INVOKER caused recursive RLS evaluation.

alter function public.current_tenant_id() security definer;
alter function public.is_super_admin() security definer;
alter function public.user_can_access_tenant(uuid) security definer;
alter function public.can_manage_tenant(uuid) security definer;
alter function public.tenant_effective_modules(uuid) security definer;
alter function public.tenant_has_permission(uuid, text) security definer;
