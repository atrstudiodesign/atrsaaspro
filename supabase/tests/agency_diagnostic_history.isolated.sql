\set ON_ERROR_STOP on
begin;
-- Disposable database fixtures. Test and migration changes roll back.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create table public.tenants (id uuid primary key);
insert into public.tenants values
 ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
\ir ../migrations/20261218013900_agency_diagnostic_history.sql

do $test$
begin
 if not (select relrowsecurity from pg_class where oid = 'public.agency_diagnostic_history'::regclass) then
  raise exception 'RLS off';
 end if;
 if exists (
  select 1 from unnest(array['anon','authenticated']) r
  cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
  where has_table_privilege(r,'public.agency_diagnostic_history',p)
 ) then raise exception 'Direct access unexpectedly granted'; end if;
 if not has_table_privilege('service_role','public.agency_diagnostic_history','SELECT') 
 or not has_table_privilege('service_role','public.agency_diagnostic_history','INSERT')
 or has_table_privilege('service_role','public.agency_diagnostic_history','UPDATE')
 or has_table_privilege('service_role','public.agency_diagnostic_history','DELETE') then
  raise exception 'Wrong service role privileges';
 end if;
end
$test$;

set local role service_role;
insert into public.agency_diagnostic_history (tenant_id,questionnaire_version,scores)
values ('00000000-0000-4000-8000-000000000001',1,array[0,25,50,75,100,100]::smallint[]),
       ('00000000-0000-4000-8000-000000000002',1,array[25,25,25,25,25,25]::smallint[]);
do $test$
begin
 if (select count(*) from public.agency_diagnostic_history where tenant_id='00000000-0000-4000-8000-000000000001') <> 1 then
  raise exception 'Explicit tenant scope must select only its record';
 end if;
 begin
  insert into public.agency_diagnostic_history (tenant_id,questionnaire_version,scores)
  values ('00000000-0000-4000-8000-000000000001',1,array[0,25,50,75,100]::smallint[]);
  raise exception 'Accepted five scores';
 exception when check_violation then null; end;
 begin
  insert into public.agency_diagnostic_history (tenant_id,questionnaire_version,scores)
  values ('00000000-0000-4000-8000-000000000001',1,array[0,25,50,75,100,100,100]::smallint[]);
  raise exception 'Accepted seven scores';
 exception when check_violation then null; end;
 begin
  insert into public.agency_diagnostic_history (tenant_id,questionnaire_version,scores)
  values ('00000000-0000-4000-8000-000000000001',1,array[0,null,50,75,100,100]::smallint[]);
  raise exception 'Accepted null score';
 exception when check_violation then null; end;
 begin
  insert into public.agency_diagnostic_history (tenant_id,questionnaire_version,scores)
  values ('00000000-0000-4000-8000-000000000001',1,array[-1,25,50,75,100,100]::smallint[]);
  raise exception 'Accepted out-of-range score';
 exception when check_violation then null; end;
end
$test$;
reset role;

set local role anon;
do $test$ begin
 begin perform id from public.agency_diagnostic_history; raise exception 'Anonymous read accepted';
 exception when insufficient_privilege then null; end;
end $test$;
reset role;

set local role authenticated;
do $test$ begin
 begin perform id from public.agency_diagnostic_history where tenant_id='00000000-0000-4000-8000-000000000002'; raise exception 'Direct cross-tenant read accepted';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.agency_diagnostic_history (tenant_id,questionnaire_version,scores)
  values ('00000000-0000-4000-8000-000000000002',1,array[0,25,50,75,100,100]::smallint[]);
  raise exception 'Direct write accepted';
 exception when insufficient_privilege then null; end;
end $test$;
reset role;
rollback;
\echo 'PASS: isolated migration, constraints, explicit service scope, no direct anon/authenticated read/write'
