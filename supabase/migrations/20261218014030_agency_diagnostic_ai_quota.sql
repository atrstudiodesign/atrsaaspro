-- Guardrail for optional agency diagnostic recommendations. Disabled until edge and frontend flags are set.
create table public.agency_diagnostic_ai_quota (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  usage_day date not null,
  attempts integer not null check (attempts between 1 and 3),
  primary key (tenant_id, usage_day)
);
alter table public.agency_diagnostic_ai_quota enable row level security;
revoke all on public.agency_diagnostic_ai_quota from public, anon, authenticated;
create function public.reserve_agency_diagnostic_ai_v1(p_tenant_id uuid)
returns boolean
language sql
security definer
set search_path=''
as $$
  with slot as (
    insert into public.agency_diagnostic_ai_quota as quota (tenant_id, usage_day, attempts)
    values (p_tenant_id, (statement_timestamp() at time zone 'UTC')::date, 1)
    on conflict (tenant_id, usage_day) do update
      set attempts=quota.attempts+1 where quota.attempts<3
    returning 1
  )
  select exists(select 1 from slot);
$$;
revoke all on function public.reserve_agency_diagnostic_ai_v1(uuid) from public, anon, authenticated;
grant execute on function public.reserve_agency_diagnostic_ai_v1(uuid) to service_role;