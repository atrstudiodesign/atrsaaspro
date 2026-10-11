create or replace function public.assert_same_tenant_ref(ref_table regclass, ref_id uuid, expected_tenant uuid, ref_label text)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare actual_tenant uuid;
begin
  if ref_id is null then return; end if;
  execute format('select tenant_id from %s where id = $1', ref_table) into actual_tenant using ref_id;
  if actual_tenant is null then
    raise exception '% não encontrado', ref_label using errcode='23503';
  end if;
  if actual_tenant <> expected_tenant then
    raise exception '% pertence a outra empresa', ref_label using errcode='42501';
  end if;
end;
$$;
revoke execute on function public.assert_same_tenant_ref(regclass,uuid,uuid,text) from public, anon, authenticated;

create or replace function public.enforce_tenant_references()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  case tg_table_name
    when 'projects' then
      perform public.assert_same_tenant_ref('clients', new.client_id, new.tenant_id, 'Cliente');
      perform public.assert_same_tenant_ref('opportunities', new.opportunity_id, new.tenant_id, 'Oportunidade');
    when 'tasks' then
      perform public.assert_same_tenant_ref('projects', new.project_id, new.tenant_id, 'Projeto');
    when 'finance' then
      perform public.assert_same_tenant_ref('clients', new.client_id, new.tenant_id, 'Cliente');
      perform public.assert_same_tenant_ref('projects', new.project_id, new.tenant_id, 'Projeto');
    when 'purchases' then
      perform public.assert_same_tenant_ref('products', new.product_id, new.tenant_id, 'Produto');
      perform public.assert_same_tenant_ref('projects', new.project_id, new.tenant_id, 'Projeto');
    when 'stock_moves' then
      perform public.assert_same_tenant_ref('products', new.product_id, new.tenant_id, 'Produto');
      perform public.assert_same_tenant_ref('projects', new.project_id, new.tenant_id, 'Projeto');
    when 'rentals' then
      perform public.assert_same_tenant_ref('equipments', new.equipment_id, new.tenant_id, 'Equipamento');
    when 'opportunities' then
      perform public.assert_same_tenant_ref('clients', new.client_id, new.tenant_id, 'Cliente');
      perform public.assert_same_tenant_ref('projects', new.project_id, new.tenant_id, 'Projeto');
    when 'proposals' then
      perform public.assert_same_tenant_ref('clients', new.client_id, new.tenant_id, 'Cliente');
      perform public.assert_same_tenant_ref('opportunities', new.opportunity_id, new.tenant_id, 'Oportunidade');
    when 'project_measurements' then
      perform public.assert_same_tenant_ref('clients', new.client_id, new.tenant_id, 'Cliente');
      perform public.assert_same_tenant_ref('projects', new.project_id, new.tenant_id, 'Projeto');
    when 'measurement_items' then
      perform public.assert_same_tenant_ref('project_measurements', new.measurement_id, new.tenant_id, 'Medição');
      perform public.assert_same_tenant_ref('tasks', new.source_task_id, new.tenant_id, 'Tarefa');
      perform public.assert_same_tenant_ref('products', new.source_product_id, new.tenant_id, 'Produto');
    when 'tickets' then
      perform public.assert_same_tenant_ref('clients', new.client_id, new.tenant_id, 'Cliente');
    when 'service_orders' then
      perform public.assert_same_tenant_ref('clients', new.client_id, new.tenant_id, 'Cliente');
      perform public.assert_same_tenant_ref('projects', new.project_id, new.tenant_id, 'Projeto');
      perform public.assert_same_tenant_ref('tickets', new.ticket_id, new.tenant_id, 'Chamado');
    when 'whatsapp_conversations' then
      perform public.assert_same_tenant_ref('clients', new.client_id, new.tenant_id, 'Cliente');
  end case;
  return new;
end;
$$;
revoke execute on function public.enforce_tenant_references() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['projects','tasks','finance','purchases','stock_moves','rentals','opportunities','proposals','project_measurements','measurement_items','tickets','service_orders','whatsapp_conversations'] loop
    execute format('drop trigger if exists trg_enforce_tenant_refs on public.%I', t);
    execute format('create trigger trg_enforce_tenant_refs before insert or update on public.%I for each row execute function public.enforce_tenant_references()', t);
  end loop;
end $$;
