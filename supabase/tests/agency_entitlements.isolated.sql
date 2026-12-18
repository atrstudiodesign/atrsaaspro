\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('test.actor',true),'')::uuid $$;
create function public.current_tenant_id() returns uuid language sql stable as
  $$ select nullif(current_setting('test.tenant',true),'')::uuid $$;
-- Stub only the existing identity/permission contract; intentionally permissive
-- role hook verifies the new independent membership guard.
create function public.tenant_has_permission(uuid,text) returns boolean language sql stable as
  $$ select $2='crm.read' or nullif(current_setting('test.can_write',true),'')='yes' $$;
create table public.tenants(id uuid primary key,status text not null);
create table public.tenant_memberships(tenant_id uuid,user_id uuid,role text,is_active boolean);
create table public.subscription_plans(id uuid primary key,active boolean,features jsonb);
create table public.subscriptions(tenant_id uuid,plan_id uuid,status text,current_period_start timestamptz,current_period_end timestamptz);

insert into tenants values
 ('00000000-0000-0000-0000-00000000000a','active'),
 ('00000000-0000-0000-0000-00000000000b','active'),
 ('00000000-0000-0000-0000-00000000000c','suspended'),
 ('00000000-0000-0000-0000-00000000000d','active');
insert into tenant_memberships values
 ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-000000000001','owner',true),
 ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-000000000001','owner',true),
 ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-000000000002','client',true),
 ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-000000000003','owner',false),
 ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-000000000001','owner',true),
 ('00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-000000000001','admin',true);
insert into subscription_plans values
 ('00000000-0000-0000-0000-00000000000a',true,'{"all_modules":true}'),
 ('00000000-0000-0000-0000-00000000000b',true,'{"agency_management":true}'),
 ('00000000-0000-0000-0000-00000000000d',true,'{"agency_management":"true"}');
insert into subscriptions values
 ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000a','active',now()-interval '1 day',now()+interval '1 day'),
 ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000b','active',now()-interval '1 day',now()+interval '1 day'),
 ('00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-00000000000d','active',now()-interval '1 day',now()+interval '1 day');
\ir ../migrations/20261218164800_agency_entitlements.sql
insert into agency_entitlement_grants(tenant_id,source,valid_from,expires_at) values
 ('00000000-0000-0000-0000-00000000000c','addon',now()-interval '1 day',now()+interval '1 day'),
 ('00000000-0000-0000-0000-00000000000d','manual',now()-interval '2 days',now()-interval '1 day');

do $$
begin
  if has_function_privilege('anon','public.agency_access_v1(text)','execute')
   or has_table_privilege('authenticated','public.agency_entitlement_grants','select,insert,update,delete')
   or has_table_privilege('authenticated','public.agency_access_limits','select,insert,update,delete')
   or has_function_privilege('authenticated','public.agency_consume_access_limit_v1(uuid,uuid,text)','execute')
   or (select count(*) from pg_class where relname in ('agency_entitlement_grants','agency_access_limits') and relrowsecurity)<>2
  then raise exception 'unsafe table or function grants'; end if;
end $$;
set local role authenticated;
do $$
declare a constant uuid:='00000000-0000-0000-0000-00000000000a';
 b constant uuid:='00000000-0000-0000-0000-00000000000b';
begin
  perform set_config('test.actor','00000000-0000-0000-0000-000000000001',true);
  perform set_config('test.tenant',a::text,true);
  if agency_access_v1() is not null then raise exception 'base plan allowed'; end if;
  perform set_config('test.tenant',b::text,true);
  if agency_access_v1() is distinct from b then raise exception 'eligible premium denied'; end if;
  if agency_access_v1('crm.write') is not null or agency_access_v1('finance.write') is not null then raise exception 'action permission leak'; end if;
  perform set_config('test.can_write','yes',true);
  if agency_access_v1('crm.write') is distinct from b then raise exception 'valid write denied'; end if;
  perform set_config('test.actor','00000000-0000-0000-0000-000000000002',true);
  if agency_access_v1() is not null then raise exception 'portal client allowed'; end if;
  perform set_config('test.actor','00000000-0000-0000-0000-000000000003',true);
  if agency_access_v1() is not null then raise exception 'revoked membership allowed'; end if;
  perform set_config('test.actor','00000000-0000-0000-0000-000000000004',true);
  if agency_access_v1() is not null then raise exception 'nonmember allowed'; end if;
  perform set_config('test.actor','',true);
  if agency_access_v1() is not null then raise exception 'no actor allowed'; end if;
  perform set_config('test.actor','00000000-0000-0000-0000-000000000001',true);
  perform set_config('test.tenant','00000000-0000-0000-0000-00000000000c',true);
  if agency_access_v1() is not null then raise exception 'suspended grant allowed'; end if;
  perform set_config('test.tenant','00000000-0000-0000-0000-00000000000d',true);
  if agency_access_v1() is not null then raise exception 'expired grant or string feature allowed'; end if;
end $$;
reset role;
update subscriptions set current_period_end=now()-interval '1 hour' where tenant_id='00000000-0000-0000-0000-00000000000b';
insert into agency_entitlement_grants(tenant_id,source,valid_from,expires_at,revoked_at) values
 ('00000000-0000-0000-0000-00000000000a','addon',now()-interval '1 day',now()+interval '1 day',null),
 ('00000000-0000-0000-0000-00000000000b','manual',now()-interval '1 day',now()+interval '1 day',now());
set local role authenticated;
do $$
declare a constant uuid:='00000000-0000-0000-0000-00000000000a';
begin
  perform set_config('test.tenant','00000000-0000-0000-0000-00000000000b',true);
  if agency_access_v1() is not null then raise exception 'expired subscription or revoked manual grant allowed'; end if;
  perform set_config('test.tenant',a::text,true);
  if agency_access_v1() is distinct from a then raise exception 'valid addon denied'; end if;
end $$;
reset role;

set local role service_role;
do $$
declare a constant uuid:='00000000-0000-0000-0000-00000000000a';
 b constant uuid:='00000000-0000-0000-0000-00000000000b';
 u constant uuid:='00000000-0000-0000-0000-000000000001';
 n integer;
begin
  for n in 1..6 loop
    if agency_consume_access_limit_v1(a,u,'history_write') is not true then raise exception 'valid request throttled %',n; end if;
  end loop;
  if agency_consume_access_limit_v1(a,u,'history_write') is not false then raise exception 'missing actor cap'; end if;
  if agency_consume_access_limit_v1(a,u,'history_read') is not true then raise exception 'scope collision'; end if;
  if agency_consume_access_limit_v1(b,u,'history_write') is not true then raise exception 'tenant collision'; end if;
  for v in 2..5 loop
    for n in 1..6 loop
      if agency_consume_access_limit_v1(a,('10000000-0000-0000-0000-00000000000'||v)::uuid,'history_write') is not true then raise exception 'tenant cap early'; end if;
    end loop;
  end loop;
  if agency_consume_access_limit_v1(a,'10000000-0000-0000-0000-000000000006','history_write') is not false then raise exception 'missing tenant cap'; end if;
  if agency_consume_access_limit_v1(a,u,'unknown') is not false then raise exception 'unknown scope allowed'; end if;
end $$;
rollback;
