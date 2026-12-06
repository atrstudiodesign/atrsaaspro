create table public.private_growth_reports (
  owner_id uuid not null references auth.users(id) on delete cascade,
  report_key text not null check (report_key = 'atr-growth'),
  markdown text not null check (octet_length(markdown) between 1 and 150000),
  research_day date not null,
  primary key (owner_id, report_key)
);
alter table public.private_growth_reports enable row level security;
revoke all on public.private_growth_reports from public, anon, authenticated, service_role;
grant select on public.private_growth_reports to service_role;
