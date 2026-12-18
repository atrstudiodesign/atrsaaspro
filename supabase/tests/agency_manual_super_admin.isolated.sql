\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create function public.current_tenant_id() returns uuid language sql stable as $$ select null::uuid $$;
create function public.tenant_has_permission(uuid,text) returns boolean language sql stable as $$ select false $$;
create table public.tenants(id uuid primary key,status text not null);
create table public.profiles(id uuid primary key,is_super_admin boolean,email text);
create table public.tenant_memberships(tenant_id uuid,user_id uuid,role text,is_active boolean);
create table public.subscription_plans(id uuid primary key,active boolean,features jsonb);
create table public.subscriptions(tenant_id uuid,plan_id uuid,status text,current_period_start timestamptz,current_period_end timestamptz);
create table public.opportunities(tenant_id uuid,expected_close date,client_id uuid,value numeric,stage text);
create table public.audit_logs(tenant_id uuid,actor_id uuid,action text,entity_type text,entity_id text,metadata jsonb);
\ir ../migrations/20261218164800_agency_entitlements.sql
\ir ../migrations/20261218173500_agency_manual_super_admin.sql
insert into tenants values ('00000000-0000-0000-0000-00000000000a','active'),('00000000-0000-0000-0000-00000000000b','active');
insert into profiles values ('00000000-0000-0000-0000-000000000001',true,'tramposshop@gmail.com'),('00000000-0000-0000-0000-000000000002',true,'other@example.com'),('00000000-0000-0000-0000-000000000003',false,'tramposshop@gmail.com');
insert into agency_entitlement_grants(tenant_id,source,expires_at) values ('00000000-0000-0000-0000-00000000000a','addon',now()+interval '7 days');
do $$
begin
 if has_function_privilege('anon','public.agency_admin_manual_v1(uuid,uuid,text,text,timestamptz,text)','execute')
 or has_function_privilege('authenticated','public.agency_admin_manual_v1(uuid,uuid,text,text,timestamptz,text)','execute')
 or has_table_privilege('authenticated','public.agency_admin_request_limits','select,insert,update,delete')
 then raise exception 'unexpected manual access or quota privilege'; end if;
end $$;
set local role service_role;
do $$
declare
 authz constant uuid:='00000000-0000-0000-0000-000000000001';
 other_admin constant uuid:='00000000-0000-0000-0000-000000000002';
 fake constant uuid:='00000000-0000-0000-0000-000000000003';
 a constant uuid:='00000000-0000-0000-0000-00000000000a';
 b constant uuid:='00000000-0000-0000-0000-00000000000b';
 result jsonb;
 v text;
begin
 if agency_admin_manual_v1(other_admin,a,'read')->>'status'<>'403' or agency_admin_manual_v1(fake,a,'read')->>'status'<>'403'
 then raise exception 'noncanonical actor accepted'; end if;
 result:=agency_admin_manual_v1(authz,a,'read');
 if result->>'version'<>'none' or result->>'status'<>'200' then raise exception 'addon included in manual scope'; end if;
 result:=agency_admin_manual_v1(authz,a,'grant','none',now()+interval '10 days','verified_request');
 v:=result->>'version';
 if result->>'status'<>'200' or result->>'active'<>'true' or length(v)<>32 then raise exception 'valid grant denied: %',result; end if;
 if agency_admin_manual_v1(authz,b,'read')->>'version'<>'none' then raise exception 'manual record crossed company'; end if;
 if agency_admin_manual_v1(authz,a,'revoke','none',null,'end_access')->>'status'<>'409' then raise exception 'stale mutation accepted'; end if;
 result:=agency_admin_manual_v1(authz,a,'revoke',v,null,'end_access');
 if result->>'status'<>'200' or result->>'active'<>'false' then raise exception 'valid revoke failed: %',result; end if;
 if agency_admin_manual_v1(authz,b,'grant','none',now()-interval '1 day','review')->>'status'<>'400' then raise exception 'past expiry accepted'; end if;
end $$;
reset role;
do $$
begin
 if (select count(*) from public.audit_logs)<>2 then raise exception 'actions not audited exactly once'; end if;
 if (select count(*) from public.agency_entitlement_grants where source='addon' and revoked_at is null)<>1
 then raise exception 'paid entitlement was changed'; end if;
 if exists(select 1 from public.audit_logs where metadata->>'billing_changed'<>'false')
 then raise exception 'audit billing flag invalid'; end if;
end $$;
alter table public.audit_logs add constraint test_reject_failing_audit check (tenant_id<>'00000000-0000-0000-0000-00000000000b');
set local role service_role;
do $$
declare 
 authz constant uuid:='00000000-0000-0000-0000-000000000001';
 a constant uuid:='00000000-0000-0000-0000-00000000000a';
 b constant uuid:='00000000-0000-0000-0000-00000000000b';
begin
 begin
  perform agency_admin_manual_v1(authz,b,'grant','none',now()+interval '10 days','verified_request');
  raise exception 'test audit rejection did not occur';
 exception when check_violation then null;
 end;
 if agency_admin_manual_v1(authz,b,'read')->>'version'<>'none' then raise exception 'grant survived rejected audit'; end if;
 if agency_admin_manual_v1(authz,a,'grant','none',now()+interval '367 days','review')->>'status'<>'400' then raise exception 'overlong validity accepted'; end if;
 if agency_admin_manual_v1(authz,b,'grant','none',now()+interval '10 days','verified_request')->>'status'<>'429'
 then raise exception 'manual write limit not applied'; end if;
end $$;
rollback;