-- Read-only regression for tenant and rate-limit access controls.
-- Run with a privileged connection against a disposable or dedicated test database.
-- The role/JWT is synthetic; it must never be given real tenant membership.
do $$
begin
 if exists (
   select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public'
     and c.relname in ('leads','opportunities','tenant_memberships',
                       'google_sync_targets','atr_admin_sync_snapshots')
     and c.relrowsecurity=false
 ) then raise exception 'Tenant table without RLS'; end if;
 if has_function_privilege('authenticated',
      'public.api_rate_allow(text,integer,integer)','EXECUTE')
   or has_table_privilege('authenticated','public.api_rate_windows','SELECT')
   or has_table_privilege('authenticated','public.atr_admin_sync_snapshots','INSERT')
 then raise exception 'Privileged service-only resource exposed to authenticated'; end if;
 if not exists(select 1 from pg_policies where schemaname='public'
       and tablename='atr_admin_sync_snapshots' and policyname='atr_admin_sync_read')
 then raise exception 'Missing scoped mirror policy'; end if;
end $$;
begin;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$
begin
 if public.current_tenant_id() is not null then raise exception 'Synthetic user assigned a tenant'; end if;
 if public.user_can_access_tenant('d400a7f3-caa7-49f8-821d-0ead9302612b'::uuid)
   or public.tenant_has_permission('d400a7f3-caa7-49f8-821d-0ead9302612b'::uuid,'clients.read')
 then raise exception 'Unauthorized tenant privilege'; end if;
 if (select count(*) from public.leads)>0
    or (select count(*) from public.opportunities)>0
    or (select count(*) from public.atr_admin_sync_snapshots)>0
 then raise exception 'Cross-tenant data exposed to synthetic user'; end if;
end $$;
rollback;
