-- Restrict direct Data API access to service reports to authenticated users.
-- RLS remains the row-level authorization boundary for authenticated requests.
revoke all privileges on table public.service_reports, public.service_report_items from anon;

-- TRUNCATE bypasses row-level security and is never required by the application.
revoke truncate, references, trigger on table public.service_reports, public.service_report_items from authenticated;

-- The super-admin registry is not an anonymous Data API resource.
revoke all privileges on table public.super_admins from anon;

-- Keep authenticated super-admins read-only; registry writes stay server-side.
revoke insert, update, delete, truncate, references, trigger
on table public.super_admins from authenticated;

-- Align database defaults with the report lifecycle: drafts are not issued.
alter table public.service_reports
  alter column status set default 'draft',
  alter column issued_at drop not null,
  alter column issued_at drop default;

-- Align item defaults with the migration's intended schema.
-- Existing rows were checked: status, quantity and unit contain no NULL values.
alter table public.service_report_items
  alter column status set default '',
  alter column quantity set default 1,
  alter column quantity set not null,
  alter column unit set default 'un',
  alter column unit set not null;
