alter table public.google_sync_runs drop constraint if exists google_sync_runs_status_check;
alter table public.google_sync_runs add constraint google_sync_runs_status_check check(status in ('pending','running','success','failed'));
create or replace function public.queue_google_daily_sync()
returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 insert into public.google_sync_runs(tenant_id,run_date,status,message)
 select t.tenant_id,(now() at time zone 'UTC')::date,'pending','Aguardando executor autenticado'
 from public.google_sync_targets t
 join public.tenant_integrations i on i.tenant_id=t.tenant_id and i.provider='google' and i.status='connected'
 where t.enabled=true
 on conflict(tenant_id,run_date) do nothing;
 get diagnostics n=row_count;
 return n;
end;$$;
revoke all on function public.queue_google_daily_sync() from public,anon,authenticated;
grant execute on function public.queue_google_daily_sync() to service_role;
select cron.schedule('atr-google-sync-daily-queue','15 6 * * *','select public.queue_google_daily_sync();');