alter table public.commercial_contracts
  add column if not exists effective_start date,
  add column if not exists effective_end date,
  add column if not exists renewal_mode text not null default 'manual',
  add column if not exists renewal_notice_days integer not null default 30,
  add column if not exists owner_name text not null default '',
  add column if not exists next_action_at date,
  add column if not exists next_action_note text not null default '';

do $$ begin
  alter table public.commercial_contracts add constraint commercial_contracts_renewal_mode_check
    check (renewal_mode in ('none','manual','automatic'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.commercial_contracts add constraint commercial_contracts_renewal_notice_days_check
    check (renewal_notice_days between 0 and 365);
exception when duplicate_object then null; end $$;

update public.commercial_contracts
set effective_start = coalesce(effective_start,start_forecast,created_at::date),
    effective_end = coalesce(effective_end,valid_until)
where effective_start is null or effective_end is null;

create index if not exists commercial_contracts_renewal_idx
  on public.commercial_contracts(tenant_id,effective_end,next_action_at,status)
  where archived_at is null;

comment on column public.commercial_contracts.effective_start is 'Data efetiva de início do contrato.';
comment on column public.commercial_contracts.effective_end is 'Data prevista de término/renovação do contrato.';
comment on column public.commercial_contracts.renewal_mode is 'none, manual ou automatic.';
comment on column public.commercial_contracts.renewal_notice_days is 'Antecedência padrão para alerta de renovação.';
comment on column public.commercial_contracts.next_action_at is 'Próxima data operacional para follow-up contratual.';
