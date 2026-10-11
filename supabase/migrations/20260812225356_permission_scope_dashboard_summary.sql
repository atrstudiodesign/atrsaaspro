create or replace function public.dashboard_summary()
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  tid uuid := public.current_tenant_id();
  today date := current_date;
  result jsonb;
  can_crm boolean;
  can_projects boolean;
  can_tasks boolean;
  can_finance boolean;
begin
  if tid is null then
    raise exception 'Usuário sem empresa vinculada';
  end if;

  can_crm := coalesce(public.tenant_has_permission(tid,'crm.read'), false);
  can_projects := coalesce(public.tenant_has_permission(tid,'projects.read'), false);
  can_tasks := coalesce(public.tenant_has_permission(tid,'tasks.read'), false);
  can_finance := coalesce(public.tenant_has_permission(tid,'finance.read'), false);

  with
  lead_data as (
    select count(*)::int as leads
    from public.leads
    where tenant_id = tid and can_crm
  ),
  opp_data as (
    select
      count(*) filter (where stage = 'venda')::int as vendas,
      coalesce(sum(value) filter (where stage not in ('venda','perdido')), 0)::numeric as pipeline_valor
    from public.opportunities
    where tenant_id = tid and can_crm
  ),
  project_data as (
    select count(*) filter (where status <> 'concluido')::int as projetos_ativos
    from public.projects
    where tenant_id = tid and can_projects
  ),
  task_data as (
    select
      count(*) filter (where status <> 'done')::int as tarefas_abertas,
      count(*) filter (where status <> 'done' and due_date is not null and due_date < today)::int as tarefas_atrasadas
    from public.tasks
    where tenant_id = tid and can_tasks
  ),
  finance_data as (
    select
      coalesce(sum(amount) filter (where kind='receber' and status='pago'),0)::numeric as faturamento,
      coalesce(sum(amount) filter (where kind='pagar' and status='pago'),0)::numeric as despesas,
      coalesce(sum(amount) filter (where kind='receber' and status<>'pago'),0)::numeric as a_receber,
      coalesce(sum(amount) filter (where kind='pagar' and status<>'pago'),0)::numeric as a_pagar,
      coalesce(sum(amount) filter (where kind='receber' and status<>'pago' and due_date < today),0)::numeric as inadimplencia
    from public.finance
    where tenant_id = tid and can_finance
  ),
  kpis as (
    select jsonb_build_object(
      'faturamento', f.faturamento,
      'despesas', f.despesas,
      'lucro', f.faturamento - f.despesas,
      'a_receber', f.a_receber,
      'a_pagar', f.a_pagar,
      'inadimplencia', f.inadimplencia,
      'leads', l.leads,
      'vendas', o.vendas,
      'pipeline_valor', o.pipeline_valor,
      'projetos_ativos', p.projetos_ativos,
      'tarefas_abertas', t.tarefas_abertas,
      'tarefas_atrasadas', t.tarefas_atrasadas
    ) as data
    from finance_data f, lead_data l, opp_data o, project_data p, task_data t
  ),
  pipeline as (
    select jsonb_agg(jsonb_build_object('stage', s.stage, 'total', coalesce(x.total,0), 'count', coalesce(x.count,0)) order by s.ord) as data
    from (values (1,'lead'),(2,'contato'),(3,'oportunidade'),(4,'proposta'),(5,'venda')) as s(ord,stage)
    left join (
      select stage, sum(value)::numeric as total, count(*)::int as count
      from public.opportunities
      where tenant_id = tid and can_crm
      group by stage
    ) x on x.stage=s.stage
    where can_crm
  ),
  profitability as (
    select coalesce(jsonb_agg(row_data order by lucro desc),'[]'::jsonb) as data
    from (
      select jsonb_build_object(
        'id', id,
        'name', name,
        'client', client,
        'venda', budget,
        'custo', material_cost + labor_cost + expenses,
        'lucro', budget - (material_cost + labor_cost + expenses),
        'margem', case when budget <> 0 then round(((budget - (material_cost + labor_cost + expenses)) / budget * 100)::numeric,1) else 0 end
      ) as row_data,
      (budget - (material_cost + labor_cost + expenses)) as lucro
      from public.projects
      where tenant_id = tid and can_projects and can_finance
      order by lucro desc
      limit 6
    ) q
  ),
  overdue as (
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'due_date',due_date) order by due_date),'[]'::jsonb) as data
    from (
      select id,title,due_date
      from public.tasks
      where tenant_id = tid and can_tasks and status <> 'done' and due_date is not null and due_date < today
      order by due_date asc
      limit 6
    ) q
  ),
  recent_projects as (
    select coalesce(jsonb_agg(to_jsonb(q) order by created_at desc),'[]'::jsonb) as data
    from (
      select
        id,
        name,
        client,
        status,
        case when can_finance then budget else 0 end as budget,
        case when can_finance then material_cost else 0 end as material_cost,
        case when can_finance then labor_cost else 0 end as labor_cost,
        case when can_finance then expenses else 0 end as expenses,
        start_date,
        end_date,
        created_at
      from public.projects
      where tenant_id = tid and can_projects
      order by created_at desc
      limit 6
    ) q
  ),
  months as (
    select jsonb_agg(jsonb_build_object(
      'mes', lower(to_char(m.month_start, 'Mon')),
      'receita', case when can_finance then coalesce((select sum(amount) from public.finance f where f.tenant_id=tid and f.kind='receber' and date_trunc('month',f.due_date)=m.month_start),0) else 0 end,
      'despesa', case when can_finance then coalesce((select sum(amount) from public.finance f where f.tenant_id=tid and f.kind='pagar' and date_trunc('month',f.due_date)=m.month_start),0) else 0 end
    ) order by m.month_start) as data
    from (
      select generate_series(date_trunc('month', current_date) - interval '5 months', date_trunc('month', current_date), interval '1 month') as month_start
    ) m
  )
  select jsonb_build_object(
    'kpis', k.data,
    'cashflow', coalesce(m.data,'[]'::jsonb),
    'pipeline', coalesce(pi.data,'[]'::jsonb),
    'profitability', pr.data,
    'overdue_tasks', ov.data,
    'recent_projects', rp.data,
    'permissions', jsonb_build_object(
      'crm', can_crm,
      'projects', can_projects,
      'tasks', can_tasks,
      'finance', can_finance
    )
  ) into result
  from kpis k, months m, pipeline pi, profitability pr, overdue ov, recent_projects rp;

  return result;
end;
$$;

revoke execute on function public.dashboard_summary() from public, anon;
grant execute on function public.dashboard_summary() to authenticated, service_role;
