-- Internal triage only. No public ingestion or cross-project data transfer.
create table public.shop_site_demands (
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  contact_name text not null check (length(btrim(contact_name)) between 1 and 160),
  contact_email text check (length(contact_email) <= 254),
  contact_phone text check (length(contact_phone) <= 40),
  service_name text not null check (length(btrim(service_name)) between 1 and 200),
  description text not null default '' check (length(description) <= 4000),
  urgency text not null default 'normal' check (urgency in ('low','normal','high')),
  status text not null default 'new' check (status in ('new','review','quoted','approved','working','done','lost')),
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id,id)
);
create index shop_site_demands_recent_idx on public.shop_site_demands(tenant_id,created_at desc,id);
create table public.shop_site_demand_events (
  tenant_id uuid not null,
  demand_id uuid not null,
  revision integer not null,
  previous_status text,
  status text not null,
  note text check (length(note) <= 2000),
  actor_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id,demand_id,revision),
  foreign key (tenant_id,demand_id) references public.shop_site_demands(tenant_id,id) on delete cascade
);
alter table public.shop_site_demands enable row level security;
alter table public.shop_site_demand_events enable row level security;
revoke all on public.shop_site_demands,public.shop_site_demand_events from public,anon,authenticated;
grant select on public.shop_site_demands,public.shop_site_demand_events to authenticated;

create policy shop_site_demands_view on public.shop_site_demands for select to authenticated
using (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read') and public.tenant_has_permission(tenant_id,'crm.read'));
create policy shop_site_demand_events_view on public.shop_site_demand_events for select to authenticated
using (tenant_id=(select public.current_tenant_id()) and public.tenant_has_permission(tenant_id,'services.read') and public.tenant_has_permission(tenant_id,'crm.read'));

create schema shop_demand_private;
revoke all on schema shop_demand_private from public,anon,authenticated;
grant usage on schema shop_demand_private to authenticated;
-- No direct writes from API roles. The RPCs keep the mutations and audit entries atomic.
create function shop_demand_private.shop_register_site_demand(p_id uuid,p_name text,p_email text,p_phone text,p_service text,p_description text,p_urgency text)
returns uuid language plpgsql security definer set search_path='' as $$
declare tid uuid := public.current_tenant_id(); actor uuid := auth.uid(); inserted uuid;
begin
  if actor is null or tid is null or not coalesce(public.tenant_has_permission(tid,'services.read'),false)
    or not coalesce(public.tenant_has_permission(tid,'crm.read'),false) or not coalesce(public.tenant_has_permission(tid,'crm.write'),false) then
    raise exception 'Operação não permitida.' using errcode='42501';
  end if;
  insert into public.shop_site_demands(tenant_id,id,contact_name,contact_email,contact_phone,service_name,description,urgency)
  values(tid,p_id,btrim(p_name),nullif(btrim(p_email),''),nullif(btrim(p_phone),''),btrim(p_service),coalesce(btrim(p_description),''),p_urgency)
  on conflict (tenant_id,id) do nothing returning id into inserted;
  if inserted is null then
    if not exists(select 1 from public.shop_site_demands where tenant_id=tid and id=p_id and contact_name=btrim(p_name)
      and contact_email is not distinct from nullif(btrim(p_email),'') and contact_phone is not distinct from nullif(btrim(p_phone),'')
      and service_name=btrim(p_service) and description=coalesce(btrim(p_description),'') and urgency=p_urgency) then
      raise exception 'Identificador em uso.' using errcode='23505';
    end if;
    return p_id;
  end if;
  insert into public.shop_site_demand_events(tenant_id,demand_id,revision,status,actor_id) values(tid,p_id,0,'new',actor);
  return p_id;
end;
$$;

create function shop_demand_private.shop_record_site_demand_event(p_id uuid,p_revision integer,p_status text,p_note text)
returns integer language plpgsql security definer set search_path='' as $$
declare tid uuid := public.current_tenant_id(); actor uuid := auth.uid();
  current_row public.shop_site_demands%rowtype;
  note_text text := nullif(btrim(p_note),''); next_status text;
begin
  if actor is null or tid is null or not coalesce(public.tenant_has_permission(tid,'services.read'),false)
    or not coalesce(public.tenant_has_permission(tid,'crm.read'),false) or not coalesce(public.tenant_has_permission(tid,'crm.write'),false) then
    raise exception 'Operação não permitida.' using errcode='42501';
  end if;
  select * into current_row from public.shop_site_demands where tenant_id=tid and id=p_id for update;
  if not found then raise exception 'Demanda não encontrada.' using errcode='P0002'; end if;
  if p_revision is distinct from current_row.revision then
    raise exception 'A demanda mudou. Atualize a fila.' using errcode='40001';
  end if;
  next_status := coalesce(p_status,current_row.status);
  if (next_status=current_row.status and note_text is null) or length(note_text)>2000 then
    raise exception 'Informe uma nova etapa ou observação válida.' using errcode='22023';
  end if;
  update public.shop_site_demands set status=next_status,revision=revision+1,updated_at=now() where tenant_id=tid and id=p_id;
  insert into public.shop_site_demand_events(tenant_id,demand_id,revision,previous_status,status,note,actor_id)
  values(tid,p_id,p_revision+1,current_row.status,next_status,note_text,actor);
  return p_revision+1;
end;
$$;
create function public.shop_register_site_demand(p_id uuid,p_name text,p_email text,p_phone text,p_service text,p_description text,p_urgency text)
returns uuid language sql security invoker set search_path='' as $$
  select shop_demand_private.shop_register_site_demand(p_id,p_name,p_email,p_phone,p_service,p_description,p_urgency);
$$;
create function public.shop_record_site_demand_event(p_id uuid,p_revision integer,p_status text,p_note text)
returns integer language sql security invoker set search_path='' as $$
  select shop_demand_private.shop_record_site_demand_event(p_id,p_revision,p_status,p_note);
$$;
revoke all on function public.shop_register_site_demand(uuid,text,text,text,text,text,text),
  public.shop_record_site_demand_event(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.shop_register_site_demand(uuid,text,text,text,text,text,text),
  public.shop_record_site_demand_event(uuid,integer,text,text) to authenticated;

revoke all on function shop_demand_private.shop_register_site_demand(uuid,text,text,text,text,text,text),
  shop_demand_private.shop_record_site_demand_event(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function shop_demand_private.shop_register_site_demand(uuid,text,text,text,text,text,text),
  shop_demand_private.shop_record_site_demand_event(uuid,integer,text,text) to authenticated;
