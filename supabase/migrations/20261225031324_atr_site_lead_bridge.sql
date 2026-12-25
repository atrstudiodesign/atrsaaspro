-- ATR Studio website inbound CRM bridge: private, opt-in, transactionally idempotent.
create table public.atr_site_lead_sync_state (
 tenant_id uuid primary key references public.tenants(id) on delete cascade,
 enabled boolean not null default false,
 activated_at timestamptz,
 cursor_id bigint not null default 0 check(cursor_id>=0),
 last_success_at timestamptz,
 last_error text,
 constraint atr_site_bridge_activation check(not enabled or activated_at is not null)
);
create table public.atr_site_lead_receipts (
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 event_id uuid not null,
 source_id bigint not null check(source_id>0),
 lead_id uuid references public.leads(id) on delete set null,
 outcome text not null check(outcome in ('created','linked','review')),
 received_at timestamptz not null default now(),
 primary key(tenant_id,event_id),unique(tenant_id,source_id)
);
alter table public.atr_site_lead_sync_state enable row level security;
alter table public.atr_site_lead_receipts enable row level security;
revoke all on public.atr_site_lead_sync_state,public.atr_site_lead_receipts from public,anon,authenticated;
grant select,insert,update on public.atr_site_lead_sync_state,public.atr_site_lead_receipts to service_role;

-- Only pre-verified pilot tenant. Never enable a customer automatically.
insert into public.atr_site_lead_sync_state(tenant_id)
select id from public.tenants where id='d400a7f3-caa7-49f8-821d-0ead9302612b'::uuid and name='ATR Studio'
on conflict do nothing;

create or replace function public.atr_site_lead_ingest(p_expected bigint,p_records jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_tenant constant uuid:='d400a7f3-caa7-49f8-821d-0ead9302612b'::uuid;
 st public.atr_site_lead_sync_state%rowtype;
 rec jsonb; sid bigint; eid uuid; created timestamptz; previous bigint;
 existing public.atr_site_lead_receipts%rowtype; candidate public.leads%rowtype;
 normalized_phone text; normalized_email text; n integer; outcome text; chosen uuid;
 created_count integer:=0; linked_count integer:=0; review_count integer:=0;
begin
 select * into st from public.atr_site_lead_sync_state where tenant_id=v_tenant for update;
 if not found or not st.enabled or st.activated_at is null or not exists(select 1 from public.tenants where id=v_tenant and status='active') then
  return jsonb_build_object('status','disabled');
 end if;
 if p_expected is null or p_expected<>st.cursor_id then return jsonb_build_object('status','conflict'); end if;
 if jsonb_typeof(p_records) is distinct from 'array' or jsonb_array_length(p_records)>50 then raise exception 'invalid batch'; end if;
 previous:=st.cursor_id;
 for rec in select value from jsonb_array_elements(p_records) loop
  if jsonb_typeof(rec) is distinct from 'object' or jsonb_typeof(rec->'id') is distinct from 'number'
   or (rec->>'id') !~ '^[1-9][0-9]{0,15}$' or length(coalesce(rec->>'name','')) not between 2 and 160
   or length(coalesce(rec->>'phone','')) not between 8 and 40 or length(coalesce(rec->>'email',''))>320
   or coalesce(rec->>'status','') not in ('new','contacted','qualified') then raise exception 'invalid record'; end if;
  sid:=(rec->>'id')::bigint; eid:=(rec->>'event_id')::uuid; created:=(rec->>'created_at')::timestamptz;
  if sid<=previous or eid is null or created is null or created<st.activated_at or created>now() then raise exception 'invalid record scope'; end if;
  previous:=sid;
  select * into existing from public.atr_site_lead_receipts where tenant_id=v_tenant and (event_id=eid or source_id=sid);
  if found then
   if existing.event_id<>eid or existing.source_id<>sid then raise exception 'source identity mismatch'; end if;
   continue;
  end if;
  normalized_phone:=regexp_replace(coalesce(rec->>'phone',''),'[^0-9]','','g');
  normalized_email:=lower(trim(coalesce(rec->>'email','')));
  if length(normalized_phone)<8 or (normalized_email<>'' and normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
   outcome:='review'; chosen:=null;
  else
   select count(*) into n from public.leads l where l.tenant_id=v_tenant and
    (regexp_replace(coalesce(l.phone,''),'[^0-9]','','g')=normalized_phone or
     (normalized_email<>'' and lower(trim(coalesce(l.email,'')))=normalized_email));
   if n=0 then
    insert into public.leads(tenant_id,name,email,phone,source,status,notes,created_at)
     values(v_tenant,trim(rec->>'name'),nullif(normalized_email,''),trim(rec->>'phone'),'Site',
       case rec->>'status' when 'qualified' then 'qualificado' when 'contacted' then 'contato' else 'novo' end,
       left(concat_ws(E'\n','Origem: atrstudio.com.br','Serviço: '||nullif(left(rec->>'main_service',200),''),
       nullif(left(rec->>'message',5000),''),'UTM origem: '||nullif(left(rec->>'utm_source',200),''),
       'UTM mídia: '||nullif(left(rec->>'utm_medium',200),''),'UTM campanha: '||nullif(left(rec->>'utm_campaign',300),'')),6000),created)
     returning id into chosen;
    outcome:='created';
   elsif n=1 then
    select * into candidate from public.leads l where l.tenant_id=v_tenant and
     (regexp_replace(coalesce(l.phone,''),'[^0-9]','','g')=normalized_phone or
      (normalized_email<>'' and lower(trim(coalesce(l.email,'')))=normalized_email)) limit 1;
    if not found then raise exception 'candidate changed'; end if;
    if (normalized_email<>'' and trim(coalesce(candidate.email,''))<>'' and lower(trim(candidate.email))<>normalized_email)
     or (regexp_replace(coalesce(candidate.phone,''),'[^0-9]','','g')<>'' and regexp_replace(candidate.phone,'[^0-9]','','g')<>normalized_phone) then
     outcome:='review'; chosen:=null;
    else outcome:='linked';chosen:=candidate.id;
    end if;
   else outcome:='review';chosen:=null;
   end if;
  end if;
  insert into public.atr_site_lead_receipts(tenant_id,event_id,source_id,lead_id,outcome) values(v_tenant,eid,sid,chosen,outcome);
  if outcome='created' then created_count:=created_count+1; elsif outcome='linked' then linked_count:=linked_count+1; else review_count:=review_count+1; end if;
 end loop;
 update public.atr_site_lead_sync_state set cursor_id=previous,last_success_at=now(),last_error=null where tenant_id=v_tenant;
 return jsonb_build_object('status','success','cursor',previous,'created',created_count,'linked',linked_count,'review',review_count);
end;$$;
revoke all on function public.atr_site_lead_ingest(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.atr_site_lead_ingest(bigint,jsonb) to service_role;
