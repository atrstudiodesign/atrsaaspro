alter table public.atr_hunter_prospects
  add column if not exists latitude numeric(9,6),
  add column if not exists longitude numeric(9,6);

do $$ begin
  if not exists (select 1 from pg_constraint where conname='atr_hunter_prospects_latitude_check') then
    alter table public.atr_hunter_prospects add constraint atr_hunter_prospects_latitude_check check (latitude is null or latitude between -90 and 90);
  end if;
  if not exists (select 1 from pg_constraint where conname='atr_hunter_prospects_longitude_check') then
    alter table public.atr_hunter_prospects add constraint atr_hunter_prospects_longitude_check check (longitude is null or longitude between -180 and 180);
  end if;
end $$;

create index if not exists atr_hunter_prospects_geo
  on public.atr_hunter_prospects(tenant_id, latitude, longitude)
  where latitude is not null and longitude is not null;

create or replace function public.atr_hunter_import(p_actor uuid,p_rows jsonb) returns setof public.atr_hunter_prospects language plpgsql security invoker set search_path='' as $$
declare tid uuid; item jsonb; r public.atr_hunter_prospects; codes text[]; lat numeric; lng numeric;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>20 then raise exception 'hunter_invalid_rows'; end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  select array_agg(value) into codes from jsonb_array_elements_text(item->'product_codes');
  lat:=case when item ? 'latitude' and nullif(item->>'latitude','') is not null then (item->>'latitude')::numeric else null end;
  lng:=case when item ? 'longitude' and nullif(item->>'longitude','') is not null then (item->>'longitude')::numeric else null end;
  if (lat is not null and (lat < -90 or lat > 90)) or (lng is not null and (lng < -180 or lng > 180)) or ((lat is null) <> (lng is null)) then
    raise exception 'hunter_invalid_geo';
  end if;
  insert into public.atr_hunter_prospects(tenant_id,created_by,dedupe_key,name,city,address,phone,email,tax_id,website,website_status,niche,product_codes,provider,source_url,source_id,checked_at,latitude,longitude)
  values(tid,p_actor,item->>'dedupe_key',item->>'name',coalesce(item->>'city',''),coalesce(item->>'address',''),coalesce(item->>'phone',''),coalesce(item->>'email',''),coalesce(item->>'tax_id',''),coalesce(item->>'website',''),item->>'website_status',item->>'niche',codes,item->>'provider',item->>'source_url',coalesce(item->>'source_id',''),(item->>'checked_at')::timestamptz,lat,lng)
  on conflict(tenant_id,dedupe_key) do update set
    product_codes=array(select distinct unnest(public.atr_hunter_prospects.product_codes||excluded.product_codes)),
    latitude=coalesce(public.atr_hunter_prospects.latitude,excluded.latitude),
    longitude=coalesce(public.atr_hunter_prospects.longitude,excluded.longitude),
    updated_at=now()
  returning * into r;
  insert into public.atr_hunter_events(tenant_id,prospect_id,actor_id,event_type,details)
  values(tid,r.id,p_actor,'Empresa localizada / vinculada ao produto',jsonb_build_object('provider',item->>'provider','product_codes',item->'product_codes','geo_available',r.latitude is not null and r.longitude is not null));
  return next r;
 end loop;
end $$;

revoke all on function public.atr_hunter_import(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.atr_hunter_import(uuid,jsonb) to service_role;


create or replace function public.atr_hunter_save_connections(p_actor uuid,p_config jsonb,p_secrets jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare tid uuid; refs jsonb; k text; v text; ref text;
begin
 tid:=public.atr_hunter_assert_actor(p_actor);
 if coalesce(p_config->>'search_provider','') not in ('places','gateway','tavily','custom') or coalesce(p_config->>'model','') !~ '^(gemini-[a-zA-Z0-9._-]+|[a-zA-Z0-9-]+/[a-zA-Z0-9._-]+)$' then raise exception 'hunter_invalid_config';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('atr_hunter_connections'));
 select secret_refs into refs from public.platform_integrations where provider='lead_hunter';refs:=coalesce(refs,'{}');
 for k,v in select key,value from jsonb_each_text(coalesce(p_secrets,'{}')) loop
  if k not in ('gemini_api_key','google_places_api_key','gateway_api_key','tavily_api_key','resend_api_key') or length(v)<12 or length(v)>8192 then raise exception 'hunter_invalid_secret';end if;
  ref:='atr_hunter_'||tid::text||'_'||k;
  perform public.store_integration_secret(ref,v);refs:=refs||jsonb_build_object(k,ref);
 end loop;
 insert into public.platform_integrations(provider,status,config,secret_refs) values(
   'lead_hunter','configured',
   jsonb_build_object(
     'search_provider',p_config->>'search_provider','ai_provider',p_config->>'ai_provider','model',p_config->>'model',
     'auto_validate',p_config->'auto_validate','auto_ai',p_config->'auto_ai',
     'resend_from_email',left(coalesce(p_config->>'resend_from_email',''),254),
     'resend_from_name',left(coalesce(p_config->>'resend_from_name','ATR Studio'),120)
   ),refs)
 on conflict(provider) do update set config=excluded.config,secret_refs=excluded.secret_refs,status='configured',updated_at=now();
 insert into public.atr_hunter_events(tenant_id,actor_id,event_type,details)
 values(tid,p_actor,'Conexões de busca, IA e contato atualizadas',jsonb_build_object('search_provider',p_config->>'search_provider','ai_provider',p_config->>'ai_provider','model',p_config->>'model','email_configured',coalesce(p_config->>'resend_from_email','')<>''));
end $$;

revoke all on function public.atr_hunter_save_connections(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.atr_hunter_save_connections(uuid,jsonb,jsonb) to service_role;
