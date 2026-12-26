-- Private ATR Studio daily Google executor. Existing queue/history schema is reused.
-- No secret in migration; enable cron only after deployment and validation.
create or replace function public.atr_google_worker_claim()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  r public.google_sync_runs%rowtype;
  t public.google_sync_targets%rowtype;
  i public.tenant_integrations%rowtype;
  p public.platform_integrations%rowtype;
  d date := (now() at time zone 'UTC')::date;
  stamp timestamptz;
begin
  if not exists(select 1 from public.tenants where id='d400a7f3-caa7-49f8-821d-0ead9302612b' and status='active')
    or not exists(select 1 from public.profiles where id='3137dca3-ea84-4ef8-a78e-f8390800a843' and email='tramposshop@gmail.com' and is_super_admin and active_tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b') then return null; end if;
  select * into t from public.google_sync_targets where tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b' and enabled and gsc_property='sc-domain:atrstudio.com.br' and ga4_property='516065546' and ads_customer_id='8753812413' for share;
  if not found then return null; end if;
  select * into i from public.tenant_integrations where tenant_id=t.tenant_id and provider='google' and status='connected' and nullif(secret_refs->>'refresh_token','') is not null for share;
  if not found then return null; end if;
  select * into p from public.platform_integrations where provider='google_oauth' and nullif(config->>'client_id','') is not null and nullif(secret_refs->>'client_secret','') is not null for share;
  if not found then return null; end if;
  -- Only the two latest daily rows; never silently run the historic queue backlog.
  update public.google_sync_runs set status='failed',message='Executor diário: execução interrompida; consulte a integração.',completed_at=clock_timestamp()
    where tenant_id=t.tenant_id and run_date between d-1 and d and status='running'
      and message='Executor diário ATR Studio' and created_at<now()-interval '15 minutes';
  select * into r from public.google_sync_runs where tenant_id=t.tenant_id and run_date between d-1 and d and status='pending'
    order by run_date for update skip locked limit 1;
  if not found then return null; end if;
  stamp:=clock_timestamp();
  update public.google_sync_runs set status='running', message='Executor diário ATR Studio',created_at=stamp,completed_at=null where id=r.id and status='pending';
  return jsonb_build_object('id',r.id,'tenant_id',t.tenant_id,'run_date',r.run_date,'claimed_at',stamp,
    'analytics',t.ga4_property,'search_console',t.gsc_property,'ads',t.ads_customer_id,
    'revision',md5(jsonb_build_array(t.id,t.updated_at,t.gsc_property,t.ga4_property,t.ads_customer_id,t.enabled,i.id,i.updated_at,i.status,i.config,i.secret_refs,p.id,p.updated_at,p.status,p.config,p.secret_refs)::text),
    'refresh_ref',i.secret_refs->>'refresh_token','client_id',p.config->>'client_id','client_secret_ref',p.secret_refs->>'client_secret');
end $$;
revoke all on function public.atr_google_worker_claim() from public,anon,authenticated;
grant execute on function public.atr_google_worker_claim() to service_role;

create or replace function public.atr_google_worker_finalize(p_claim jsonb,p_results jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.google_sync_runs%rowtype;
  t public.google_sync_targets%rowtype; i public.tenant_integrations%rowtype; p public.platform_integrations%rowtype;
  valid_config boolean:=false; stamp timestamptz:=clock_timestamp(); source_name text; property text; metric jsonb;
  failures text[]:=array[]::text[]; summary text[]:=array[]::text[]; result_ok boolean;
begin
  if p_claim->>'tenant_id'<>'d400a7f3-caa7-49f8-821d-0ead9302612b' or jsonb_typeof(p_results) is distinct from 'object' then return false; end if;
  select * into r from public.google_sync_runs where id=(p_claim->>'id')::uuid and tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'
    and status='running' and message='Executor diário ATR Studio' and created_at=(p_claim->>'claimed_at')::timestamptz and run_date=(p_claim->>'run_date')::date for update;
  if not found or stamp-r.created_at>interval '2 minutes' then return false; end if;
  select * into t from public.google_sync_targets where tenant_id=r.tenant_id and enabled and gsc_property='sc-domain:atrstudio.com.br' and ga4_property='516065546' and ads_customer_id='8753812413' for update;
  if found then
    select * into i from public.tenant_integrations where tenant_id=t.tenant_id and provider='google' and status='connected' for share;
    if found then
      select * into p from public.platform_integrations where provider='google_oauth' for share;
      if found then valid_config:=md5(jsonb_build_array(t.id,t.updated_at,t.gsc_property,t.ga4_property,t.ads_customer_id,t.enabled,i.id,i.updated_at,i.status,i.config,i.secret_refs,p.id,p.updated_at,p.status,p.config,p.secret_refs)::text)=p_claim->>'revision'; end if;
    end if;
  end if;
  if not coalesce(valid_config,false) or not exists(select 1 from public.tenants where id=r.tenant_id and status='active')
    or not exists(select 1 from public.profiles where id='3137dca3-ea84-4ef8-a78e-f8390800a843' and email='tramposshop@gmail.com' and is_super_admin and active_tenant_id=r.tenant_id) then
    update public.google_sync_runs set status='failed',message='Executor diário: vínculo ou configuração mudou; não houve gravação.',completed_at=stamp where id=r.id;
    return false;
  end if;
  foreach source_name in array array['analytics','search_console','ads'] loop
    property:=case source_name when 'analytics' then t.ga4_property when 'search_console' then t.gsc_property else t.ads_customer_id end;
    metric:=p_results->source_name;
    result_ok:=coalesce(metric->>'status'='ok' and
      metric->>(case when source_name='ads' then 'customer_id' else 'property' end)=property and jsonb_typeof(metric->'daily')='array',false);
    if result_ok then
      insert into public.google_insight_snapshots(tenant_id,source,property_id,period_start,period_end,metrics,synced_at)
      values(r.tenant_id,source_name,property,r.run_date-30,r.run_date-1,metric,stamp)
      on conflict(tenant_id,source,property_id,period_start,period_end) do update
        set metrics=excluded.metrics,synced_at=excluded.synced_at
        where public.google_insight_snapshots.synced_at<r.created_at;
      summary:=array_append(summary,source_name||': ok');
    else
      failures:=array_append(failures,source_name);
      summary:=array_append(summary,source_name||': '||case when metric->>'reason'='oauth_unavailable' then 'OAuth indisponível' else 'consulta não confirmada' end);
    end if;
  end loop;
  update public.google_sync_runs set status=case when cardinality(failures)=0 then 'success' else 'failed' end,
    message='Executor diário — '||array_to_string(summary,'; '),completed_at=stamp where id=r.id;
  update public.google_sync_targets set last_sync_at=case when cardinality(failures)=0 then greatest(last_sync_at,stamp) else last_sync_at end,
    last_error=case when cardinality(failures)=0 then null else 'Executor diário — '||array_to_string(summary,'; ') end where id=t.id;
  return true;
end $$;
revoke all on function public.atr_google_worker_finalize(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.atr_google_worker_finalize(jsonb,jsonb) to service_role;

-- Dashboard diagnostics: no secret/ref or cross-tenant data.
create or replace function public.atr_google_worker_active(p_tenant uuid)
returns boolean language sql stable security invoker set search_path='' as $$
select p_tenant='d400a7f3-caa7-49f8-821d-0ead9302612b' and exists(
 select 1 from public.google_sync_targets t join public.tenant_integrations i on i.tenant_id=t.tenant_id and i.provider='google' and i.status='connected'
 where t.tenant_id=p_tenant and t.enabled and t.gsc_property='sc-domain:atrstudio.com.br' and t.ga4_property='516065546' and t.ads_customer_id='8753812413'
) and exists(select 1 from cron.job where jobname='atr-google-sync-daily-worker' and active)
$$;
revoke all on function public.atr_google_worker_active(uuid) from public,anon,authenticated;
grant execute on function public.atr_google_worker_active(uuid) to service_role;
