-- Limited demo, deployed database definitions.

CREATE OR REPLACE FUNCTION public.tenant_demo_active(target_tenant uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(
    select 1 from public.tenants t
    where t.id=target_tenant and t.status='trial'
      and coalesce((t.settings->>'subscription_required')::boolean,false)
      and t.created_at > now() - interval '7 days'
      and not exists (
        select 1 from public.subscriptions s
        where s.tenant_id=t.id and s.status='active'
      )
  );
$function$
;

CREATE OR REPLACE FUNCTION public.tenant_effective_modules(target_tenant uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare result text[];
begin
 if not public.user_can_access_tenant(target_tenant) then return '{}'::text[]; end if;
 with tenant_cfg as (
  select t.niche_code,coalesce(t.settings,'{}'::jsonb) settings,
   coalesce((t.settings->>'subscription_required')::boolean,false) subscription_required
  from public.tenants t where t.id=target_tenant
 ), niche_cfg as (
  select coalesce(n.enabled_modules,'{}'::text[]) allowed
  from tenant_cfg t left join public.niches n on n.code=t.niche_code
 ), requested as (
  select case when jsonb_typeof(t.settings->'enabled_modules')='array'
   then coalesce(array(select jsonb_array_elements_text(t.settings->'enabled_modules')),'{}'::text[])
   else null::text[] end modules,t.subscription_required from tenant_cfg t
 ), configured as (
  select case when r.modules is null then n.allowed
    else array(select m from unnest(r.modules) m where m=any(n.allowed)) end modules,
   r.subscription_required from niche_cfg n cross join requested r
 ), plan_cfg as (
  select s.status,coalesce(p.features,'{}'::jsonb) features from public.subscriptions s
  left join public.subscription_plans p on p.id=s.plan_id where s.tenant_id=target_tenant limit 1
 )
 select case
  when not c.subscription_required then c.modules
  when coalesce((select status from plan_cfg),'')='active' then
   case when coalesce(((select features from plan_cfg)->>'all_modules')::boolean,false) then c.modules
   else array(select m from unnest(c.modules) m where case m
     when 'crm' then coalesce(((select features from plan_cfg)->>'crm')::boolean,false)
     when 'projetos' then coalesce(((select features from plan_cfg)->>'projects')::boolean,false)
     when 'tarefas' then coalesce(((select features from plan_cfg)->>'projects')::boolean,false)
     when 'financeiro' then coalesce(((select features from plan_cfg)->>'finance')::boolean,false)
     when 'atendimento' then coalesce(((select features from plan_cfg)->>'support')::boolean,false)
     when 'estoque' then coalesce(((select features from plan_cfg)->>'inventory')::boolean,false)
     when 'compras' then coalesce(((select features from plan_cfg)->>'inventory')::boolean,false)
     when 'whatsapp' then coalesce(((select features from plan_cfg)->>'whatsapp')::boolean,false)
     when 'automacao' then coalesce(((select features from plan_cfg)->>'automation')::boolean,false)
     else false end)
   end
  when public.tenant_demo_active(target_tenant) then
   array(select m from unnest(c.modules) m where m=any(array['crm','projetos','tarefas']))
  else '{}'::text[] end into result from configured c;
 return coalesce(result,'{}'::text[]);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_subscription_user_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare allowed_users integer;current_users integer;
begin
 if new.is_active is distinct from true or new.role='client' then return new; end if;
 if tg_op='UPDATE' and old.tenant_id=new.tenant_id and old.is_active=true and old.role<>'client' then return new; end if;
 perform 1 from public.tenants where id=new.tenant_id for update;
 select (p.limits->>'users')::integer into allowed_users
 from public.subscriptions s join public.subscription_plans p on p.id=s.plan_id
 where s.tenant_id=new.tenant_id and s.status='active' limit 1;
 if allowed_users is null and public.tenant_demo_active(new.tenant_id) then allowed_users:=1; end if;
 if allowed_users is null or allowed_users<=0 then return new; end if;
 select count(*) into current_users from public.tenant_memberships m
 where m.tenant_id=new.tenant_id and m.is_active=true and m.role<>'client';
 if current_users>=allowed_users then
  raise exception 'Limite do plano atingido: máximo de % usuários ativos.',allowed_users using errcode='check_violation';
 end if;
 return new;
end;$function$
;

DROP TRIGGER IF EXISTS enforce_subscription_user_limit_trigger ON public.tenant_memberships;

CREATE TRIGGER enforce_subscription_user_limit_trigger BEFORE INSERT OR UPDATE OF is_active, role, tenant_id ON public.tenant_memberships FOR EACH ROW EXECUTE FUNCTION enforce_subscription_user_limit();

REVOKE ALL ON FUNCTION public.tenant_demo_active(uuid) FROM public,anon;

GRANT EXECUTE ON FUNCTION public.tenant_demo_active(uuid) TO authenticated,service_role;

REVOKE ALL ON FUNCTION public.tenant_effective_modules(uuid) FROM anon;

GRANT EXECUTE ON FUNCTION public.tenant_effective_modules(uuid) TO authenticated,service_role;