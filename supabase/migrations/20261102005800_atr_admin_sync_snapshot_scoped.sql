-- Applied to ATR SaaS Supabase migration 20261102005800.
-- A read-only mirror of ATR Admin inventory, scoped to the ATR Studio tenant.
-- Existing SaaS CRM clients/projects are never overwritten by this integration.
create table if not exists public.atr_admin_sync_snapshots(
 tenant_id uuid primary key references public.tenants(id) on delete cascade,
 source_generated_at timestamptz not null,
 clients jsonb not null default '[]'::jsonb check(jsonb_typeof(clients)='array'),
 projects jsonb not null default '[]'::jsonb check(jsonb_typeof(projects)='array'),
 client_count integer not null default 0 check(client_count between 0 and 500),
 project_count integer not null default 0 check(project_count between 0 and 500),
 synced_at timestamptz not null default now()
);
alter table public.atr_admin_sync_snapshots enable row level security;
revoke all on public.atr_admin_sync_snapshots from public, anon, authenticated;
grant select on public.atr_admin_sync_snapshots to authenticated;
grant all on public.atr_admin_sync_snapshots to service_role;
create policy atr_admin_sync_read on public.atr_admin_sync_snapshots
 for select to authenticated
 using(tenant_id=public.current_tenant_id()
       and public.tenant_has_permission(tenant_id,'clients.read'));
create or replace function public.record_atr_admin_sync_snapshot(
 p_tenant uuid, p_generated_at timestamptz, p_clients jsonb, p_projects jsonb
) returns boolean language plpgsql security invoker set search_path=public as $$
declare updated_row uuid;
begin
 if p_tenant is null or p_generated_at is null
    or jsonb_typeof(p_clients) <> 'array'
    or jsonb_typeof(p_projects) <> 'array'
    or jsonb_array_length(p_clients) > 500
    or jsonb_array_length(p_projects) > 500 then
  raise exception 'invalid sync snapshot';
 end if;
 insert into public.atr_admin_sync_snapshots
 (tenant_id,source_generated_at,clients,projects,client_count,project_count,synced_at)
 values(p_tenant,p_generated_at,p_clients,p_projects,
        jsonb_array_length(p_clients),jsonb_array_length(p_projects),now())
 on conflict(tenant_id) do update
 set source_generated_at=excluded.source_generated_at,
     clients=excluded.clients,projects=excluded.projects,
     client_count=excluded.client_count,project_count=excluded.project_count,
     synced_at=now()
 where excluded.source_generated_at >
       public.atr_admin_sync_snapshots.source_generated_at
 returning tenant_id into updated_row;
 return updated_row is not null;
end; $$;
revoke all on function public.record_atr_admin_sync_snapshot(uuid,timestamptz,jsonb,jsonb)
 from public,anon,authenticated;
grant execute on function public.record_atr_admin_sync_snapshot(uuid,timestamptz,jsonb,jsonb)
 to service_role;
