alter table public.private_growth_reports
  add column comparison jsonb
  check (comparison is null or (jsonb_typeof(comparison) = 'object' and pg_column_size(comparison) <= 200000));
