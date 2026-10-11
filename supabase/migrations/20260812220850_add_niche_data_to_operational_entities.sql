alter table public.projects add column if not exists niche_data jsonb not null default '{}'::jsonb;
alter table public.products add column if not exists niche_data jsonb not null default '{}'::jsonb;
alter table public.equipments add column if not exists niche_data jsonb not null default '{}'::jsonb;
notify pgrst, 'reload schema';
