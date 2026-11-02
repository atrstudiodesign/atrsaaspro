-- Applied to ATR SaaS Supabase: migration 20261102005026.
-- Shared atomic rate limiter. Only service_role can mutate or call the RPC.
create table if not exists public.api_rate_windows (
  bucket_key text not null,
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0),
  primary key (bucket_key, window_start)
);
alter table public.api_rate_windows enable row level security;
revoke all on public.api_rate_windows from public, anon, authenticated;
grant select, insert, update, delete on public.api_rate_windows to service_role;

create or replace function public.api_rate_allow(
  p_bucket_key text,
  p_max_hits integer default 120,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  if length(p_bucket_key) > 256
     or length(p_bucket_key) < 8
     or p_max_hits not between 1 and 10000
     or p_window_seconds not between 1 and 3600 then
    raise exception 'invalid rate configuration';
  end if;
  v_window := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );
  insert into public.api_rate_windows(bucket_key,window_start,hits)
  values (p_bucket_key,v_window,1)
  on conflict (bucket_key,window_start)
  do update set hits = public.api_rate_windows.hits + 1
  returning hits into v_hits;
  return v_hits <= p_max_hits;
end; $$;
revoke all on function public.api_rate_allow(text,integer,integer)
  from public, anon, authenticated;
grant execute on function public.api_rate_allow(text,integer,integer)
  to service_role;
