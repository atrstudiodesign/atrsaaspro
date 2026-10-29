-- Verified signed callbacks hand qualified opportunities to CRM without manual intervention.
create or replace function public.atr_hunter_apply_signal(p_id uuid,p_event_id text,p_changes jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.atr_hunter_prospects; tid uuid; eid uuid; prior_prospect uuid; handoff jsonb;
begin
 select * into r from public.atr_hunter_prospects where id=p_id for update;if not found then raise exception 'hunter_not_found';end if;
 tid:=public.atr_hunter_assert_actor(r.created_by);
 if r.tenant_id<>tid then raise exception 'hunter_forbidden' using errcode='42501';end if;
 select prospect_id into prior_prospect from public.atr_hunter_events where external_event_id=p_event_id;
 if found then
  if prior_prospect<>p_id then raise exception 'hunter_event_conflict';end if;
  return jsonb_build_object('ok',true,'duplicate',true);
 end if;
 if r.archived or r.contact_permission='denied' or r.status in ('handed_off','discarded') then raise exception 'hunter_signal_blocked';end if;
 insert into public.atr_hunter_events(tenant_id,prospect_id,event_type,external_event_id) values(tid,p_id,'Sinal recebido da automação',p_event_id)
 on conflict(external_event_id) do nothing returning id into eid;
 if eid is null then raise exception 'hunter_event_conflict';end if;
 r:=public.atr_hunter_update(r.created_by,p_id,jsonb_build_object('qualification',p_changes->'qualification'));
 if r.status='qualified' then
  handoff:=public.atr_hunter_promote(r.created_by,p_id);
  return jsonb_build_object('ok',true,'status','handed_off','handoff',handoff);
 end if;
 return jsonb_build_object('ok',true,'status',r.status);
end $$;
revoke all on function public.atr_hunter_apply_signal(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.atr_hunter_apply_signal(uuid,text,jsonb) to service_role;
