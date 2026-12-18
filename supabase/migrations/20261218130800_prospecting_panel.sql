-- Isolated workspace prospecting records. No customer data or production defaults are seeded here.
create table public.prospecting_records (
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 kind text not null check (kind in ('baseline','goals','leads','posts','schedules','tasks','scripts','sprint','metrics','products')),
 id text not null check (id ~ '^[A-Za-z0-9_.:-]{1,120}$'),
 native_key text,
 record jsonb not null check (jsonb_typeof(record)='object' and octet_length(record::text)<=30000),
 origin text not null check (origin in ('seed','manual','external')),
 provider text,
 created_by uuid not null,
 updated_by uuid not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 deleted_at timestamptz,
 primary key (tenant_id,kind,id),
 check ((origin='external') = (provider is not null))
);
create unique index prospecting_native_key_v1 on public.prospecting_records(tenant_id,kind,native_key) where native_key is not null;
create index prospecting_live_v1 on public.prospecting_records(tenant_id,kind) where deleted_at is null;

create table public.prospecting_imports (
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 version text not null check (version ~ '^[A-Za-z0-9_.:-]{1,120}$'),
 imported_by uuid not null,
 imported_at timestamptz not null default now(),
 primary key (tenant_id,version)
);

alter table public.prospecting_records enable row level security;
alter table public.prospecting_imports enable row level security;
revoke all on public.prospecting_records, public.prospecting_imports from public, anon, authenticated, service_role;
-- Keep the snapshot coherent even when the caller's REST max_rows is 1000.
create function public.prospecting_snapshot_v1(p_tenant uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(sets.kind,sets.records),'{}'::jsonb)
 from (
  select r.kind,jsonb_agg(r.record || jsonb_build_object('id',r.id) order by r.created_at,r.id) as records
  from public.prospecting_records r where r.tenant_id=p_tenant and r.deleted_at is null group by r.kind
 ) sets;
$$;
revoke all on function public.prospecting_snapshot_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function public.prospecting_snapshot_v1(uuid) to service_role;

-- The authenticated user and active workspace are derived in the Edge Function.
-- This RPC is not callable from a frontend or with an anonymous key.
create function public.prospecting_apply_v1(
 p_tenant uuid, p_actor uuid, p_action text, p_rows jsonb, p_tag text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 entry jsonb; k text; key_id text; native_value text; body jsonb;
 prior public.prospecting_records%rowtype;
 has_prior boolean; touched integer:=0; kept integer:=0;
 latest jsonb; found_rows integer; next_origin text;
begin
 if p_actor is null or p_tenant is null or
    not exists (select 1 from public.profiles p where p.id=p_actor) or
    exists (select 1 from public.tenant_memberships m where m.user_id=p_actor and m.tenant_id=p_tenant and m.role='client')
    or not (
      exists (select 1 from public.tenant_memberships m where m.user_id=p_actor and m.tenant_id=p_tenant and m.is_active=true and m.role<>'client')
      or exists (select 1 from public.profiles p join public.super_admins a on a.user_id=p.id where p.id=p_actor and p.is_super_admin=true)
    )
 then raise exception using errcode='42501', message='Empresa ou usuário não autorizado.'; end if;
 if p_action is null or p_action not in ('upsert','delete','seed','sync') or p_rows is null or jsonb_typeof(p_rows) <> 'array'
 then raise exception using errcode='22023',message='Operação inválida.'; end if;
 if jsonb_array_length(p_rows) not between 1 and 150 or
    (p_action in ('upsert','delete') and jsonb_array_length(p_rows)<>1)
 then raise exception using errcode='22023',message='Quantidade inválida.'; end if;
 if (p_action='seed' and (p_tag is null or p_tag!~'^[A-Za-z0-9_.:-]{1,120}$'))
   or (p_action='sync' and (p_tag is null or p_tag!~'^[a-z][a-z0-9_-]{0,31}$'))
 then raise exception using errcode='22023',message='Versão ou fonte inválida.'; end if;
 -- Align matching by native_value key and direct ID under one tenant transaction lock.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('prospecting:v1:'||p_tenant::text,0));
 if p_action='seed' then
  if not (
    exists (select 1 from public.tenant_memberships m where m.user_id=p_actor and m.tenant_id=p_tenant and m.is_active=true and m.role='owner')
    or exists (select 1 from public.profiles p join public.super_admins a on a.user_id=p.id where p.id=p_actor and p.is_super_admin=true)
  ) then raise exception using errcode='42501',message='Importação inicial reservada ao dono ou Super Admin.'; end if;
  insert into public.prospecting_imports(tenant_id,version,imported_by) values(p_tenant,p_tag,p_actor) on conflict do nothing;
  get diagnostics found_rows = row_count;
  if found_rows=0 then return jsonb_build_object('ok',true,'alreadyImported',true,'applied',0,'protected',0); end if;
 end if;
 for entry in select value from jsonb_array_elements(p_rows) loop
  k:=entry->>'kind'; key_id:=entry->>'id'; native_value:=entry->>'natural'; body:=entry->'record';
  if k is null or k not in ('baseline','goals','leads','posts','schedules','tasks','scripts','sprint','metrics','products')
   or key_id is null or key_id !~ '^[A-Za-z0-9_.:-]{1,120}$'
   or (p_action='sync' and k not in ('metrics','posts','tasks'))
   or (native_value is not null and (k<>'posts' or native_value!~'^instagram:[A-Za-z0-9_-]{1,100}$'))
  then raise exception using errcode='22023',message='Registro inválido.'; end if;
  if p_action<>'delete' and (body is null or jsonb_typeof(body)<>'object' or octet_length(body::text)>30000)
  then raise exception using errcode='22023',message='Dados inválidos.'; end if;
  if k='metrics' and p_action<>'delete' and key_id is distinct from ('metric-'||(body->>'date'))
  then raise exception using errcode='22023',message='Identificador da medição inválido.'; end if;
  if p_action='delete' then
   update public.prospecting_records
    set deleted_at=clock_timestamp(), updated_at=clock_timestamp(), updated_by=p_actor, origin='manual', provider=null
    where tenant_id=p_tenant and kind=k and id=key_id and deleted_at is null;
   return jsonb_build_object('ok',true);
  end if;
  select * into prior from public.prospecting_records
   where tenant_id=p_tenant and kind=k and (id=key_id or (native_value is not null and native_key=native_value))
   order by (id=key_id) desc limit 1;
  has_prior:=found;
  if has_prior then
   -- A saved edit, seed, another source, or a deletion wins against automation.
   if p_action='seed' or (p_action='sync' and (prior.origin<>'external' or prior.provider is distinct from p_tag or prior.deleted_at is not null))
   then kept:=kept+1;continue; end if;
   if p_action='upsert' and prior.id<>key_id then
    raise exception using errcode='23505',message='Já existe um registro deste post no painel.';
   end if;
  elsif (select count(*) from public.prospecting_records r where r.tenant_id=p_tenant)>=5000 then
   raise exception using errcode='54000',message='Limite de registros do painel atingido.';
  end if;
  next_origin:=case p_action when 'seed' then 'seed' when 'sync' then 'external' else 'manual' end;
  if has_prior then
   update public.prospecting_records set record=body, native_key=native_value, updated_by=p_actor,
      updated_at=clock_timestamp(), deleted_at=null, origin=next_origin, provider=case when p_action='sync' then p_tag else null end
    where tenant_id=p_tenant and kind=k and id=prior.id;
   latest:=body || jsonb_build_object('id',prior.id);
  else
   insert into public.prospecting_records(tenant_id,kind,id,native_key,record,origin,provider,created_by,updated_by)
    values(p_tenant,k,key_id,native_value,body,next_origin,case when p_action='sync' then p_tag else null end,p_actor,p_actor);
   latest:=body || jsonb_build_object('id',key_id);
  end if;
  touched:=touched+1;
 end loop;
 if p_action='upsert' then return jsonb_build_object('record',latest);end if;
 return jsonb_build_object('ok',true,'applied',touched,'protected',kept,'alreadyImported',false);
end;
$$;
revoke all on function public.prospecting_apply_v1(uuid,uuid,text,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.prospecting_apply_v1(uuid,uuid,text,jsonb,text) to service_role;

notify pgrst,'reload schema';

