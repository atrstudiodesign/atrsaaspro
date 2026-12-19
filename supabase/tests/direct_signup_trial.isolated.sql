\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,raw_app_meta_data jsonb);
create table public.niches(code text primary key);
insert into public.niches values ('servicos');
create table public.tenants(id uuid primary key default gen_random_uuid(),name text,niche_code text,status text,email text,settings jsonb,brand jsonb,created_at timestamptz not null default now());
create table public.profiles(id uuid primary key,user_id uuid,tenant_id uuid,active_tenant_id uuid,name text,nome text,email text,role text,is_super_admin bool,permissions jsonb);
create table public.tenant_memberships(tenant_id uuid,user_id uuid,role text,is_active bool,permissions jsonb,primary key(tenant_id,user_id));
create table public.subscriptions(tenant_id uuid,status text);
create function public.tenant_demo_active(target_tenant uuid) returns boolean language sql as $$ select false $$;
revoke execute on function public.tenant_demo_active(uuid) from public,anon;
grant execute on function public.tenant_demo_active(uuid) to authenticated,service_role;
\ir ../migrations/20261219000200_direct_signup_trial_30.sql
create trigger on_auth_fixture after insert on auth.users for each row execute function public.handle_new_user();
insert into auth.users values
 ('00000000-0000-4000-8000-000000000001','direct@example.invalid','{"signup_source":"self_service"}','{"atr_direct_trial":"v30"}'),
 ('00000000-0000-4000-8000-000000000002','legacy@example.invalid','{"signup_source":"self_service","atr_direct_trial":"v30"}','{}');
do $$
declare d public.tenants%rowtype; l public.tenants%rowtype; e timestamptz;
begin
 select * into strict d from public.tenants where email='direct@example.invalid';
 select * into strict l from public.tenants where email='legacy@example.invalid';
 if not exists(select 1 from public.tenant_memberships where tenant_id=d.id and role='owner' and is_active) then raise exception 'owner not provisioned'; end if;
 if public.tenant_demo_expiry(d.id) is distinct from d.created_at+interval '720 hours' then raise exception 'direct expiry wrong'; end if;
 if public.tenant_demo_expiry(l.id) is distinct from l.created_at+interval '168 hours' then raise exception 'existing or untrusted signup expiry wrong'; end if;
 if (select count(*) from public.tenant_direct_trial_enrollments)<>1 then raise exception 'not limited to trusted direct registration'; end if;
 if exists(select 1 from public.subscriptions) then raise exception 'signup unexpectedly created a subscription'; end if;
 update public.tenants set created_at=now()-interval '8 days' where id in (d.id,l.id);
 if not public.tenant_demo_active(d.id) or public.tenant_demo_active(l.id) then raise exception 'module guard wrong after day 7'; end if;
 select expires_at into e from public.tenant_direct_trial_enrollments where tenant_id=d.id;
 update public.tenant_direct_trial_enrollments set expires_at=now()+interval '1 second' where tenant_id=d.id;
 if not public.tenant_demo_active(d.id) then raise exception 'expired early'; end if;
 update public.tenant_direct_trial_enrollments set expires_at=now() where tenant_id=d.id;
 if public.tenant_demo_active(d.id) then raise exception 'not expired at cutoff'; end if;
 update public.tenant_direct_trial_enrollments set expires_at=e where tenant_id=d.id;
 insert into public.subscriptions values(d.id,'active');
 if public.tenant_demo_active(d.id) then raise exception 'paid and demo both active'; end if;
 if has_function_privilege('anon','public.tenant_demo_expiry(uuid)','execute')
 or has_function_privilege('authenticated','public.tenant_demo_expiry(uuid)','execute')
 or has_table_privilege('authenticated','public.tenant_direct_trial_enrollments','INSERT')
 or has_table_privilege('service_role','public.tenant_direct_trial_enrollments','UPDATE')
 or not has_function_privilege('service_role','public.tenant_demo_expiry(uuid)','execute') then raise exception 'invalid privileges'; end if;
end $$;
rollback;
