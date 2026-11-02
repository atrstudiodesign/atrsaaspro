-- Applied to ATR SaaS Supabase: 20261102005457
-- Retain only recent rolling-window counters; no customer records are deleted.
select cron.schedule(
  'api-rate-windows-cleanup',
  '17 * * * *',
  $$delete from public.api_rate_windows where window_start < now() - interval '24 hours'$$
);
