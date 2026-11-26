-- Base schema is created conditionally so clean installs and existing deployments converge.
create table if not exists public.service_reports (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 client_id uuid not null references public.clients(id) on delete restrict,
 report_number bigint,
 title text not null,
 period_start date,
 period_end date,
 status text not null default 'draft' check (status in ('draft','issued','delivered','archived')),
 summary text not null default '',
 total_items integer not null default 0,
 snapshot jsonb not null default '{}'::jsonb,
 created_by uuid references auth.users(id) on delete set null,
 issued_at timestamptz,
 delivered_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint service_reports_period_check check (period_start is null or period_end is null or period_start <= period_end),
 constraint service_reports_tenant_client_id_unique unique (tenant_id,client_id,id),
 constraint service_reports_tenant_number_unique unique (tenant_id,report_number)
);
create table if not exists public.service_report_items (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 client_id uuid not null references public.clients(id) on delete restrict,
 report_id uuid not null,
 source_type text not null check (source_type in ('task','service_order','project','ticket','manual')),
 source_id uuid,
 performed_at timestamptz,
 title text not null,
 description text not null default '',
 status text not null default '',
 quantity numeric not null default 1,
 unit text not null default 'un',
 public_notes text not null default '',
 sort_order integer not null default 0,
 created_at timestamptz not null default now(),
 constraint service_report_items_report_fk foreign key (tenant_id,client_id,report_id) references public.service_reports(tenant_id,client_id,id) on delete cascade
);
-- Harden the pre-existing service reports schema and isolate each tenant/client.
alter table public.service_report_items add column if not exists source_id uuid;
alter table public.service_report_items add column if not exists sort_order integer not null default 0;
create unique index if not exists service_report_items_source_uidx on public.service_report_items(report_id,source_type,source_id) where source_id is not null;
create index if not exists service_reports_tenant_client_created_idx on public.service_reports(tenant_id,client_id,created_at desc);
create index if not exists service_report_items_report_order_idx on public.service_report_items(tenant_id,report_id,sort_order,performed_at);
create unique index if not exists clients_tenant_id_id_uidx on public.clients(tenant_id,id);
do $$ begin
 if not exists(select 1 from pg_constraint where conname='service_reports_tenant_client_fk') then
  alter table public.service_reports add constraint service_reports_tenant_client_fk foreign key(tenant_id,client_id) references public.clients(tenant_id,id) on delete restrict;
 end if;
end $$;
create or replace function public.assign_service_report_number()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 perform pg_advisory_xact_lock(hashtext(new.tenant_id::text));
 if new.report_number is null or new.report_number<=0 then
  select coalesce(max(report_number),0)+1 into new.report_number from public.service_reports where tenant_id=new.tenant_id;
 end if;
 return new;
end;
$$;
drop trigger if exists trg_assign_service_report_number on public.service_reports;
create trigger trg_assign_service_report_number before insert on public.service_reports for each row execute function public.assign_service_report_number();
revoke all on function public.assign_service_report_number() from public,anon,authenticated;
create or replace function public.service_reports_can_read(target_tenant uuid)
returns boolean language sql stable security definer set search_path=public,auth as $$
 select coalesce(public.is_super_admin(),false)
 or (target_tenant=public.current_tenant_id() and exists(
  select 1 from public.tenant_memberships m where m.tenant_id=target_tenant and m.user_id=auth.uid() and m.is_active=true and m.role<>'client'
  and (m.role in ('owner','admin') or coalesce((m.permissions->>'reports.read')::boolean,false) or coalesce((m.permissions->>'reports.write')::boolean,false))
 ));
$$;
create or replace function public.service_reports_can_write(target_tenant uuid)
returns boolean language sql stable security definer set search_path=public,auth as $$
 select coalesce(public.is_super_admin(),false)
 or (target_tenant=public.current_tenant_id() and exists(
  select 1 from public.tenant_memberships m where m.tenant_id=target_tenant and m.user_id=auth.uid() and m.is_active=true and m.role<>'client'
  and (m.role in ('owner','admin') or coalesce((m.permissions->>'reports.write')::boolean,false))
 ));
$$;
revoke all on function public.service_reports_can_read(uuid) from public,anon;
revoke all on function public.service_reports_can_write(uuid) from public,anon;
grant execute on function public.service_reports_can_read(uuid) to authenticated,service_role;
grant execute on function public.service_reports_can_write(uuid) to authenticated,service_role;
drop policy if exists service_reports_select on public.service_reports;
drop policy if exists service_reports_insert on public.service_reports;
drop policy if exists service_reports_update on public.service_reports;
drop policy if exists service_reports_delete on public.service_reports;
create policy service_reports_select on public.service_reports for select to authenticated using(public.service_reports_can_read(tenant_id));
create policy service_reports_insert on public.service_reports for insert to authenticated with check(tenant_id=public.current_tenant_id() and public.service_reports_can_write(tenant_id));
create policy service_reports_update on public.service_reports for update to authenticated using(public.service_reports_can_write(tenant_id)) with check(tenant_id=public.current_tenant_id() and public.service_reports_can_write(tenant_id));
create policy service_reports_delete on public.service_reports for delete to authenticated using(public.service_reports_can_write(tenant_id));
drop policy if exists service_report_items_select on public.service_report_items;
drop policy if exists service_report_items_insert on public.service_report_items;
drop policy if exists service_report_items_update on public.service_report_items;
drop policy if exists service_report_items_delete on public.service_report_items;
create policy service_report_items_select on public.service_report_items for select to authenticated using(public.service_reports_can_read(tenant_id));
create policy service_report_items_insert on public.service_report_items for insert to authenticated with check(tenant_id=public.current_tenant_id() and public.service_reports_can_write(tenant_id) and exists(select 1 from public.service_reports r where r.id=report_id and r.tenant_id=tenant_id and r.client_id=client_id));
create policy service_report_items_update on public.service_report_items for update to authenticated using(public.service_reports_can_write(tenant_id)) with check(tenant_id=public.current_tenant_id() and public.service_reports_can_write(tenant_id));
create policy service_report_items_delete on public.service_report_items for delete to authenticated using(public.service_reports_can_write(tenant_id));
grant select,insert,update,delete on public.service_reports,public.service_report_items to authenticated;
