create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 user_id uuid null references auth.users(id) on delete cascade,
 title text not null,
 body text not null default '',
 level text not null default 'info' check(level in ('info','success','warning','error')),
 entity_type text,
 entity_id uuid,
 read_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;
drop policy if exists notifications_tenant on public.notifications;
create policy notifications_tenant on public.notifications for all to authenticated using(public.user_can_access_tenant(tenant_id) and (user_id is null or user_id=auth.uid() or public.can_manage_tenant(tenant_id))) with check(public.user_can_access_tenant(tenant_id));
create index if not exists idx_notifications_tenant_created on public.notifications(tenant_id,created_at desc);
create index if not exists idx_workflow_rules_tenant_event on public.workflow_rules(tenant_id,trigger_event,enabled);
create index if not exists idx_workflow_runs_tenant_created on public.workflow_runs(tenant_id,created_at desc);
