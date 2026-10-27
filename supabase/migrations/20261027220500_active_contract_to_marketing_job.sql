-- Automatically create a marketing job only after an explicit contract activation.
-- No billing, payment, site suspension or customer-facing action is triggered here.
create unique index if not exists projects_contract_origin_unique
on public.projects (tenant_id, ((niche_data ->> 'commercial_contract_id')))
where niche_data ? 'commercial_contract_id';

create or replace function public.sync_active_commercial_contract_job()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_niche text;
begin
 if new.status <> 'active' then return new; end if;
 select niche_code into v_niche from public.tenants where id=new.tenant_id;
 if v_niche not in ('marketing','agencias') then return new; end if;
 if not exists(select 1 from public.proposals p where p.id=new.proposal_id and p.tenant_id=new.tenant_id
   and (p.status in ('approved','signed') or p.signed_at is not null)) then return new; end if;
 insert into public.projects (tenant_id,name,client,client_id,status,budget,start_date,end_date,niche_data)
 values (new.tenant_id,coalesce(nullif(new.title,''),'Contrato aprovado'),coalesce(nullif(new.client_name,''),'Cliente'),
         new.client_id,'planejamento',coalesce(new.total,0),new.effective_start,new.effective_end,
         pg_catalog.jsonb_build_object('commercial_contract_id',new.id::text,'source','commercial_contract'))
 on conflict (tenant_id, ((niche_data ->> 'commercial_contract_id')))
   where niche_data ? 'commercial_contract_id' do nothing;
 return new;
end;
$$;
revoke all on function public.sync_active_commercial_contract_job() from public,anon,authenticated;
drop trigger if exists trg_sync_active_commercial_contract_job on public.commercial_contracts;
create trigger trg_sync_active_commercial_contract_job
after insert or update of status on public.commercial_contracts
for each row execute function public.sync_active_commercial_contract_job();
