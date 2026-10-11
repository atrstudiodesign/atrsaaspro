alter table public.entity_attachments add column if not exists metadata jsonb not null default '{}'::jsonb; alter table public.entity_attachments add column if not exists deleted_at timestamptz;
