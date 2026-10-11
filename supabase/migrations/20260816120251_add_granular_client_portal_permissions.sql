alter table public.client_user_links
  add column if not exists permissions jsonb not null default jsonb_build_object(
    'portal.projects.read', true,
    'portal.tasks.read', true,
    'portal.finance.read', true,
    'portal.proposals.read', true,
    'portal.proposals.approve', true,
    'portal.tickets.read', true,
    'portal.tickets.create', true,
    'portal.service_orders.read', true,
    'portal.service_orders.accept', true,
    'portal.measurements.read', true,
    'portal.production.read', true
  );

update public.client_user_links
set permissions = jsonb_build_object(
    'portal.projects.read', true,
    'portal.tasks.read', true,
    'portal.finance.read', true,
    'portal.proposals.read', true,
    'portal.proposals.approve', true,
    'portal.tickets.read', true,
    'portal.tickets.create', true,
    'portal.service_orders.read', true,
    'portal.service_orders.accept', true,
    'portal.measurements.read', true,
    'portal.production.read', true
  ) || coalesce(permissions, '{}'::jsonb);

create or replace function public.client_link_has_permission(link_permissions jsonb, permission_key text)
returns boolean
language sql
immutable
set search_path=public
as $$
  select coalesce((link_permissions ->> permission_key)::boolean, false);
$$;

revoke execute on function public.client_link_has_permission(jsonb,text) from public, anon;
grant execute on function public.client_link_has_permission(jsonb,text) to authenticated, service_role;

comment on column public.client_user_links.permissions is
'Granular client-portal capabilities. Existing links are backfilled with legacy full access; new links may override individual permissions.';
