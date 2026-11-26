-- Preserve legacy manual values, but store machine-generated evidence separately.
alter table public.seo_sites
  add column if not exists technical_audit jsonb not null default '{}'::jsonb,
  add column if not exists google_data jsonb not null default '{}'::jsonb;
comment on column public.seo_sites.technical_audit is 'Server-generated public HTTP audit. Manual score/last_audit_at are not evidence.';
comment on column public.seo_sites.google_data is 'Tenant OAuth API results, timestamps, period and exact hostname. URL inspection is not a site-wide indexed-page count.';
