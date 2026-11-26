create or replace function public.atr_hunter_save_connections(p_actor uuid,p_config jsonb,p_secrets jsonb)
returns void
language plpgsql
security invoker
set search_path=''
as $$
declare
  tid uuid; refs jsonb; k text; v text; ref text;
  sp text; ap text; mdl text; free_mode boolean;
begin
  tid:=public.atr_hunter_assert_actor(p_actor);
  sp:=coalesce(p_config->>'search_provider','');
  ap:=coalesce(p_config->>'ai_provider','');
  mdl:=coalesce(p_config->>'model','');
  free_mode:=coalesce((p_config->>'free_mode')::boolean,false);

  if sp not in ('osm','places','gateway','tavily','custom') then
    raise exception 'hunter_invalid_config';
  end if;
  if ap not in ('none','gemini','gateway') then
    raise exception 'hunter_invalid_config';
  end if;
  if ap='none' then
    if mdl<>'none' then raise exception 'hunter_invalid_config'; end if;
  elsif ap='gemini' then
    if mdl !~ '^gemini-[a-zA-Z0-9._-]+$' then raise exception 'hunter_invalid_config'; end if;
  elsif ap='gateway' then
    if mdl !~ '^[a-zA-Z0-9-]+/[a-zA-Z0-9._-]+$' then raise exception 'hunter_invalid_config'; end if;
  end if;
  if free_mode and (sp<>'osm' or ap<>'none' or mdl<>'none' or coalesce((p_config->>'auto_ai')::boolean,false)) then
    raise exception 'hunter_invalid_config';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('atr_hunter_connections'));
  select secret_refs into refs from public.platform_integrations where provider='lead_hunter';
  refs:=coalesce(refs,'{}'::jsonb);

  for k,v in select key,value from jsonb_each_text(coalesce(p_secrets,'{}'::jsonb)) loop
    if k not in ('gemini_api_key','google_places_api_key','gateway_api_key','tavily_api_key','resend_api_key','resend_webhook_secret','hunter_webhook_secret')
       or length(v)<12 or length(v)>8192 then
      raise exception 'hunter_invalid_secret';
    end if;
    ref:='atr_hunter_'||tid::text||'_'||k;
    perform public.store_integration_secret(ref,v);
    refs:=refs||jsonb_build_object(k,ref);
  end loop;

  insert into public.platform_integrations(provider,status,config,secret_refs)
  values(
    'lead_hunter','configured',
    jsonb_build_object(
      'free_mode',free_mode,
      'search_provider',sp,
      'ai_provider',ap,
      'model',mdl,
      'auto_validate',coalesce(p_config->'auto_validate','true'::jsonb),
      'auto_ai',coalesce(p_config->'auto_ai','false'::jsonb),
      'resend_from_email',left(coalesce(p_config->>'resend_from_email',''),254),
      'resend_from_name',left(coalesce(p_config->>'resend_from_name','ATR Studio'),120),
      'resend_webhook_id',left(coalesce(p_config->>'resend_webhook_id',''),160)
    ),
    refs
  )
  on conflict(provider) do update
  set config=excluded.config,secret_refs=excluded.secret_refs,status='configured',updated_at=now();

  insert into public.atr_hunter_events(tenant_id,actor_id,event_type,details)
  values(
    tid,p_actor,'Conexões de busca, IA e contato atualizadas',
    jsonb_build_object(
      'free_mode',free_mode,
      'search_provider',sp,
      'ai_provider',ap,
      'model',mdl,
      'email_configured',coalesce(p_config->>'resend_from_email','')<>'',
      'resend_webhook_configured',coalesce(p_config->>'resend_webhook_id','')<>'',
      'hunter_webhook_configured',refs ? 'hunter_webhook_secret'
    )
  );
end
$$;

revoke all on function public.atr_hunter_save_connections(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.atr_hunter_save_connections(uuid,jsonb,jsonb) to service_role;
