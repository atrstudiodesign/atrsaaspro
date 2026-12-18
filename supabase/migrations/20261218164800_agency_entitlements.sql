-- No seeding, billing change, or grants to browsers.
create table public.agency_entitlement_grants (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  source text not null check (source in ('addon','manual')),
  valid_from timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  primary key (tenant_id, source),
  check (expires_at > valid_from)
);
alter table public.agency_entitlement_grants enable row level security;
revoke all on table public.agency_entitlement_grants from public, anon, authenticated, service_role;
grant select, insert, update on table public.agency_entitlement_grants to service_role;

-- Call as the authenticated user. There is deliberately no target tenant parameter.
create function public.agency_access_v1(p_permission text default 'crm.read')
returns uuid
language sql stable security definer
set search_path = ''
as $$
  with ctx as (
    select auth.uid() as actor, public.current_tenant_id() as tenant
    where p_permission in ('crm.read','crm.write')
  )
  select t.id
  from ctx join public.tenants t on t.id=ctx.tenant
  where ctx.actor is not null and t.status='active'
    and exists (
      select 1 from public.tenant_memberships m
      where m.tenant_id=t.id and m.user_id=ctx.actor and m.is_active
        and m.role in ('owner','admin','manager','sales','operations','finance','support','member')
    )
    and public.tenant_has_permission(t.id,p_permission) is true
    and (
      exists (
        select 1 from public.agency_entitlement_grants g
        where g.tenant_id=t.id and g.revoked_at is null
          and g.valid_from<=now() and g.expires_at>now()
      )
      or exists (
        select 1 from public.subscriptions s
        join public.subscription_plans p on p.id=s.plan_id
        where s.tenant_id=t.id and s.status='active' and p.active is true
          and s.current_period_end>now()
          and (s.current_period_start is null or s.current_period_start<=now())
          and p.features->'agency_management'='true'::jsonb
      )
    );
$$;
revoke all on function public.agency_access_v1(text) from public, anon, service_role;
grant execute on function public.agency_access_v1(text) to authenticated;

-- One bounded row per tenant, actor or tenant-wide sentinel, and operation.
create table public.agency_access_limits (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  actor_id uuid not null,
  scope text not null check (scope in ('status','history_read','history_write','diagnostic_ai','commercial_audit_ai')),
  window_at timestamptz not null,
  used integer not null check (used>0),
  primary key (tenant_id, actor_id, scope)
);
alter table public.agency_access_limits enable row level security;
revoke all on table public.agency_access_limits from public, anon, authenticated, service_role;

create function public.agency_consume_access_limit_v1(p_tenant uuid,p_actor uuid,p_scope text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  tenant_bucket constant uuid := '00000000-0000-0000-0000-000000000000';
  minute_at timestamptz := date_trunc('minute',clock_timestamp());
  per_user integer := case p_scope when 'status' then 60 when 'history_read' then 30
    when 'history_write' then 6 when 'diagnostic_ai' then 6 when 'commercial_audit_ai' then 2 else 0 end;
  accepted integer;
begin
  if p_tenant is null or p_actor is null or p_actor=tenant_bucket or per_user=0 then return false; end if;
  -- Individual cap first; a single already-capped actor cannot consume the tenant bucket.
  insert into public.agency_access_limits as b (tenant_id,actor_id,scope,window_at,used)
  values(p_tenant,p_actor,p_scope,minute_at,1)
  on conflict (tenant_id,actor_id,scope) do update set
    used=case when b.window_at<excluded.window_at then 1 else b.used+1 end,
    window_at=excluded.window_at
  where b.window_at<excluded.window_at or (b.window_at=excluded.window_at and b.used<per_user)
  returning used into accepted;
  if accepted is null then return false; end if;
  insert into public.agency_access_limits as b (tenant_id,actor_id,scope,window_at,used)
  values(p_tenant,tenant_bucket,p_scope,minute_at,1)
  on conflict (tenant_id,actor_id,scope) do update set
    used=case when b.window_at<excluded.window_at then 1 else b.used+1 end,
    window_at=excluded.window_at
  where b.window_at<excluded.window_at or (b.window_at=excluded.window_at and b.used < 5*per_user)
  returning used into accepted;
  return accepted is not null;
end;
$$;
revoke all on function public.agency_consume_access_limit_v1(uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.agency_consume_access_limit_v1(uuid,uuid,text) to service_role;


-- Commercial-audit snapshots are server-only; the Edge resolves and authorizes
-- the active tenant before passing it. No records or free text are returned.
create function public.agency_commercial_audit_counts_v1(p_tenant uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$
 select jsonb_build_object(
  'NO_CLOSE_DATE', count(*) filter (where o.expected_close is null),
  'NO_LINKED_CLIENT', count(*) filter (where o.client_id is null),
  'NO_POSITIVE_VALUE', count(*) filter (where o.value is null or o.value <= 0 or o.value = 'NaN'::numeric)
 )
 from public.opportunities o
 where o.tenant_id=p_tenant and o.stage in ('lead','contato','oportunidade','proposta');
$$;
revoke all on function public.agency_commercial_audit_counts_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function public.agency_commercial_audit_counts_v1(uuid) to service_role;

-- One bounded row per tenant, independent of diagnosis usage. Advance UTC
-- day monotonically and reserve the attempt in one atomic upsert.
create table public.agency_commercial_audit_quota (
 tenant_id uuid primary key references public.tenants(id) on delete cascade,
 day_utc date not null,
 used integer not null check (used between 1 and 3)
);
alter table public.agency_commercial_audit_quota enable row level security;
revoke all on table public.agency_commercial_audit_quota from public, anon, authenticated, service_role;
grant select,insert,update on table public.agency_commercial_audit_quota to service_role;

create function public.reserve_agency_commercial_audit_ai_v1(p_tenant uuid)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare
 d date := (clock_timestamp() at time zone 'UTC')::date;
 accepted integer;
begin
 if p_tenant is null then return false; end if;
 insert into public.agency_commercial_audit_quota as q (tenant_id,day_utc,used)
 values(p_tenant,d,1)
 on conflict (tenant_id) do update
 set day_utc=excluded.day_utc,used=case when q.day_utc<excluded.day_utc then 1 else q.used+1 end
 where q.day_utc<excluded.day_utc or (q.day_utc=excluded.day_utc and q.used<3)
 returning used into accepted;
 return accepted is not null;
end;
$$;
revoke all on function public.reserve_agency_commercial_audit_ai_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function public.reserve_agency_commercial_audit_ai_v1(uuid) to service_role;
