-- Separate dedicated credential, no service-role key stored in cron commands.
do $$ begin
 if not exists(select 1 from vault.secrets where name='atr_site_lead_worker_secret') then
  perform vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,'atr_site_lead_worker_secret');
 end if;
end $$;
select cron.schedule('atr-site-lead-sync','*/5 * * * *',$job$
 select net.http_post(
   url:='https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/site-lead-sync',
   headers:=jsonb_build_object('Authorization','Bearer '||decrypted_secret,'Content-Type','application/json'),
   timeout_milliseconds:=30000
 )
 from vault.decrypted_secrets where name='atr_site_lead_worker_secret' and
 exists(select 1 from public.atr_site_lead_sync_state where enabled=true and activated_at is not null);
$job$);
