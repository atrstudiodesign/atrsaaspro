create or replace function public.atr_hunter_save_connections(p_actor uuid,p_config jsonb,p_secrets jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare tid uuid; refs jsonb; k text; v text; ref text;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);
 if coalesce(p_config->>'search_provider','') not in ('places','gateway','tavily','custom')
    or coalesce(p_config->>'model','') !~ '^(gemini-[a-zA-Z0-9._-]+|[a-zA-Z0-9-]+/[a-zA-Z0-9._-]+)$'
 then raise exception 'hunter_invalid_config'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('atr_hunter_connections'));
 select secret_refs into refs from public.platform_integrations where provider='lead_hunter';
 refs:=coalesce(refs,'{}');
 for k,v in select key,value from jsonb_each_text(coalesce(p_secrets,'{}')) loop
  if k not in ('gemini_api_key','google_places_api_key','gateway_api_key','tavily_api_key','resend_api_key','resend_webhook_secret','hunter_webhook_secret')
     or length(v)<12 or length(v)>8192 then raise exception 'hunter_invalid_secret'; end if;
  ref:='atr_hunter_'||tid::text||'_'||k;
  perform public.store_integration_secret(ref,v);
  refs:=refs||jsonb_build_object(k,ref);
 end loop;
 insert into public.platform_integrations(provider,status,config,secret_refs)
 values('lead_hunter','configured',jsonb_build_object(
   'search_provider',p_config->>'search_provider','ai_provider',p_config->>'ai_provider','model',p_config->>'model',
   'auto_validate',p_config->'auto_validate','auto_ai',p_config->'auto_ai',
   'resend_from_email',left(coalesce(p_config->>'resend_from_email',''),254),
   'resend_from_name',left(coalesce(p_config->>'resend_from_name','ATR Studio'),120),
   'resend_webhook_id',left(coalesce(p_config->>'resend_webhook_id',''),160)
 ),refs)
 on conflict(provider) do update set config=excluded.config,secret_refs=excluded.secret_refs,status='configured',updated_at=now();
 insert into public.atr_hunter_events(tenant_id,actor_id,event_type,details)
 values(tid,p_actor,'Conexões de busca, IA e contato atualizadas',jsonb_build_object(
   'search_provider',p_config->>'search_provider',
   'ai_provider',p_config->>'ai_provider',
   'model',p_config->>'model',
   'email_configured',coalesce(p_config->>'resend_from_email','')<>'',
   'resend_webhook_configured',coalesce(p_config->>'resend_webhook_id','')<>'',
   'hunter_webhook_configured',refs ? 'hunter_webhook_secret'
 ));
end $;
revoke all on function public.atr_hunter_save_connections(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.atr_hunter_save_connections(uuid,jsonb,jsonb) to service_role;