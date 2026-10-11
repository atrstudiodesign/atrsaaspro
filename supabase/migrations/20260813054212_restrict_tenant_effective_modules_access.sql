create or replace function public.tenant_effective_modules(target_tenant uuid)
returns text[]
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  result text[];
begin
  if not public.user_can_access_tenant(target_tenant) then
    return '{}'::text[];
  end if;

  with tenant_cfg as (
    select t.niche_code, coalesce(t.settings,'{}'::jsonb) as settings,
           coalesce((t.settings->>'subscription_required')::boolean,false) as subscription_required
    from public.tenants t where t.id=target_tenant
  ), niche_cfg as (
    select coalesce(n.enabled_modules,'{}'::text[]) as allowed
    from tenant_cfg t left join public.niches n on n.code=t.niche_code
  ), requested as (
    select case
      when jsonb_typeof(t.settings->'enabled_modules')='array'
        then coalesce(array(select jsonb_array_elements_text(t.settings->'enabled_modules')),'{}'::text[])
      else null::text[]
    end as modules,
    t.subscription_required
    from tenant_cfg t
  ), configured as (
    select case when r.modules is null then n.allowed
      else array(select m from unnest(r.modules) m where m=any(n.allowed)) end as modules,
      r.subscription_required
    from niche_cfg n cross join requested r
  ), plan_cfg as (
    select s.status, coalesce(p.features,'{}'::jsonb) as features
    from public.subscriptions s
    left join public.subscription_plans p on p.id=s.plan_id
    where s.tenant_id=target_tenant
    limit 1
  )
  select case
    when not c.subscription_required then c.modules
    when coalesce((select status from plan_cfg),'') <> 'active' then '{}'::text[]
    when coalesce(((select features from plan_cfg)->>'all_modules')::boolean,false) then c.modules
    else array(
      select m from unnest(c.modules) m
      where case m
        when 'crm' then coalesce(((select features from plan_cfg)->>'crm')::boolean,false)
        when 'projetos' then coalesce(((select features from plan_cfg)->>'projects')::boolean,false)
        when 'tarefas' then coalesce(((select features from plan_cfg)->>'projects')::boolean,false)
        when 'financeiro' then coalesce(((select features from plan_cfg)->>'finance')::boolean,false)
        when 'atendimento' then coalesce(((select features from plan_cfg)->>'support')::boolean,false)
        when 'estoque' then coalesce(((select features from plan_cfg)->>'inventory')::boolean,false)
        when 'compras' then coalesce(((select features from plan_cfg)->>'inventory')::boolean,false)
        when 'whatsapp' then coalesce(((select features from plan_cfg)->>'whatsapp')::boolean,false)
        when 'automacao' then coalesce(((select features from plan_cfg)->>'automation')::boolean,false)
        when 'locacao' then false
        else false
      end
    )
  end into result
  from configured c;

  return coalesce(result,'{}'::text[]);
end;
$function$;

revoke all on function public.tenant_effective_modules(uuid) from anon;
grant execute on function public.tenant_effective_modules(uuid) to authenticated;
