create table public.agency_diagnostic_history (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 questionnaire_version smallint not null check (questionnaire_version > 0),
 scores smallint[] not null check (
   cardinality(scores) = 6 and array_ndims(scores) = 1 and array_lower(scores,1) = 1
   and array_position(scores, null::smallint) is null and 0 <= all(scores) and 100 >= all(scores)
 ),
 created_at timestamptz not null default now()
);
create index agency_diagnostic_history_tenant_created_idx
 on public.agency_diagnostic_history (tenant_id, created_at desc, id desc);
alter table public.agency_diagnostic_history enable row level security;
revoke all on public.agency_diagnostic_history from public, anon, authenticated;
grant select, insert on public.agency_diagnostic_history to service_role;
