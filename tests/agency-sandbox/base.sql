-- CI only: representative CRM/Auth linkage tables. Never apply to a remote project.
create table public.tenants(id uuid primary key,status text not null);
create table public.profiles(id uuid primary key references auth.users(id),email text,is_super_admin boolean not null default false,current_tenant_id uuid references public.tenants(id));
create table public.tenant_memberships(tenant_id uuid references public.tenants(id),user_id uuid references auth.users(id),role text,is_active boolean,primary key(tenant_id,user_id));
create table public.subscription_plans(id uuid primary key,active boolean,features jsonb);
create table public.subscriptions(tenant_id uuid references public.tenants(id),plan_id uuid references public.subscription_plans(id),status text,current_period_start timestamptz,current_period_end timestamptz);
create table public.opportunities(tenant_id uuid not null,stage text not null,expected_close date,client_id uuid,value numeric(14,2));
create table public.audit_logs(tenant_id uuid,actor_id uuid,action text,entity_type text,entity_id text,metadata jsonb);

alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.opportunities enable row level security;
alter table public.audit_logs enable row level security;
revoke all on public.tenants,public.profiles,public.tenant_memberships,public.subscription_plans,public.subscriptions,public.opportunities,public.audit_logs from anon,authenticated;

-- Fixtures wire the production migration's two legacy dependencies to auth.uid().
-- The Supabase Auth identity/JWT, REST roles, RLS, new migrations and Edge functions are real.
create function public.current_tenant_id() returns uuid
language sql stable security definer set search_path=''
as $$ select p.current_tenant_id from public.profiles p where p.id=auth.uid() $$;
create function public.tenant_has_permission(target_tenant uuid,permission_key text) returns boolean
language sql stable security definer set search_path=''
as $$ select exists(
 select 1 from public.tenant_memberships m where m.user_id=auth.uid() and m.tenant_id=target_tenant and m.is_active=true
 and ((permission_key='crm.read' and m.role in ('owner','admin','staff'))
   or (permission_key='crm.write' and m.role in ('owner','admin')))
) $$;
revoke all on function public.current_tenant_id() from public,anon;
revoke all on function public.tenant_has_permission(uuid,text) from public,anon;
grant execute on function public.current_tenant_id(),public.tenant_has_permission(uuid,text) to authenticated;
