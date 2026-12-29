-- Disabled pilot: server must explicitly enable voice and reserve each call before provider use.
create table if not exists public.atr_realtime_voice_calls (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 user_id uuid not null,
 created_at timestamptz not null default now(),
 provider_call_id text,
 closed_at timestamptz
);
alter table public.atr_realtime_voice_calls enable row level security;
revoke all on public.atr_realtime_voice_calls from public, anon, authenticated;
grant select, insert, update on public.atr_realtime_voice_calls to service_role;
create index if not exists atr_realtime_voice_calls_owner_day_idx on public.atr_realtime_voice_calls (tenant_id,user_id,created_at);
create or replace function public.atr_reserve_realtime_voice_call(p_tenant uuid,p_user uuid,p_daily_limit integer)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare v_id uuid;
begin
 if p_tenant is null or p_user is null or p_daily_limit is null or p_daily_limit < 1 or p_daily_limit > 3 then return null; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_tenant::text || ':' || p_user::text,0));
 if (select count(*) from public.atr_realtime_voice_calls
      where tenant_id=p_tenant and user_id=p_user and created_at >= pg_catalog.date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') >= p_daily_limit then return null; end if;
 insert into public.atr_realtime_voice_calls(tenant_id,user_id) values(p_tenant,p_user) returning id into v_id;
 return v_id;
end;
$$;
revoke execute on function public.atr_reserve_realtime_voice_call(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function public.atr_reserve_realtime_voice_call(uuid,uuid,integer) to service_role;
