create table if not exists public.ai_threads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Nova conversa',
  status text not null default 'active' check (status in ('active','archived')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  thread_id uuid not null references public.ai_threads(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  role text not null check (role in ('user','assistant','system','action')),
  content text not null,
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_action_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  thread_id uuid references public.ai_threads(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity_type text,
  entity_id uuid,
  status text not null default 'success' check (status in ('success','failed','blocked')),
  input jsonb not null default '{}'::jsonb,
  output jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ai_threads_tenant_user_updated_idx on public.ai_threads(tenant_id,user_id,updated_at desc);
create index if not exists ai_messages_thread_created_idx on public.ai_messages(thread_id,created_at);
create index if not exists ai_action_logs_tenant_created_idx on public.ai_action_logs(tenant_id,created_at desc);

alter table public.ai_threads enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_action_logs enable row level security;

drop policy if exists ai_threads_owner_select on public.ai_threads;
create policy ai_threads_owner_select on public.ai_threads for select to authenticated
using (tenant_id=public.current_tenant_id() and user_id=auth.uid());

drop policy if exists ai_threads_owner_insert on public.ai_threads;
create policy ai_threads_owner_insert on public.ai_threads for insert to authenticated
with check (tenant_id=public.current_tenant_id() and user_id=auth.uid());

drop policy if exists ai_threads_owner_update on public.ai_threads;
create policy ai_threads_owner_update on public.ai_threads for update to authenticated
using (tenant_id=public.current_tenant_id() and user_id=auth.uid())
with check (tenant_id=public.current_tenant_id() and user_id=auth.uid());

drop policy if exists ai_messages_owner_select on public.ai_messages;
create policy ai_messages_owner_select on public.ai_messages for select to authenticated
using (
  tenant_id=public.current_tenant_id()
  and exists (
    select 1 from public.ai_threads t
    where t.id=ai_messages.thread_id and t.tenant_id=ai_messages.tenant_id and t.user_id=auth.uid()
  )
);

drop policy if exists ai_messages_user_insert on public.ai_messages;
create policy ai_messages_user_insert on public.ai_messages for insert to authenticated
with check (
  tenant_id=public.current_tenant_id()
  and actor_user_id=auth.uid()
  and role='user'
  and exists (
    select 1 from public.ai_threads t
    where t.id=ai_messages.thread_id and t.tenant_id=ai_messages.tenant_id and t.user_id=auth.uid()
  )
);

drop policy if exists ai_action_logs_owner_select on public.ai_action_logs;
create policy ai_action_logs_owner_select on public.ai_action_logs for select to authenticated
using (tenant_id=public.current_tenant_id() and user_id=auth.uid());

grant select,insert,update on public.ai_threads to authenticated;
grant select,insert on public.ai_messages to authenticated;
grant select on public.ai_action_logs to authenticated;
grant all on public.ai_threads,public.ai_messages,public.ai_action_logs to service_role;
