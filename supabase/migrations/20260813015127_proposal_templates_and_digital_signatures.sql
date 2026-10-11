create table if not exists public.proposal_templates (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  category text not null default 'geral',
  description text not null default '',
  default_items jsonb not null default '[]'::jsonb,
  default_terms text not null default '',
  default_notes text not null default '',
  payment_method text not null default '',
  delivery_days integer,
  warranty_days integer,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.proposal_templates enable row level security;
drop policy if exists proposal_templates_select on public.proposal_templates;
create policy proposal_templates_select on public.proposal_templates for select to authenticated using (public.user_can_access_tenant(tenant_id));
drop policy if exists proposal_templates_write on public.proposal_templates;
create policy proposal_templates_write on public.proposal_templates for all to authenticated using (public.tenant_has_permission(tenant_id,'crm.write')) with check (public.tenant_has_permission(tenant_id,'crm.write'));
create index if not exists proposal_templates_tenant_active_idx on public.proposal_templates(tenant_id,active,name);

alter table public.proposals
  add column if not exists scope text not null default '',
  add column if not exists payment_method text not null default '',
  add column if not exists delivery_days integer,
  add column if not exists start_forecast date,
  add column if not exists warranty_days integer,
  add column if not exists payment_terms text not null default '',
  add column if not exists internal_notes text not null default '',
  add column if not exists template_id uuid references public.proposal_templates(id) on delete set null,
  add column if not exists signed_at timestamptz;

create table if not exists public.proposal_signatures (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  proposal_id uuid not null references public.proposals(id) on delete cascade,
  signer_name text not null,
  signer_tax_id text not null default '',
  signature_data text not null,
  witness_1_name text not null default '',
  witness_1_tax_id text not null default '',
  witness_2_name text not null default '',
  witness_2_tax_id text not null default '',
  source text not null default 'internal',
  signed_by_user_id uuid references auth.users(id) on delete set null,
  signed_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  unique (proposal_id)
);

alter table public.proposal_signatures enable row level security;
drop policy if exists proposal_signatures_select on public.proposal_signatures;
create policy proposal_signatures_select on public.proposal_signatures for select to authenticated using (public.user_can_access_tenant(tenant_id));
drop policy if exists proposal_signatures_write on public.proposal_signatures;
create policy proposal_signatures_write on public.proposal_signatures for all to authenticated using (public.tenant_has_permission(tenant_id,'crm.write')) with check (public.tenant_has_permission(tenant_id,'crm.write'));
create index if not exists proposal_signatures_tenant_idx on public.proposal_signatures(tenant_id,proposal_id);

create or replace function public.guard_proposal_template_tenant() returns trigger language plpgsql as $$
begin
  if new.template_id is not null and not exists(select 1 from public.proposal_templates t where t.id=new.template_id and t.tenant_id=new.tenant_id) then
    raise exception 'Template de proposta pertence a outra empresa';
  end if;
  return new;
end $$;
drop trigger if exists proposals_guard_template_tenant on public.proposals;
create trigger proposals_guard_template_tenant before insert or update of tenant_id,template_id on public.proposals for each row execute function public.guard_proposal_template_tenant();

create or replace function public.guard_proposal_signature_tenant() returns trigger language plpgsql as $$
begin
  if not exists(select 1 from public.proposals p where p.id=new.proposal_id and p.tenant_id=new.tenant_id) then
    raise exception 'Proposta pertence a outra empresa';
  end if;
  return new;
end $$;
drop trigger if exists proposal_signatures_guard_tenant on public.proposal_signatures;
create trigger proposal_signatures_guard_tenant before insert or update of tenant_id,proposal_id on public.proposal_signatures for each row execute function public.guard_proposal_signature_tenant();
