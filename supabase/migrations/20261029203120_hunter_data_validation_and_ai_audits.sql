alter table public.atr_hunter_config add column daily_audit_limit integer not null default 100 check(daily_audit_limit between 1 and 1000);
alter table public.atr_hunter_config add column audit_required boolean not null default true;
alter table public.atr_hunter_prospects add column validation jsonb not null default '{}';
alter table public.atr_hunter_prospects add column last_audit_at timestamptz;
alter table public.atr_hunter_prospects add column data_quality text not null default 'pending' check(data_quality in ('pending','verified','conflict','unverified'));
create unique index atr_hunter_config_tenant on public.atr_hunter_config(tenant_id);
create index atr_hunter_events_prospect on public.atr_hunter_events(prospect_id);
create table public.atr_hunter_audits (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id),
 prospect_id uuid not null references public.atr_hunter_prospects(id) on delete cascade,
 actor_id uuid references public.profiles(id) on delete set null,
 status text not null default 'running' check(status in ('running','completed','abandoned')),
 using_ai boolean not null default false, fingerprint text not null check(length(fingerprint)=64),
 input_snapshot jsonb not null, report jsonb not null default '{}', started_at timestamptz not null default now(), completed_at timestamptz
);
create index atr_hunter_audits_owner on public.atr_hunter_audits(tenant_id,started_at desc);
create index atr_hunter_audits_prospect on public.atr_hunter_audits(prospect_id,started_at desc);
create index atr_hunter_audits_actor on public.atr_hunter_audits(actor_id);
create unique index atr_hunter_audits_one_running on public.atr_hunter_audits(prospect_id) where status='running';
alter table public.atr_hunter_audits enable row level security;
revoke all on public.atr_hunter_audits from public,anon,authenticated;
grant select on public.atr_hunter_audits to authenticated;
grant all on public.atr_hunter_audits to service_role;
create policy atr_hunter_owner_audits on public.atr_hunter_audits for select to authenticated using(tenant_id=(select tenant_id from public.atr_hunter_config where singleton));

create function public.atr_hunter_save_connections(p_actor uuid,p_config jsonb,p_secrets jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare tid uuid; refs jsonb; k text; v text; ref text;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);
 if coalesce(p_config->>'search_provider','') not in ('places','gateway','tavily','custom') or coalesce(p_config->>'model','') !~ '^(gemini-[a-zA-Z0-9._-]+|[a-zA-Z0-9-]+/[a-zA-Z0-9._-]+)$' then raise exception 'hunter_invalid_config';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('atr_hunter_connections'));
 select secret_refs into refs from public.platform_integrations where provider='lead_hunter';refs:=coalesce(refs,'{}');
 for k,v in select key,value from jsonb_each_text(coalesce(p_secrets,'{}')) loop
  if k not in ('gemini_api_key','google_places_api_key','gateway_api_key','tavily_api_key') or length(v)<12 or length(v)>8192 then raise exception 'hunter_invalid_secret';end if;
  ref:='atr_hunter_'||tid::text||'_'||k;
  perform public.store_integration_secret(ref,v);refs:=refs||jsonb_build_object(k,ref);
 end loop;
 insert into public.platform_integrations(provider,status,config,secret_refs) values('lead_hunter','configured',jsonb_build_object('search_provider',p_config->>'search_provider','ai_provider',p_config->>'ai_provider','model',p_config->>'model','auto_validate',p_config->'auto_validate','auto_ai',p_config->'auto_ai'),refs)
 on conflict(provider) do update set config=excluded.config,secret_refs=excluded.secret_refs,status='configured',updated_at=now();
 insert into public.atr_hunter_events(tenant_id,actor_id,event_type,details) values(tid,p_actor,'Conexões de busca e IA atualizadas',jsonb_build_object('search_provider',p_config->>'search_provider','ai_provider',p_config->>'ai_provider','model',p_config->>'model'));
end $$;
create function public.atr_hunter_begin_audit(p_actor uuid,p_id uuid,p_fingerprint text,p_using_ai boolean) returns public.atr_hunter_audits language plpgsql security invoker set search_path='' as $$
declare tid uuid; p public.atr_hunter_prospects; run public.atr_hunter_audits; quota integer; used integer;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('atr_hunter_audit_quota'));
 select * into p from public.atr_hunter_prospects where id=p_id and tenant_id=tid for update;
 if not found or p.archived then raise exception 'hunter_not_found';end if;
 update public.atr_hunter_audits set status='abandoned',completed_at=now() where prospect_id=p_id and status='running' and started_at<now()-interval '5 minutes';
 if exists(select 1 from public.atr_hunter_audits where prospect_id=p_id and status='running') then raise exception 'hunter_audit_running';end if;
 select daily_audit_limit into quota from public.atr_hunter_config where singleton;
 select count(*) into used from public.atr_hunter_audits where tenant_id=tid and started_at>=(date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
 if used>=quota then raise exception 'hunter_audit_daily_limit';end if;
 insert into public.atr_hunter_audits(tenant_id,prospect_id,actor_id,using_ai,fingerprint,input_snapshot)
 values(tid,p_id,p_actor,p_using_ai,p_fingerprint,jsonb_build_array(p.name,p.source_url,p.website,p.tax_id,p.phone,p.email,p.city)) returning * into run;
 return run;
end $$;
create function public.atr_hunter_finish_audit(p_actor uuid,p_run uuid,p_report jsonb) returns public.atr_hunter_prospects language plpgsql security invoker set search_path='' as $$
declare tid uuid; run public.atr_hunter_audits; p public.atr_hunter_prospects; audit_report jsonb; target_id uuid;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);
 select prospect_id into target_id from public.atr_hunter_audits where id=p_run and tenant_id=tid and actor_id=p_actor;
 if not found then raise exception 'hunter_audit_outdated';end if;
 select * into p from public.atr_hunter_prospects where id=target_id and tenant_id=tid for update;
 select * into run from public.atr_hunter_audits where id=p_run and tenant_id=tid and actor_id=p_actor for update;
 if run.status<>'running' then raise exception 'hunter_audit_outdated';end if;
 if p.archived or run.input_snapshot<>jsonb_build_array(p.name,p.source_url,p.website,p.tax_id,p.phone,p.email,p.city) or coalesce(p_report->>'fingerprint','')<>run.fingerprint then raise exception 'hunter_audit_outdated';end if;
 if coalesce(p_report->>'state','') not in ('verified','conflict','unverified') then raise exception 'hunter_invalid_report';end if;
 audit_report:=p_report||jsonb_build_object('audit_id',run.id,'checked_at',now());
 update public.atr_hunter_audits set status='completed',completed_at=now(),report=audit_report where id=p_run;
 update public.atr_hunter_prospects set validation=audit_report,last_audit_at=now(),data_quality=audit_report->>'state',updated_at=now() where id=p.id returning * into p;
 insert into public.atr_hunter_events(tenant_id,prospect_id,actor_id,event_type,details) values(tid,p.id,p_actor,'Dados e fontes auditados',jsonb_build_object('audit_id',run.id,'state',audit_report->>'state','ai_status',audit_report->'ai'->>'status'));
 if p.status='qualified' and p.qualification->>'origin'='automation' and p.data_quality='verified' and p.contact_permission<>'denied' then
  perform public.atr_hunter_promote(p_actor,p.id);select * into p from public.atr_hunter_prospects where id=p.id;
 end if;
 return p;
end $$;
create function public.atr_hunter_apply_suggestion(p_actor uuid,p_id uuid,p_audit uuid,p_index integer,p_dedupe text) returns public.atr_hunter_prospects language plpgsql security invoker set search_path='' as $$
declare tid uuid; p public.atr_hunter_prospects; suggestion jsonb; field text; value text;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);select * into p from public.atr_hunter_prospects where id=p_id and tenant_id=tid for update;
 if not found then raise exception 'hunter_not_found';end if;
 if p.archived or p.status='handed_off' or p.validation->>'audit_id'<>p_audit::text or p.data_quality='pending' or p_index<0 then raise exception 'hunter_audit_outdated';end if;
 suggestion:=p.validation->'suggestions'->p_index;field:=suggestion->>'field';value:=suggestion->>'value';
 if coalesce(field,'') not in ('phone','email','tax_id') or coalesce(value,'')='' or jsonb_array_length(coalesce(suggestion->'evidence_ids','[]'))=0 or length(p_dedupe)<>64 then raise exception 'hunter_invalid_suggestion';end if;
 update public.atr_hunter_prospects set phone=case when field='phone' then value else phone end,email=case when field='email' then value else email end,tax_id=case when field='tax_id' then value else tax_id end,dedupe_key=p_dedupe,data_quality='pending',validation=validation||'{"state":"outdated"}'::jsonb,updated_at=now() where id=p_id returning * into p;
 insert into public.atr_hunter_events(tenant_id,prospect_id,actor_id,event_type,details) values(tid,p_id,p_actor,'Dado publicado incorporado após revisão',jsonb_build_object('field',field,'audit_id',p_audit));return p;
end $$;

create or replace function public.atr_hunter_apply_signal(p_id uuid,p_event_id text,p_changes jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.atr_hunter_prospects; tid uuid; eid uuid; prior_prospect uuid; handoff jsonb;
begin
 select * into r from public.atr_hunter_prospects where id=p_id for update;if not found then raise exception 'hunter_not_found';end if;
 tid:=public.atr_hunter_assert_actor(r.created_by);
 if r.tenant_id<>tid then raise exception 'hunter_forbidden' using errcode='42501';end if;
 select prospect_id into prior_prospect from public.atr_hunter_events where external_event_id=p_event_id;
 if found then if prior_prospect<>p_id then raise exception 'hunter_event_conflict';end if;return jsonb_build_object('ok',true,'duplicate',true);end if;
 if r.archived or r.contact_permission='denied' or r.status in ('handed_off','discarded') then raise exception 'hunter_signal_blocked';end if;
 insert into public.atr_hunter_events(tenant_id,prospect_id,event_type,external_event_id) values(tid,p_id,'Sinal recebido da automação',p_event_id) on conflict(external_event_id) do nothing returning id into eid;
 if eid is null then raise exception 'hunter_event_conflict';end if;
 r:=public.atr_hunter_update(r.created_by,p_id,jsonb_build_object('qualification',(p_changes->'qualification')||'{"origin":"automation"}'::jsonb));
 if r.status='qualified' then
  if (select audit_required from public.atr_hunter_config where singleton) and (r.data_quality<>'verified' or r.last_audit_at is null or r.last_audit_at<now()-interval '30 days') then return jsonb_build_object('ok',true,'status','qualified','awaiting_audit',true);end if;
  handoff:=public.atr_hunter_promote(r.created_by,p_id);return jsonb_build_object('ok',true,'status','handed_off','handoff',handoff);
 end if;return jsonb_build_object('ok',true,'status',r.status);
end $$;
revoke all on function public.atr_hunter_save_connections(uuid,jsonb,jsonb),public.atr_hunter_begin_audit(uuid,uuid,text,boolean),public.atr_hunter_finish_audit(uuid,uuid,jsonb),public.atr_hunter_apply_suggestion(uuid,uuid,uuid,integer,text),public.atr_hunter_apply_signal(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.atr_hunter_save_connections(uuid,jsonb,jsonb),public.atr_hunter_begin_audit(uuid,uuid,text,boolean),public.atr_hunter_finish_audit(uuid,uuid,jsonb),public.atr_hunter_apply_suggestion(uuid,uuid,uuid,integer,text),public.atr_hunter_apply_signal(uuid,text,jsonb) to service_role;

create or replace function public.atr_hunter_promote(p_actor uuid,p_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare tid uuid; r public.atr_hunter_prospects; lid uuid; oid uuid; taskid uuid; oids uuid[]:='{}'; extra jsonb; note text; actor_name text;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);select * into r from public.atr_hunter_prospects where id=p_id and tenant_id=tid for update;
 if not found then raise exception 'hunter_not_found';end if;
 if r.archived or r.contact_permission='denied' then raise exception 'hunter_not_qualified';end if;
 if r.status='handed_off' then return jsonb_build_object('lead_id',r.lead_id,'opportunity_ids',r.opportunity_ids,'task_id',r.task_id,'duplicate',true);end if;
 if r.status<>'qualified' or coalesce((r.qualification->>'qualified')::boolean,false)<>true then raise exception 'hunter_not_qualified';end if;
 if (select audit_required from public.atr_hunter_config where singleton) and (r.data_quality<>'verified' or r.last_audit_at is null or r.last_audit_at<now()-interval '30 days') then raise exception 'hunter_data_not_verified';end if;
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
