alter table public.client_user_links alter column permissions set default jsonb_build_object(
 'portal.projects.read',true,'portal.tasks.read',true,'portal.finance.read',true,'portal.proposals.read',true,
 'portal.proposals.approve',true,'portal.tickets.read',true,'portal.tickets.create',true,
 'portal.service_orders.read',true,'portal.service_orders.accept',true,'portal.measurements.read',true,
 'portal.production.read',true,'portal.reports.read',true
);
update public.client_user_links set permissions=coalesce(permissions,'{}'::jsonb)||jsonb_build_object('portal.reports.read',true);
