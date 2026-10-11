create table if not exists public.tenant_document_sequences (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  proposal_next bigint not null default 1 check (proposal_next > 0),
  service_order_next bigint not null default 1 check (service_order_next > 0),
  rental_contract_next bigint not null default 1 check (rental_contract_next > 0),
  measurement_next bigint not null default 1 check (measurement_next > 0),
  updated_at timestamptz not null default now()
);
alter table public.tenant_document_sequences enable row level security;

drop policy if exists document_sequences_read on public.tenant_document_sequences;
create policy document_sequences_read on public.tenant_document_sequences for select to authenticated using (public.can_manage_tenant(tenant_id));
revoke all on public.tenant_document_sequences from anon;
grant select on public.tenant_document_sequences to authenticated;

create or replace function public.next_tenant_document_number(target_tenant uuid, document_kind text)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare result bigint;
begin
  insert into public.tenant_document_sequences(tenant_id) values(target_tenant) on conflict (tenant_id) do nothing;
  if document_kind = 'proposal' then
    update public.tenant_document_sequences set proposal_next=proposal_next+1,updated_at=now() where tenant_id=target_tenant returning proposal_next-1 into result;
  elsif document_kind = 'service_order' then
    update public.tenant_document_sequences set service_order_next=service_order_next+1,updated_at=now() where tenant_id=target_tenant returning service_order_next-1 into result;
  elsif document_kind = 'rental_contract' then
    update public.tenant_document_sequences set rental_contract_next=rental_contract_next+1,updated_at=now() where tenant_id=target_tenant returning rental_contract_next-1 into result;
  elsif document_kind = 'measurement' then
    update public.tenant_document_sequences set measurement_next=measurement_next+1,updated_at=now() where tenant_id=target_tenant returning measurement_next-1 into result;
  else raise exception 'Tipo de documento inválido'; end if;
  return result;
end;
$$;
revoke all on function public.next_tenant_document_number(uuid,text) from public,anon,authenticated;

create or replace function public.assign_proposal_number() returns trigger language plpgsql security definer set search_path=public as $$ begin if new.number is null then new.number:=public.next_tenant_document_number(new.tenant_id,'proposal'); end if; return new; end $$;
create or replace function public.assign_service_order_number() returns trigger language plpgsql security definer set search_path=public as $$ begin if new.number is null then new.number:=public.next_tenant_document_number(new.tenant_id,'service_order'); end if; return new; end $$;
revoke all on function public.assign_proposal_number() from public,anon,authenticated;
revoke all on function public.assign_service_order_number() from public,anon,authenticated;
drop trigger if exists trg_assign_proposal_number on public.proposals;
create trigger trg_assign_proposal_number before insert on public.proposals for each row execute function public.assign_proposal_number();
drop trigger if exists trg_assign_service_order_number on public.service_orders;
create trigger trg_assign_service_order_number before insert on public.service_orders for each row execute function public.assign_service_order_number();
create unique index if not exists proposals_tenant_number_uidx on public.proposals(tenant_id,number);
create unique index if not exists service_orders_tenant_number_uidx on public.service_orders(tenant_id,number);

alter table public.rentals add column if not exists contract_number bigint;
create or replace function public.assign_rental_contract_number() returns trigger language plpgsql security definer set search_path=public as $$ begin if new.contract_number is null then new.contract_number:=public.next_tenant_document_number(new.tenant_id,'rental_contract'); end if; return new; end $$;
revoke all on function public.assign_rental_contract_number() from public,anon,authenticated;
drop trigger if exists trg_assign_rental_contract_number on public.rentals;
create trigger trg_assign_rental_contract_number before insert on public.rentals for each row execute function public.assign_rental_contract_number();
create unique index if not exists rentals_tenant_contract_number_uidx on public.rentals(tenant_id,contract_number);

create table if not exists public.project_measurements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  number bigint,
  status text not null default 'draft' check(status in ('draft','submitted','approved','rejected','invoiced')),
  reference_start date,
  reference_end date,
  amount numeric not null default 0 check(amount >= 0),
  notes text not null default '',
  measured_at timestamptz,
  approved_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.measurement_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  measurement_id uuid not null references public.project_measurements(id) on delete cascade,
  description text not null,
  quantity numeric not null default 1 check(quantity >= 0),
  unit text not null default 'un',
  unit_price numeric not null default 0 check(unit_price >= 0),
  total numeric generated always as (quantity * unit_price) stored,
  source_task_id uuid references public.tasks(id) on delete set null,
  source_product_id uuid references public.products(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create or replace function public.assign_measurement_number() returns trigger language plpgsql security definer set search_path=public as $$ begin if new.number is null then new.number:=public.next_tenant_document_number(new.tenant_id,'measurement'); end if; return new; end $$;
revoke all on function public.assign_measurement_number() from public,anon,authenticated;
drop trigger if exists trg_assign_measurement_number on public.project_measurements;
create trigger trg_assign_measurement_number before insert on public.project_measurements for each row execute function public.assign_measurement_number();
create unique index if not exists project_measurements_tenant_number_uidx on public.project_measurements(tenant_id,number);
create index if not exists project_measurements_project_idx on public.project_measurements(tenant_id,project_id,created_at desc);
create index if not exists measurement_items_measurement_idx on public.measurement_items(tenant_id,measurement_id,sort_order);

alter table public.project_measurements enable row level security;
alter table public.measurement_items enable row level security;
drop policy if exists project_measurements_read on public.project_measurements;
drop policy if exists project_measurements_write on public.project_measurements;
create policy project_measurements_read on public.project_measurements for select to authenticated using (public.user_can_access_tenant(tenant_id));
create policy project_measurements_write on public.project_measurements for all to authenticated using (public.tenant_has_permission(tenant_id,'projects.write')) with check (public.tenant_has_permission(tenant_id,'projects.write'));
drop policy if exists measurement_items_read on public.measurement_items;
drop policy if exists measurement_items_write on public.measurement_items;
create policy measurement_items_read on public.measurement_items for select to authenticated using (public.user_can_access_tenant(tenant_id));
create policy measurement_items_write on public.measurement_items for all to authenticated using (public.tenant_has_permission(tenant_id,'projects.write')) with check (public.tenant_has_permission(tenant_id,'projects.write'));
revoke all on public.project_measurements,public.measurement_items from anon;
grant select,insert,update,delete on public.project_measurements,public.measurement_items to authenticated;
notify pgrst,'reload schema';
