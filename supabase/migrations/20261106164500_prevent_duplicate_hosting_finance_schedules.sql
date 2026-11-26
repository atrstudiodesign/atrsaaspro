create unique index if not exists finance_hosting_schedule_unique
on public.finance_schedules (
  tenant_id,
  lower(btrim(description)),
  first_due_date
)
where upper(btrim(category)) = 'HOSPEDAGEM'
  and status <> 'cancelado';
