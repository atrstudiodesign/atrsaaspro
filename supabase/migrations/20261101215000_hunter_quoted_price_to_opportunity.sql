create or replace function public.atr_hunter_update(p_actor uuid,p_id uuid,p_changes jsonb)
returns public.atr_hunter_prospects
language plpgsql
security invoker
set search_path=''
as $$
declare
  tid uuid;
  r public.atr_hunter_prospects;
  q jsonb;
  qualified boolean;
  quoted numeric;
begin
  tid:=public.atr_hunter_assert_actor(p_actor);
  select * into r from public.atr_hunter_prospects where id=p_id and tenant_id=tid for update;
  if not found then raise exception 'hunter_not_found'; end if;
  if r.status='handed_off' and (p_changes ? 'qualification' or p_changes ? 'status' or p_changes ? 'extras') then raise exception 'hunter_already_handed_off'; end if;
  if p_changes ? 'notes' then r.notes:=left(p_changes->>'notes',5000); end if;
  if p_changes ? 'archived' then r.archived:=(p_changes->>'archived')::boolean; end if;
  if p_changes ? 'contact_permission' then
    r.contact_permission:=p_changes->>'contact_permission';
    r.permission_evidence:=left(p_changes->>'permission_evidence',2000);
    if r.contact_permission<>'unknown' and coalesce(r.permission_evidence,'')='' then raise exception 'hunter_missing_permission_evidence'; end if;
  end if;
  if p_changes ? 'extras' then
    if jsonb_typeof(p_changes->'extras')<>'array' then raise exception 'hunter_invalid_extras'; end if;
    r.extras:=p_changes->'extras';
  end if;
  if p_changes ? 'status' then r.status:=p_changes->>'status'; end if;
  if p_changes ? 'qualification' then
    q:=p_changes->'qualification';
    begin
      quoted:=coalesce(nullif(q->>'quoted_price','')::numeric,0);
    exception when others then
      quoted:=0;
    end;
    qualified:=coalesce(
      length(trim(q->>'need'))>0
      and length(trim(q->>'timeframe'))>0
      and length(trim(q->>'evidence'))>0
      and q->>'requested_action' in ('proposal','demo','subscribe')
      and q->'price_accepted'='true'::jsonb
      and quoted>0 and quoted<=10000000
      and q->'product_fit'='true'::jsonb,
      false
    );
    q:=jsonb_set(q,'{quoted_price}',to_jsonb(round(greatest(quoted,0),2)),true);
    r.qualification:=jsonb_set(q,'{qualified}',to_jsonb(qualified));
    r.status:=case when qualified then 'qualified' else 'qualifying' end;
  end if;
  if r.contact_permission='denied' then
    r.status:='discarded';
    r.qualification:=r.qualification||'{"qualified":false}'::jsonb;
  end if;
  update public.atr_hunter_prospects
  set notes=r.notes,archived=r.archived,extras=r.extras,qualification=r.qualification,status=r.status,
      contact_permission=r.contact_permission,permission_evidence=r.permission_evidence,updated_at=now()
  where id=p_id
  returning * into r;
  insert into public.atr_hunter_events(tenant_id,prospect_id,actor_id,event_type,details)
  values(tid,p_id,p_actor,'Ficha / qualificação atualizada',jsonb_build_object(
    'status',r.status,
    'quoted_price',r.qualification->'quoted_price',
    'fields',(select jsonb_agg(k) from jsonb_object_keys(p_changes) k)
  ));
  return r;
end $$;

create or replace function public.atr_hunter_promote(p_actor uuid,p_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path=''
as $$
declare
  tid uuid;
  r public.atr_hunter_prospects;
  lid uuid;
  oid uuid;
  taskid uuid;
  oids uuid[]:='{}';
  extra jsonb;
  note text;
  actor_name text;
  quoted numeric;
begin
  tid:=public.atr_hunter_assert_actor(p_actor);
  select * into r from public.atr_hunter_prospects where id=p_id and tenant_id=tid for update;
  if not found then raise exception 'hunter_not_found'; end if;
  if r.archived or r.contact_permission='denied' then raise exception 'hunter_not_qualified'; end if;
  if r.status='handed_off' then
    return jsonb_build_object('lead_id',r.lead_id,'opportunity_ids',r.opportunity_ids,'task_id',r.task_id,'duplicate',true);
  end if;
  if r.status<>'qualified' or coalesce((r.qualification->>'qualified')::boolean,false)<>true then raise exception 'hunter_not_qualified'; end if;
  if (select audit_required from public.atr_hunter_config where singleton)
     and (r.data_quality<>'verified' or r.last_audit_at is null or r.last_audit_at<now()-interval '30 days')
  then raise exception 'hunter_data_not_verified'; end if;
  quoted:=coalesce(nullif(r.qualification->>'quoted_price','')::numeric,0);
  if quoted<=0 then raise exception 'hunter_missing_quoted_price'; end if;
  note:='Caçador ATR Studio | Fonte: '||r.source_url
    ||E'\nProduto(s): '||array_to_string(r.product_codes,', ')
    ||E'\nNecessidade: '||(r.qualification->>'need')
    ||E'\nPrazo: '||(r.qualification->>'timeframe')
    ||E'\nValor cotado: R$ '||to_char(quoted,'FM999999990D00')
    ||E'\nEvidência: '||(r.qualification->>'evidence');
  select id into lid from public.leads
  where tenant_id=tid and (
    (length(regexp_replace(r.phone,'[^0-9]','','g'))>=10 and regexp_replace(phone,'[^0-9]','','g')=regexp_replace(r.phone,'[^0-9]','','g'))
    or (r.email<>'' and lower(email)=lower(r.email))
  )
  order by created_at limit 1;
  if lid is null then
    insert into public.leads(tenant_id,name,company,phone,email,source,status,notes)
    values(tid,r.name,r.name,r.phone,r.email,'Caçador ATR Studio','qualificado',note)
    returning id into lid;
  end if;
  insert into public.opportunities(tenant_id,title,client,value,stage,notes,niche_data)
  values(
    tid,
    'Sistema · '||array_to_string(r.product_codes,', ')||' · '||r.name,
    r.name,
    quoted,
    'oportunidade',
    note,
    jsonb_build_object('hunter_id',r.id,'offer_type','software','product_codes',r.product_codes,'price_pending',false,'quoted_price',quoted)
  )
  returning id into oid;
  oids:=array_append(oids,oid);
  for extra in select value from jsonb_array_elements(r.extras) loop
    insert into public.opportunities(tenant_id,title,client,value,stage,notes,niche_data)
    values(
      tid,
      'Serviço extra · '||(extra->>'code')||' · '||r.name,
      r.name,
      0,
      'oportunidade',
      coalesce(extra->>'reason','')||E'\nFonte: '||coalesce(extra->>'evidence_url',''),
      jsonb_build_object('hunter_id',r.id,'offer_type','extra','service_code',extra->>'code','price_pending',true)
    )
    returning id into oid;
    oids:=array_append(oids,oid);
  end loop;
  select name into actor_name from public.profiles where id=p_actor;
  insert into public.tasks(tenant_id,title,description,assignee,priority,status,due_date,niche_data)
  values(
    tid,
    case when r.qualification->>'requested_action'='proposal'
      then 'Preparar proposta solicitada · '||r.name
      else 'Atender oportunidade qualificada · '||r.name end,
    note,
    coalesce(actor_name,'Super Admin ATR Studio'),
    'alta',
    'todo',
    (now() at time zone 'America/Sao_Paulo')::date,
    jsonb_build_object(
      'follow_up',true,'source_type','opportunity','source_id',oids[1],
      'source_title',r.name,'channel','atendimento',
      'action_kind',case when r.qualification->>'requested_action'='proposal' then 'proposta' else 'negociacao' end,
      'hunter_id',r.id,'quoted_price',quoted
    )
  )
  returning id into taskid;
  update public.atr_hunter_prospects
  set lead_id=lid,opportunity_ids=oids,task_id=taskid,status='handed_off',updated_at=now()
  where id=p_id;
  insert into public.atr_hunter_events(tenant_id,prospect_id,actor_id,event_type,details)
  values(tid,p_id,p_actor,'Encaminhado ao CRM e follow-up',jsonb_build_object(
    'lead_id',lid,'opportunity_ids',oids,'task_id',taskid,'quoted_price',quoted,
    'requested_action',r.qualification->>'requested_action'
  ));
  return jsonb_build_object('lead_id',lid,'opportunity_ids',oids,'task_id',taskid,'quoted_price',quoted,'duplicate',false);
end $$;

revoke all on function public.atr_hunter_update(uuid,uuid,jsonb),public.atr_hunter_promote(uuid,uuid) from public,anon,authenticated;
grant execute on function public.atr_hunter_update(uuid,uuid,jsonb),public.atr_hunter_promote(uuid,uuid) to service_role;