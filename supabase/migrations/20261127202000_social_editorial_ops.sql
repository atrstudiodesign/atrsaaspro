-- ATR Studio editorial board: all rows scoped to ATR tenant and workspace.
create table if not exists public.atr_social_posts (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 workspace_id uuid not null references public.atr_social_workspaces(id) on delete cascade,
 title text not null check (char_length(trim(title)) between 2 and 200),
 channel text not null default 'instagram' check (channel in ('instagram','facebook','tiktok','linkedin','google_business')),
 format text not null default 'post' check (format in ('post','reel','carousel','story','video')),
 production_text text not null default '',
 caption text not null default '',
 status text not null default 'idea' check (status in ('idea','draft','review','approved','scheduled','published','revision','cancelled')),
 scheduled_at timestamptz,
 published_at timestamptz,
 notes text not null default '',
 version integer not null default 1,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (id,tenant_id,workspace_id)
);
create index if not exists atr_social_posts_calendar_idx on public.atr_social_posts (tenant_id,workspace_id,scheduled_at);
create index if not exists atr_social_posts_status_idx on public.atr_social_posts (tenant_id,status);
alter table public.atr_social_posts enable row level security;
revoke all on public.atr_social_posts from anon,authenticated;
create table if not exists public.atr_social_post_events (
 id bigint generated always as identity primary key,
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 post_id uuid not null references public.atr_social_posts(id) on delete cascade,
 actor_id uuid not null references auth.users(id),
 action text not null,
 from_status text,
 to_status text,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists atr_social_post_events_post_idx on public.atr_social_post_events (tenant_id,post_id,created_at desc);
alter table public.atr_social_post_events enable row level security;
revoke all on public.atr_social_post_events from anon,authenticated;
create table if not exists public.atr_social_ai_usage (
 id bigint generated always as identity primary key,
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 workspace_id uuid not null references public.atr_social_workspaces(id) on delete cascade,
 actor_id uuid not null references auth.users(id),
 operation text not null,
 provider text not null default 'gemini',
 model text not null,
 input_tokens integer,
 output_tokens integer,
 status text not null check (status in ('success','provider_error')),
 created_at timestamptz not null default now()
);
create index if not exists atr_social_ai_usage_scope_idx on public.atr_social_ai_usage (tenant_id,workspace_id,created_at desc);
alter table public.atr_social_ai_usage enable row level security;
revoke all on public.atr_social_ai_usage from anon,authenticated;
