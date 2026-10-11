create table if not exists public.auth_login_limits (
  identifier_hash text primary key,
  attempts integer not null default 0 check (attempts >= 0),
  window_started timestamptz not null default now(),
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.auth_login_limits enable row level security;
revoke all on table public.auth_login_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_login_limits to service_role;
create index if not exists idx_auth_login_limits_updated_at on public.auth_login_limits(updated_at);

create or replace function public.login_rate_status(p_identifier_hash text)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  r public.auth_login_limits%rowtype;
  now_at timestamptz := now();
  retry_seconds integer := 0;
begin
  if auth.role() <> 'service_role' then
    raise exception 'forbidden';
  end if;

  select * into r
  from public.auth_login_limits
  where identifier_hash = p_identifier_hash
  for update;

  if not found then
    return jsonb_build_object('allowed', true, 'attempts', 0, 'retry_after', 0);
  end if;

  if r.blocked_until is not null and r.blocked_until > now_at then
    retry_seconds := greatest(1, ceil(extract(epoch from (r.blocked_until - now_at)))::integer);
    return jsonb_build_object('allowed', false, 'attempts', r.attempts, 'retry_after', retry_seconds);
  end if;

  if r.window_started < now_at - interval '15 minutes' then
    update public.auth_login_limits
      set attempts = 0, window_started = now_at, blocked_until = null, updated_at = now_at
      where identifier_hash = p_identifier_hash;
    return jsonb_build_object('allowed', true, 'attempts', 0, 'retry_after', 0);
  end if;

  return jsonb_build_object('allowed', true, 'attempts', r.attempts, 'retry_after', 0);
end;
$$;

create or replace function public.login_rate_record(
  p_identifier_hash text,
  p_success boolean,
  p_max_attempts integer default 10,
  p_block_minutes integer default 15
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  r public.auth_login_limits%rowtype;
  now_at timestamptz := now();
  next_attempts integer;
  next_window timestamptz;
  next_blocked timestamptz;
begin
  if auth.role() <> 'service_role' then
    raise exception 'forbidden';
  end if;
  if p_max_attempts < 1 or p_block_minutes < 1 then
    raise exception 'invalid rate limit configuration';
  end if;

  if p_success then
    delete from public.auth_login_limits where identifier_hash = p_identifier_hash;
    return jsonb_build_object('blocked', false, 'attempts', 0, 'retry_after', 0);
  end if;

  delete from public.auth_login_limits where updated_at < now_at - interval '7 days';

  select * into r
  from public.auth_login_limits
  where identifier_hash = p_identifier_hash
  for update;

  if not found or r.window_started < now_at - interval '15 minutes' then
    next_attempts := 1;
    next_window := now_at;
  else
    next_attempts := r.attempts + 1;
    next_window := r.window_started;
  end if;

  next_blocked := case when next_attempts >= p_max_attempts then now_at + make_interval(mins => p_block_minutes) else null end;

  insert into public.auth_login_limits(identifier_hash, attempts, window_started, blocked_until, updated_at)
  values(p_identifier_hash, next_attempts, next_window, next_blocked, now_at)
  on conflict(identifier_hash) do update
    set attempts = excluded.attempts,
        window_started = excluded.window_started,
        blocked_until = excluded.blocked_until,
        updated_at = excluded.updated_at;

  return jsonb_build_object(
    'blocked', next_blocked is not null,
    'attempts', next_attempts,
    'retry_after', case when next_blocked is null then 0 else p_block_minutes * 60 end
  );
end;
$$;

revoke all on function public.login_rate_status(text) from public, anon, authenticated;
revoke all on function public.login_rate_record(text,boolean,integer,integer) from public, anon, authenticated;
grant execute on function public.login_rate_status(text) to service_role;
grant execute on function public.login_rate_record(text,boolean,integer,integer) to service_role;
