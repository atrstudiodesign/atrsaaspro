-- Optional manual intake details; no billing or external form integration.
alter table public.shop_site_demands
  add column budget_minor bigint check (budget_minor between 0 and 99999999999),
  add column desired_deadline date check (desired_deadline between date '1900-01-01' and date '2199-12-31'),
  add column intake_origin text check (intake_origin in ('site','email','whatsapp','phone','other'));

create function shop_demand_private.shop_register_site_demand_details(p_id uuid,p_name text,p_email text,p_phone text,p_service text,p_description text,p_urgency text,p_budget bigint,p_deadline date,p_origin text)
returns uuid language plpgsql security definer set search_path='' as $$
declare tid uuid := public.current_tenant_id(); actor uuid := auth.uid(); inserted uuid;
begin
  if actor is null or tid is null or not coalesce(public.tenant_has_permission(tid,'services.read'),false)
    or not coalesce(public.tenant_has_permission(tid,'crm.read'),false) or not coalesce(public.tenant_has_permission(tid,'crm.write'),false) then
    raise exception 'Operação não permitida.' using errcode='42501';
  end if;
  insert into public.shop_site_demands(tenant_id,id,contact_name,contact_email,contact_phone,service_name,description,urgency,budget_minor,desired_deadline,intake_origin)
  values(tid,p_id,btrim(p_name),nullif(btrim(p_email),''),nullif(btrim(p_phone),''),btrim(p_service),coalesce(btrim(p_description),''),p_urgency,p_budget,p_deadline,p_origin)
  on conflict (tenant_id,id) do nothing returning id into inserted;
  if inserted is null then
    if not exists(select 1 from public.shop_site_demands where tenant_id=tid and id=p_id and contact_name=btrim(p_name)
      and contact_email is not distinct from nullif(btrim(p_email),'') and contact_phone is not distinct from nullif(btrim(p_phone),'')
      and service_name=btrim(p_service) and description=coalesce(btrim(p_description),'') and urgency=p_urgency and budget_minor is not distinct from p_budget
      and desired_deadline is not distinct from p_deadline and intake_origin is not distinct from p_origin) then
      raise exception 'Identificador em uso.' using errcode='23505';
    end if;
    return p_id;
  end if;
  insert into public.shop_site_demand_events(tenant_id,demand_id,revision,status,actor_id) values(tid,p_id,0,'new',actor);
  return p_id;
end;
$$;

create function public.shop_register_site_demand_details(p_id uuid,p_name text,p_email text,p_phone text,p_service text,p_description text,p_urgency text,p_budget bigint,p_deadline date,p_origin text)
returns uuid language sql security invoker set search_path='' as $$
  select shop_demand_private.shop_register_site_demand_details(p_id,p_name,p_email,p_phone,p_service,p_description,p_urgency,p_budget,p_deadline,p_origin);
$$;
revoke all on function public.shop_register_site_demand_details(uuid,text,text,text,text,text,text,bigint,date,text),
  shop_demand_private.shop_register_site_demand_details(uuid,text,text,text,text,text,text,bigint,date,text) from public,anon,authenticated;
grant execute on function public.shop_register_site_demand_details(uuid,text,text,text,text,text,text,bigint,date,text),
  shop_demand_private.shop_register_site_demand_details(uuid,text,text,text,text,text,text,bigint,date,text) to authenticated;
