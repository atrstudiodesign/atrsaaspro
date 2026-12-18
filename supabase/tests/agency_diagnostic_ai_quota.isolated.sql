\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create table public.tenants (id uuid primary key);
insert into public.tenants values
 ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
\ir ../migrations/20261218014030_agency_diagnostic_ai_quota.sql
do $test$
begin
 if not (select relrowsecurity from pg_class where oid='public.agency_diagnostic_ai_quota'::regclass) then raise exception 'RLS off'; end if;
 if exists (
  select 1 from unnest(array['anon','authenticated']) r
  cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
  where has_table_privilege(r,'public.agency_diagnostic_ai_quota',p)
 ) then raise exception 'Direct API access unexpectedly granted'; end if;
 if has_function_privilege('anon','public.reserve_agency_diagnostic_ai_v1(uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.reserve_agency_diagnostic_ai_v1(uuid)','EXECUTE')
 or not has_function_privilege('service_role','public.reserve_agency_diagnostic_ai_v1(uuid)','EXECUTE')
 then raise exception 'Wrong function privilege'; end if;
end
$test$;
-- Simulate an exhausted quota yesterday for tenant A; today's reservation must ignore it.
insert into public.agency_diagnostic_ai_quota values
 ('00000000-0000-4000-8000-000000000001',(statement_timestamp() at time zone 'UTC')::date-1,3);
