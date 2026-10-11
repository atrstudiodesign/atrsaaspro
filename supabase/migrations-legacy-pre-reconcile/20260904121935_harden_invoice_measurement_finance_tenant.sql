create or replace function public.invoice_measurement(p_measurement_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare tid uuid; m public.project_measurements%rowtype; p public.projects%rowtype; f public.finance%rowtype; calc numeric;
begin
  tid:=public.current_tenant_id();
  if tid is null then raise exception 'Empresa não encontrada'; end if;
  if not public.tenant_has_permission(tid,'projects.write') or not public.tenant_has_permission(tid,'finance.write') then raise exception 'Sem permissão para faturar medição' using errcode='42501'; end if;
  select * into m from public.project_measurements where id=p_measurement_id and tenant_id=tid for update;
  if not found then raise exception 'Medição não encontrada'; end if;
  if m.finance_id is not null then
    select * into f from public.finance where id=m.finance_id and tenant_id=tid;
    if not found then raise exception 'Financeiro vinculado não encontrado para esta empresa' using errcode='42501'; end if;
    return jsonb_build_object('measurement',to_jsonb(m),'finance',to_jsonb(f),'already_invoiced',true);
  end if;
  if m.status not in ('approved','submitted') then raise exception 'A medição precisa estar submetida ou aprovada antes do faturamento'; end if;
  select coalesce(sum(total),0) into calc from public.measurement_items where measurement_id=m.id and tenant_id=tid;
  if calc<=0 then raise exception 'A medição não possui itens faturáveis'; end if;
  select * into p from public.projects where id=m.project_id and tenant_id=tid;
  if not found then raise exception 'Projeto não encontrado'; end if;
  insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,project_id,client)
  values(tid,'Medição #'||m.number||' — '||p.name,'receber',calc,current_date+30,'pendente','Medições',p.id,coalesce(p.client,'')) returning * into f;
  update public.project_measurements set status='invoiced',amount=calc,approved_at=coalesce(approved_at,now()),finance_id=f.id where id=m.id returning * into m;
  return jsonb_build_object('measurement',to_jsonb(m),'finance',to_jsonb(f),'already_invoiced',false);
end;
$function$;

revoke all on function public.invoice_measurement(uuid) from public, anon;
grant execute on function public.invoice_measurement(uuid) to authenticated, service_role;
