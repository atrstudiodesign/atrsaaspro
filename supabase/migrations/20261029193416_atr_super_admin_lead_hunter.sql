-- Private ATR Studio workspace. Mutations are service-only SECURITY INVOKER RPCs.
create table public.atr_hunter_config (
 singleton boolean primary key default true check(singleton), tenant_id uuid not null references public.tenants(id),
 products jsonb not null default '[]', daily_search_limit integer not null default 30 check(daily_search_limit between 1 and 1000)
);
insert into public.atr_hunter_config(singleton,tenant_id)
select true,min(p.tenant_id::text)::uuid from public.profiles p join public.tenants t on t.id=p.tenant_id
where p.is_super_admin=true and lower(trim(t.name))='atr studio' having count(distinct p.tenant_id)=1;
create table public.atr_hunter_prospects (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id),
 created_by uuid references public.profiles(id) on delete set null, dedupe_key text not null check(length(dedupe_key)=64),
 name text not null, city text not null default '', address text not null default '', phone text not null default '',
 email text not null default '', tax_id text not null default '', website text not null default '',
 website_status text not null default 'not_located' check(website_status in ('found','not_located')),
 niche text not null, product_codes text[] not null, provider text not null, source_url text not null,
 source_id text not null default '', checked_at timestamptz not null,
 status text not null default 'found' check(status in ('found','contacted','qualifying','qualified','handed_off','discarded')),
 qualification jsonb not null default '{}', extras jsonb not null default '[]',
 contact_permission text not null default 'unknown' check(contact_permission in ('unknown','granted','denied')),
 permission_evidence text not null default '', notes text not null default '', archived boolean not null default false,
 lead_id uuid references public.leads(id) on delete set null, opportunity_ids uuid[] not null default '{}',
 task_id uuid references public.tasks(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(tenant_id,dedupe_key)
);
create index atr_hunter_prospects_list on public.atr_hunter_prospects(tenant_id,archived,status,updated_at desc);
create index atr_hunter_prospects_products on public.atr_hunter_prospects using gin(product_codes);
create index atr_hunter_prospects_creator on public.atr_hunter_prospects(created_by);
create index atr_hunter_prospects_lead on public.atr_hunter_prospects(lead_id);
create index atr_hunter_prospects_task on public.atr_hunter_prospects(task_id);
create table public.atr_hunter_events (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id),
 prospect_id uuid references public.atr_hunter_prospects(id) on delete cascade, actor_id uuid references public.profiles(id) on delete set null,
 event_type text not null, external_event_id text unique, details jsonb not null default '{}', created_at timestamptz not null default now()
);
create index atr_hunter_events_history on public.atr_hunter_events(tenant_id,prospect_id,created_at desc);
create index atr_hunter_events_actor on public.atr_hunter_events(actor_id);
create table public.atr_hunter_searches (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id), actor_id uuid references public.profiles(id) on delete set null,
 product_code text not null, niche text not null, region text not null, created_at timestamptz not null default now()
);
create index atr_hunter_searches_quota on public.atr_hunter_searches(tenant_id,created_at);
create index atr_hunter_searches_actor on public.atr_hunter_searches(actor_id);
alter table public.atr_hunter_config enable row level security;
alter table public.atr_hunter_prospects enable row level security;
alter table public.atr_hunter_events enable row level security;
alter table public.atr_hunter_searches enable row level security;
revoke all on public.atr_hunter_config,public.atr_hunter_prospects,public.atr_hunter_events,public.atr_hunter_searches from public,anon,authenticated;
grant select on public.atr_hunter_config,public.atr_hunter_prospects,public.atr_hunter_events,public.atr_hunter_searches to authenticated;
grant all on public.atr_hunter_config,public.atr_hunter_prospects,public.atr_hunter_events,public.atr_hunter_searches to service_role;
create policy atr_hunter_owner_config on public.atr_hunter_config for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_super_admin=true and p.role<>'client'
 and p.tenant_id=atr_hunter_config.tenant_id and coalesce(p.active_tenant_id,p.tenant_id)=atr_hunter_config.tenant_id)
);
create policy atr_hunter_owner_prospects on public.atr_hunter_prospects for select to authenticated using(tenant_id=(select c.tenant_id from public.atr_hunter_config c where c.singleton));
create policy atr_hunter_owner_events on public.atr_hunter_events for select to authenticated using(tenant_id=(select c.tenant_id from public.atr_hunter_config c where c.singleton));
create policy atr_hunter_owner_searches on public.atr_hunter_searches for select to authenticated using(tenant_id=(select c.tenant_id from public.atr_hunter_config c where c.singleton));

create function public.atr_hunter_assert_actor(p_actor uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare tid uuid;
begin
 select c.tenant_id into tid from public.atr_hunter_config c join public.profiles p on p.tenant_id=c.tenant_id
 where c.singleton and p.id=p_actor and p.is_super_admin=true and p.role<>'client' and coalesce(p.active_tenant_id,p.tenant_id)=c.tenant_id;
 if tid is null then raise exception 'hunter_forbidden' using errcode='42501'; end if; return tid;
end $$;
create function public.atr_hunter_claim_search(p_actor uuid,p_product text,p_niche text,p_region text) returns void language plpgsql security invoker set search_path='' as $$
declare tid uuid; quota integer; used integer;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('atr_hunter_search_quota'));
 select daily_search_limit into quota from public.atr_hunter_config where singleton;
 select count(*) into used from public.atr_hunter_searches where tenant_id=tid and created_at >= (date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
 if used>=quota then raise exception 'hunter_daily_limit'; end if;
 insert into public.atr_hunter_searches(tenant_id,actor_id,product_code,niche,region) values(tid,p_actor,p_product,p_niche,p_region);
end $$;
create function public.atr_hunter_import(p_actor uuid,p_rows jsonb) returns setof public.atr_hunter_prospects language plpgsql security invoker set search_path='' as $$
declare tid uuid; item jsonb; r public.atr_hunter_prospects; codes text[];
begin
 tid:=public.atr_hunter_assert_actor(p_actor);
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>20 then raise exception 'hunter_invalid_rows'; end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  select array_agg(value) into codes from jsonb_array_elements_text(item->'product_codes');
  insert into public.atr_hunter_prospects(tenant_id,created_by,dedupe_key,name,city,address,phone,email,tax_id,website,website_status,niche,product_codes,provider,source_url,source_id,checked_at)
  values(tid,p_actor,item->>'dedupe_key',item->>'name',coalesce(item->>'city',''),coalesce(item->>'address',''),coalesce(item->>'phone',''),coalesce(item->>'email',''),coalesce(item->>'tax_id',''),coalesce(item->>'website',''),item->>'website_status',item->>'niche',codes,item->>'provider',item->>'source_url',coalesce(item->>'source_id',''),(item->>'checked_at')::timestamptz)
  on conflict(tenant_id,dedupe_key) do update set product_codes=array(select distinct unnest(public.atr_hunter_prospects.product_codes||excluded.product_codes)),updated_at=now() returning * into r;
  insert into public.atr_hunter_events(tenant_id,prospect_id,actor_id,event_type,details) values(tid,r.id,p_actor,'Empresa localizada / vinculada ao produto',jsonb_build_object('provider',item->>'provider','product_codes',item->'product_codes'));return next r;
 end loop;
end $$;
create function public.atr_hunter_update(p_actor uuid,p_id uuid,p_changes jsonb) returns public.atr_hunter_prospects language plpgsql security invoker set search_path='' as $$
declare tid uuid; r public.atr_hunter_prospects; q jsonb; qualified boolean;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);
 select * into r from public.atr_hunter_prospects where id=p_id and tenant_id=tid for update;
 if not found then raise exception 'hunter_not_found'; end if;
 if r.status='handed_off' and (p_changes ? 'qualification' or p_changes ? 'status' or p_changes ? 'extras') then raise exception 'hunter_already_handed_off'; end if;
 if p_changes ? 'notes' then r.notes:=left(p_changes->>'notes',5000); end if;
 if p_changes ? 'archived' then r.archived:=(p_changes->>'archived')::boolean; end if;
 if p_changes ? 'contact_permission' then
  r.contact_permission:=p_changes->>'contact_permission';r.permission_evidence:=left(p_changes->>'permission_evidence',2000);
  if r.contact_permission<>'unknown' and coalesce(r.permission_evidence,'')='' then raise exception 'hunter_missing_permission_evidence'; end if;
 end if;
 if p_changes ? 'extras' then if jsonb_typeof(p_changes->'extras')<>'array' then raise exception 'hunter_invalid_extras'; end if;r.extras:=p_changes->'extras';end if;
 if p_changes ? 'status' then r.status:=p_changes->>'status'; end if;
 if p_changes ? 'qualification' then
  q:=p_changes->'qualification';
  qualified:=coalesce(length(trim(q->>'need'))>0 and length(trim(q->>'timeframe'))>0 and length(trim(q->>'evidence'))>0 and q->>'requested_action' in ('proposal','demo','subscribe') and q->'price_accepted'='true'::jsonb and q->'product_fit'='true'::jsonb,false);
  r.qualification:=jsonb_set(q,'{qualified}',to_jsonb(qualified));r.status:=case when qualified then 'qualified' else 'qualifying' end;
 end if;
 if r.contact_permission='denied' then r.status:='discarded';r.qualification:=r.qualification||'{"qualified":false}'::jsonb;end if;
 update public.atr_hunter_prospects set notes=r.notes,archived=r.archived,extras=r.extras,qualification=r.qualification,status=r.status,contact_permission=r.contact_permission,permission_evidence=r.permission_evidence,updated_at=now() where id=p_id returning * into r;
 insert into public.atr_hunter_events(tenant_id,prospect_id,actor_id,event_type,details) values(tid,p_id,p_actor,'Ficha / qualificação atualizada',jsonb_build_object('status',r.status,'fields',(select jsonb_agg(k) from jsonb_object_keys(p_changes) k)));return r;
end $$;
create function public.atr_hunter_apply_signal(p_id uuid,p_event_id text,p_changes jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.atr_hunter_prospects; tid uuid; eid uuid;
begin
 select * into r from public.atr_hunter_prospects where id=p_id for update;if not found then raise exception 'hunter_not_found';end if;
 tid:=public.atr_hunter_assert_actor(r.created_by);
 if r.tenant_id<>tid or r.archived or r.contact_permission='denied' or r.status in ('handed_off','discarded') then raise exception 'hunter_signal_blocked';end if;
 insert into public.atr_hunter_events(tenant_id,prospect_id,event_type,external_event_id) values(tid,p_id,'Sinal recebido da automação',p_event_id) on conflict(external_event_id) do nothing returning id into eid;
 if eid is null then return jsonb_build_object('ok',true,'duplicate',true);end if;
 r:=public.atr_hunter_update(r.created_by,p_id,jsonb_build_object('qualification',p_changes->'qualification'));return jsonb_build_object('ok',true,'status',r.status);
end $$;
create function public.atr_hunter_promote(p_actor uuid,p_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare tid uuid; r public.atr_hunter_prospects; lid uuid; oid uuid; taskid uuid; oids uuid[]:='{}'; extra jsonb; note text; actor_name text;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);select * into r from public.atr_hunter_prospects where id=p_id and tenant_id=tid for update;
 if not found then raise exception 'hunter_not_found';end if;
 if r.archived or r.contact_permission='denied' then raise exception 'hunter_not_qualified';end if;
 if r.status='handed_off' then return jsonb_build_object('lead_id',r.lead_id,'opportunity_ids',r.opportunity_ids,'task_id',r.task_id,'duplicate',true);end if;
 if r.status<>'qualified' or coalesce((r.qualification->>'qualified')::boolean,false)<>true then raise exception 'hunter_not_qualified';end if;
 note:='Caçador ATR Studio | Fonte: '||r.source_url||E'\nProduto(s): '||array_to_string(r.product_codes,', ')||E'\nNecessidade: '||(r.qualification->>'need')||E'\nPrazo: '||(r.qualification->>'timeframe')||E'\nEvidência: '||(r.qualification->>'evidence');
 select id into lid from public.leads where tenant_id=tid and ((length(regexp_replace(r.phone,'[^0-9]','','g'))>=10 and regexp_replace(phone,'[^0-9]','','g')=regexp_replace(r.phone,'[^0-9]','','g')) or (r.email<>'' and lower(email)=lower(r.email))) order by created_at limit 1;
 if lid is null then insert into public.leads(tenant_id,name,company,phone,email,source,status,notes) values(tid,r.name,r.name,r.phone,r.email,'Caçador ATR Studio','qualificado',note) returning id into lid;end if;
 insert into public.opportunities(tenant_id,title,client,value,stage,notes,niche_data) values(tid,'Sistema · '||array_to_string(r.product_codes,', ')||' · '||r.name,r.name,0,'oportunidade',note,jsonb_build_object('hunter_id',r.id,'offer_type','software','product_codes',r.product_codes,'price_pending',true)) returning id into oid;oids:=array_append(oids,oid);
 for extra in select value from jsonb_array_elements(r.extras) loop
  insert into public.opportunities(tenant_id,title,client,value,stage,notes,niche_data) values(tid,'Serviço extra · '||(extra->>'code')||' · '||r.name,r.name,0,'oportunidade',coalesce(extra->>'reason','')||E'\nFonte: '||coalesce(extra->>'evidence_url',''),jsonb_build_object('hunter_id',r.id,'offer_type','extra','service_code',extra->>'code','price_pending',true)) returning id into oid;oids:=array_append(oids,oid);
 end loop;
 select name into actor_name from public.profiles where id=p_actor;
 insert into public.tasks(tenant_id,title,description,assignee,priority,status,due_date,niche_data) values(tid,'Atender oportunidade qualificada · '||r.name,note,coalesce(actor_name,'Super Admin ATR Studio'),'alta','todo',(now() at time zone 'America/Sao_Paulo')::date,jsonb_build_object('follow_up',true,'source_type','opportunity','source_id',oids[1],'source_title',r.name,'channel','atendimento','action_kind','negociacao','hunter_id',r.id)) returning id into taskid;
 update public.atr_hunter_prospects set lead_id=lid,opportunity_ids=oids,task_id=taskid,status='handed_off',updated_at=now() where id=p_id;
 insert into public.atr_hunter_events(tenant_id,prospect_id,actor_id,event_type,details) values(tid,p_id,p_actor,'Encaminhado ao CRM e follow-up',jsonb_build_object('lead_id',lid,'opportunity_ids',oids,'task_id',taskid));return jsonb_build_object('lead_id',lid,'opportunity_ids',oids,'task_id',taskid,'duplicate',false);
end $$;
revoke all on function public.atr_hunter_assert_actor(uuid),public.atr_hunter_claim_search(uuid,text,text,text),public.atr_hunter_import(uuid,jsonb),public.atr_hunter_update(uuid,uuid,jsonb),public.atr_hunter_apply_signal(uuid,text,jsonb),public.atr_hunter_promote(uuid,uuid) from public,anon,authenticated;
grant execute on function public.atr_hunter_assert_actor(uuid),public.atr_hunter_claim_search(uuid,text,text,text),public.atr_hunter_import(uuid,jsonb),public.atr_hunter_update(uuid,uuid,jsonb),public.atr_hunter_apply_signal(uuid,text,jsonb),public.atr_hunter_promote(uuid,uuid) to service_role;
