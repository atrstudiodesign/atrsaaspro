-- Scope the cron health check to one named job. No cron schema grant to application roles.
create schema if not exists atr_google_worker_private;
revoke all on schema atr_google_worker_private from public,anon,authenticated;
grant usage on schema atr_google_worker_private to service_role;
create or replace function atr_google_worker_private.daily_job_active()
returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from cron.job where jobname='atr-google-sync-daily-worker' and active)
$$;
revoke all on function atr_google_worker_private.daily_job_active() from public,anon,authenticated;
grant execute on function atr_google_worker_private.daily_job_active() to service_role;
create or replace function public.atr_google_worker_active(p_tenant uuid)
returns boolean language sql stable security invoker set search_path='' as $$
select p_tenant='d400a7f3-caa7-49f8-821d-0ead9302612b' and exists(
 select 1 from public.google_sync_targets t join public.tenant_integrations i on i.tenant_id=t.tenant_id and i.provider='google' and i.status='connected'
 join public.tenants tn on tn.id=t.tenant_id and tn.status='active'
 where t.tenant_id=p_tenant and t.enabled and t.gsc_property='sc-domain:atrstudio.com.br' and t.ga4_property='516065546' and t.ads_customer_id='8753812413'
 and nullif(i.secret_refs->>'refresh_token','') is not null
) and exists(select 1 from public.profiles where id='3137dca3-ea84-4ef8-a78e-f8390800a843' and email='tramposshop@gmail.com' and is_super_admin and active_tenant_id=p_tenant)
 and atr_google_worker_private.daily_job_active()
$$;
revoke all on function public.atr_google_worker_active(uuid) from public,anon,authenticated;
grant execute on function public.atr_google_worker_active(uuid) to service_role;
