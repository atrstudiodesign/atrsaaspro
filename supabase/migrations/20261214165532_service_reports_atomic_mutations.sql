-- Single transaction per write; only the authenticated Edge service may call this RPC.
create or replace function public.write_service_report_v1(
  p_operation text, p_tenant uuid, p_actor uuid, p_report uuid, p_payload jsonb
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  r public.service_reports%rowtype;
  n integer;
  next_order integer;
  action_name text;
  details jsonb := '{}'::jsonb;
  stamp timestamptz := statement_timestamp();
begin
  if p_tenant is null or p_actor is null then
    raise exception using errcode = '22023', message = 'Contexto obrigatório.';
  end if;

  if p_operation = 'generate' then
    if not exists (select 1 from public.clients c
                   where c.id = (p_payload->>'client_id')::uuid and c.tenant_id = p_tenant) then
      raise exception using errcode = 'PT404', message = 'Cliente não pertence à empresa ativa.';
    end if;
    if jsonb_typeof(p_payload->'entries') is distinct from 'array' then
      raise exception using errcode = '22023', message = 'Itens inválidos.';
    end if;
    n := jsonb_array_length(p_payload->'entries');
    insert into public.service_reports
      (tenant_id,client_id,title,period_start,period_end,status,summary,total_items,snapshot,created_by)
    values
      (p_tenant,(p_payload->>'client_id')::uuid,p_payload->>'title',
       (p_payload->>'period_start')::date,(p_payload->>'period_end')::date,
       'draft',p_payload->>'summary',n,coalesce(p_payload->'snapshot','{}'::jsonb),p_actor)
    returning * into r;
    insert into public.service_report_items
      (tenant_id,client_id,report_id,source_type,source_id,title,description,status,performed_at,quantity,unit,public_notes,sort_order)
    select r.tenant_id,r.client_id,r.id,e.value->>'source_type',(e.value->>'source_id')::uuid,
           e.value->>'title',coalesce(e.value->>'description',''),e.value->>'status',
           (e.value->>'performed_at')::timestamptz,(e.value->>'quantity')::numeric,
           e.value->>'unit','',(e.ordinality-1)::integer
    from jsonb_array_elements(p_payload->'entries') with ordinality e(value, ordinality);
    action_name := 'generate';
    details := jsonb_build_object('client_id',r.client_id,'total_items',n,'sources',r.snapshot->'sources');
  else
    select * into r from public.service_reports
      where id = p_report and tenant_id = p_tenant for update;
    if not found then
      raise exception using errcode = 'PT404', message = 'Relatório não encontrado.';
    end if;
    if not ((r.status = 'draft' and p_operation in ('item.create','delete','issue','deliver'))
         or (r.status = 'issued' and p_operation = 'deliver')) then
      raise exception using errcode = 'PT409', message = 'Ação indisponível para o estado do relatório.';
    end if;
    action_name := p_operation;
    case p_operation
      when 'item.create' then
        select count(*)::integer, coalesce(max(sort_order),-1)+1 into n,next_order
          from public.service_report_items where report_id=r.id and tenant_id=r.tenant_id and client_id=r.client_id;
        insert into public.service_report_items
          (tenant_id,client_id,report_id,source_type,title,description,status,performed_at,quantity,unit,public_notes,sort_order)
        values (r.tenant_id,r.client_id,r.id,'manual',p_payload->>'title',left(coalesce(p_payload->>'description',''),3000),
          'Concluído',coalesce((p_payload->>'performed_at')::timestamptz,stamp),1,'serviço',
          left(coalesce(p_payload->>'public_notes',''),3000),next_order);
        update public.service_reports set total_items=n+1, summary=(n+1)||' entrega(s) registrada(s) no relatório.'
          where id=r.id;
        details := jsonb_build_object('client_id',r.client_id,'source_type','manual');
      when 'delete' then
        delete from public.service_reports where id=r.id;
      when 'issue' then
        update public.service_reports set status='issued',issued_at=stamp where id=r.id;
      when 'deliver' then
        update public.service_reports set status='delivered',delivered_at=stamp,
          issued_at=case when r.status='draft' then stamp else r.issued_at end where id=r.id;
    end case;
  end if;
  insert into public.audit_logs (tenant_id,actor_id,action,entity_type,entity_id,metadata)
    values (p_tenant,p_actor,'service_report.'||action_name,'service_report',r.id::text,details);
  return r.id;
end;
$$;
revoke all on function public.write_service_report_v1(text, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.write_service_report_v1(text, uuid, uuid, uuid, jsonb) to service_role;

-- Freeze issued content, while allowing the existing approved delivery transition.
create or replace function public.guard_issued_service_report() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception using errcode='PT409', message='Relatório emitido não pode ser excluído.';
    end if;
    return old;
  end if;
  if new.id is distinct from old.id or new.tenant_id is distinct from old.tenant_id or new.client_id is distinct from old.client_id then
    raise exception using errcode='PT409', message='O vínculo do relatório não pode ser alterado.';
  end if;
  if old.status = 'draft' then return new; end if;
  -- Preserve auth.users ON DELETE SET NULL without allowing direct content edits.
  if pg_trigger_depth() > 1 and old.created_by is not null and new.created_by is null
    and (to_jsonb(new)-'created_by'-'updated_at') = (to_jsonb(old)-'created_by'-'updated_at') then
    return new;
  end if;
  if old.status = 'issued' and new.status = 'delivered' and new.delivered_at is not null
    and (to_jsonb(new)-'status'-'delivered_at'-'updated_at') = (to_jsonb(old)-'status'-'delivered_at'-'updated_at') then
    return new;
  end if;
  raise exception using errcode='PT409', message='Relatório emitido não pode ser alterado.';
end;
$$;
revoke all on function public.guard_issued_service_report() from public, anon, authenticated;
drop trigger if exists guard_issued_service_report on public.service_reports;
create trigger guard_issued_service_report before update or delete on public.service_reports
for each row execute function public.guard_issued_service_report();

create or replace function public.guard_service_report_item() returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
  parent_status text;
begin
  if tg_op = 'DELETE' then
    select r.status into parent_status from public.service_reports r
      where r.id=old.report_id and r.tenant_id=old.tenant_id and r.client_id=old.client_id for update;
    -- The parent is already gone during ON DELETE CASCADE; its own trigger guards deletion.
    if not found or parent_status = 'draft' then return old; end if;
  else
    if tg_op = 'UPDATE' then
      if new.report_id is distinct from old.report_id or new.tenant_id is distinct from old.tenant_id or new.client_id is distinct from old.client_id then
        raise exception using errcode='PT409', message='O vínculo do item não pode ser alterado.';
      end if;
    end if;
    select r.status into parent_status from public.service_reports r
      where r.id=new.report_id and r.tenant_id=new.tenant_id and r.client_id=new.client_id for update;
    if parent_status = 'draft' then return new; end if;
  end if;
  raise exception using errcode='PT409', message='Itens exigem um relatório correspondente em rascunho.';
end;
$$;
revoke all on function public.guard_service_report_item() from public, anon, authenticated;
drop trigger if exists guard_service_report_item on public.service_report_items;
create trigger guard_service_report_item before insert or update or delete on public.service_report_items
for each row execute function public.guard_service_report_item();

-- Application writes already go through service-reports-api; keep existing read policies.
revoke insert, update, delete on public.service_reports, public.service_report_items from public, anon, authenticated;
