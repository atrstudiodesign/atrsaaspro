-- Jobs/Projetos -> Entregas | ATR Studio: nichos marketing e agencias.
create unique index if not exists tasks_auto_job_delivery_unique
  on public.tasks (tenant_id, project_id)
  where (niche_data ->> 'atr_auto_job_delivery') = 'true' and project_id is not null;

create or replace function public.sync_agency_job_to_delivery()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_niche text; v_status text;
begin
  select niche_code into v_niche from public.tenants where id = new.tenant_id;
  if v_niche not in ('marketing','agencias') then return new; end if;
  v_status := case new.status when 'concluido' then 'done' when 'vistoria' then 'review'
                               when 'execucao' then 'doing' else 'todo' end;
  update public.tasks t
    set title=new.name, due_date=new.end_date, start_date=new.start_date,
        status=case when old.status is distinct from new.status then v_status else t.status end
    where t.tenant_id=new.tenant_id and t.project_id=new.id
      and t.niche_data ->> 'atr_auto_job_delivery' = 'true';
  if found then return new; end if;
  if exists(select 1 from public.tasks t where t.tenant_id=new.tenant_id and t.project_id=new.id)
     then return new; end if;
  insert into public.tasks (tenant_id,project_id,title,status,priority,start_date,due_date,niche_data)
  values (new.tenant_id,new.id,new.name,v_status,'media',new.start_date,new.end_date,
          pg_catalog.jsonb_build_object('atr_auto_job_delivery',true))
  on conflict (tenant_id,project_id)
    where (niche_data ->> 'atr_auto_job_delivery') = 'true' and project_id is not null
    do nothing;
  return new;
end;
$$;
revoke all on function public.sync_agency_job_to_delivery() from public, anon, authenticated;
drop trigger if exists trg_sync_agency_job_delivery on public.projects;
create trigger trg_sync_agency_job_delivery
after insert or update of name,status,start_date,end_date on public.projects
for each row execute function public.sync_agency_job_to_delivery();

-- Idempotent backfill: only jobs without any linked task.
insert into public.tasks (tenant_id,project_id,title,status,priority,start_date,due_date,niche_data)
select p.tenant_id,p.id,p.name,
  case p.status when 'concluido' then 'done' when 'vistoria' then 'review'
                when 'execucao' then 'doing' else 'todo' end,
  'media',p.start_date,p.end_date,pg_catalog.jsonb_build_object('atr_auto_job_delivery',true)
from public.projects p join public.tenants ten on ten.id=p.tenant_id
where ten.niche_code in ('marketing','agencias')
  and not exists(select 1 from public.tasks t where t.tenant_id=p.tenant_id and t.project_id=p.id)
on conflict (tenant_id,project_id)
 where (niche_data ->> 'atr_auto_job_delivery') = 'true' and project_id is not null
 do nothing;
