-- Engajar: pilot exclusively for the verified ATR primary account. No seed contacts or sends.
create table public.engajar_mailboxes(
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null default 'd400a7f3-caa7-49f8-821d-0ead9302612b' check(tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'),
 sender text not null unique, sender_name text not null, inbound_domain text not null unique, daily_limit int not null check(daily_limit between 1 and 20), enabled boolean not null default false,
 dns jsonb not null default '{}', verified_at timestamptz, inbound_verified_at timestamptz, test_token uuid not null default gen_random_uuid(), created_at timestamptz not null default now()
);
create table public.engajar_templates(
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null default 'd400a7f3-caa7-49f8-821d-0ead9302612b' check(tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'),
 name text not null, subject text not null, body text not null, link text, created_at timestamptz not null default now()
);
create table public.engajar_sequences(
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null default 'd400a7f3-caa7-49f8-821d-0ead9302612b' check(tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'),
 name text not null, mailbox_id uuid not null references public.engajar_mailboxes(id), steps jsonb not null check(jsonb_typeof(steps)='array' and jsonb_array_length(steps) between 1 and 5), paused boolean not null default true, created_at timestamptz not null default now()
);
create table public.engajar_enrollments(
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null default 'd400a7f3-caa7-49f8-821d-0ead9302612b' check(tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'),
 sequence_id uuid not null references public.engajar_sequences(id), email text not null check(email=lower(email)), name text not null, company text not null, consent_source text not null, consent_at timestamptz not null default now(), tracking_consent boolean not null default false,
 status text not null default 'draft' check(status in ('draft','queued','sending','paused','completed','replied','bounced','opted_out','review')), step_index int not null default 0, due_at timestamptz not null default now(), stop_reason text, created_at timestamptz not null default now(),
 token uuid not null unique default gen_random_uuid()
);
create unique index engajar_one_live_email on public.engajar_enrollments(email) where status in ('queued','sending','paused','review');
create index engajar_due on public.engajar_enrollments(due_at) where status='queued';
create table public.engajar_suppression(
 email text primary key check(email=lower(email)), tenant_id uuid not null default 'd400a7f3-caa7-49f8-821d-0ead9302612b' check(tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'),
 reason text not null check(reason in ('opted_out','bounced','complaint','manual')), created_at timestamptz not null default now()
);
create table public.engajar_attempts(
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null default 'd400a7f3-caa7-49f8-821d-0ead9302612b' check(tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'),
 enrollment_id uuid not null references public.engajar_enrollments(id), mailbox_id uuid not null references public.engajar_mailboxes(id), step_index int not null, provider_id text unique, status text not null default 'reserved' check(status in ('reserved','accepted','review')),
 created_at timestamptz not null default now(), token uuid not null unique default gen_random_uuid(), link text, tracking_consent boolean not null,
 unique(enrollment_id,step_index)
);
create index engajar_attempts_mailbox_day on public.engajar_attempts(mailbox_id,created_at);
create table public.engajar_events(
 id bigint generated always as identity primary key, tenant_id uuid not null default 'd400a7f3-caa7-49f8-821d-0ead9302612b' check(tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'),
 enrollment_id uuid not null references public.engajar_enrollments(id), attempt_id uuid references public.engajar_attempts(id), event_key text not null unique, kind text not null check(kind in ('accepted','delivered','opened','clicked','replied','bounced','opted_out','complaint','review')),
 created_at timestamptz not null default now()
);
create index engajar_events_kind on public.engajar_events(kind,created_at);
do $$ declare tab text; begin
 foreach tab in array array['engajar_mailboxes','engajar_templates','engajar_sequences','engajar_enrollments','engajar_suppression','engajar_attempts','engajar_events'] loop
 execute format('alter table public.%I enable row level security',tab);
 execute format('revoke all on public.%I from public, anon, authenticated',tab);
 execute format('grant select, insert, update, delete on public.%I to service_role',tab);
 end loop;
end $$;
revoke all on sequence public.engajar_events_id_seq from public, anon, authenticated;
grant usage on sequence public.engajar_events_id_seq to service_role;

create function public.engajar_owner_current() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join auth.users u on u.id=p.id join public.tenants t on t.id=p.tenant_id
 where p.id='3137dca3-ea84-4ef8-a78e-f8390800a843' and p.tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'
 and coalesce(p.active_tenant_id,p.tenant_id)=p.tenant_id and p.is_super_admin and p.role<>'client'
 and lower(p.email)='tramposshop@gmail.com' and lower(u.email)='tramposshop@gmail.com' and u.email_confirmed_at is not null and coalesce(u.banned_until,'-infinity')<=now() and t.status='active')
$$;
-- All state changes below serialize against a single transaction-level lock. Never auto-retry an uncertain send.
create function public.engajar_activate(p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare e public.engajar_enrollments%rowtype;
begin
 perform pg_advisory_xact_lock(641234980);
 if not public.engajar_owner_current() then return false; end if;
 select * into e from public.engajar_enrollments where id=p_id for update;
 if not found or e.status not in ('draft','paused') or exists(select 1 from public.engajar_attempts where enrollment_id=e.id and step_index=e.step_index) or exists(select 1 from public.engajar_suppression where email=e.email)
 or exists(select 1 from public.engajar_enrollments where email=e.email and id<>e.id and status in ('queued','sending','paused','review'))
 or not exists(select 1 from public.engajar_sequences s join public.engajar_mailboxes m on m.id=s.mailbox_id where s.id=e.sequence_id and not s.paused and m.enabled and m.verified_at>now()-interval '7 days' and m.inbound_verified_at is not null) then return false; end if;
 update public.engajar_enrollments set status='queued',due_at=greatest(e.due_at,now()),stop_reason=null where id=e.id;
 return true;
end $$;
create function public.engajar_claim() returns jsonb language plpgsql security invoker set search_path='' as $$
declare e public.engajar_enrollments%rowtype; s public.engajar_sequences%rowtype; m public.engajar_mailboxes%rowtype; a public.engajar_attempts%rowtype; step jsonb; dt timestamptz;
begin
 perform pg_advisory_xact_lock(641234980);
 if not public.engajar_owner_current() then return null; end if;
 dt:=date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
 update public.engajar_enrollments set status='review',stop_reason='Entrega incerta: revisar no provedor' where status='sending' and exists(select 1 from public.engajar_attempts prev where prev.enrollment_id=engajar_enrollments.id and prev.status='reserved' and prev.created_at<now()-interval '10 minutes');
 if (select count(*) from public.engajar_attempts where created_at>=dt)>=30 then return null; end if;
 select q.* into e from public.engajar_enrollments q join public.engajar_sequences z on z.id=q.sequence_id join public.engajar_mailboxes b on b.id=z.mailbox_id
 where q.status='queued' and q.due_at<=now() and not z.paused and b.enabled and b.verified_at>now()-interval '7 days' and b.inbound_verified_at is not null
 and not exists(select 1 from public.engajar_suppression x where x.email=q.email)
 and (select count(*) from public.engajar_attempts x where x.mailbox_id=b.id and x.created_at>=dt)<b.daily_limit
 order by q.due_at,q.id limit 1 for update of q;
 if not found then return null; end if;
 select * into s from public.engajar_sequences where id=e.sequence_id;
 select * into m from public.engajar_mailboxes where id=s.mailbox_id;
 step:=s.steps->e.step_index;
 if step is null then update public.engajar_enrollments set status='completed' where id=e.id; return null; end if;
 insert into public.engajar_attempts(enrollment_id,mailbox_id,step_index,link,tracking_consent) values(e.id,m.id,e.step_index,step->>'link',e.tracking_consent) returning * into a;
 update public.engajar_enrollments set status='sending' where id=e.id;
 return jsonb_build_object('enrollment',to_jsonb(e),'mailbox',to_jsonb(m),'attempt',to_jsonb(a),'step',step);
end $$;
create function public.engajar_can_send(p_attempt uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select public.engajar_owner_current() and exists(select 1 from public.engajar_attempts a join public.engajar_enrollments e on e.id=a.enrollment_id join public.engajar_sequences s on s.id=e.sequence_id join public.engajar_mailboxes m on m.id=a.mailbox_id where a.id=p_attempt and a.status='reserved' and e.status='sending' and m.enabled and not s.paused and m.verified_at>now()-interval '7 days' and m.inbound_verified_at is not null and not exists(select 1 from public.engajar_suppression x where x.email=e.email))
$$;
create function public.engajar_finish(p_attempt uuid,p_provider text,p_accepted boolean) returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.engajar_attempts%rowtype; e public.engajar_enrollments%rowtype; s public.engajar_sequences%rowtype;
begin
 perform pg_advisory_xact_lock(641234980);
 select * into a from public.engajar_attempts where id=p_attempt for update;
 if not found or a.status<>'reserved' then return false; end if;
 select * into e from public.engajar_enrollments where id=a.enrollment_id for update;
 select * into s from public.engajar_sequences where id=e.sequence_id;
 update public.engajar_attempts set status=case when p_accepted then 'accepted' else 'review' end, provider_id=case when p_accepted then p_provider else null end where id=a.id;
 insert into public.engajar_events(enrollment_id,attempt_id,event_key,kind) values(e.id,a.id,'finish:'||a.id,case when p_accepted then 'accepted' else 'review' end) on conflict do nothing;
 if e.status in ('sending','paused') then
 if not p_accepted then update public.engajar_enrollments set status='review',stop_reason='Envio não confirmado. Não reenviar automaticamente.' where id=e.id;
 elsif e.step_index+1>=jsonb_array_length(s.steps) then update public.engajar_enrollments set status='completed',step_index=e.step_index+1 where id=e.id;
 else update public.engajar_enrollments set status=case when e.status='paused' then 'paused' else 'queued' end,step_index=e.step_index+1,due_at=now()+make_interval(days=>greatest(1,(s.steps->(e.step_index+1)->>'delay_days')::int)) where id=e.id; end if;
 end if;
 return true;
end $$;
create function public.engajar_signal(p_enrollment uuid,p_attempt uuid,p_key text,p_kind text) returns boolean language plpgsql security invoker set search_path='' as $$
declare e public.engajar_enrollments%rowtype; inserted int;
begin
 perform pg_advisory_xact_lock(641234980);
 select * into e from public.engajar_enrollments where id=p_enrollment for update;
 if not found or (p_attempt is not null and not exists(select 1 from public.engajar_attempts where id=p_attempt and enrollment_id=e.id)) then return false; end if;
 if p_kind in ('opened','clicked') and (not e.tracking_consent or e.status='opted_out' or exists(select 1 from public.engajar_suppression where email=e.email)) then return false; end if;
 if p_kind not in ('delivered','opened','clicked','replied','bounced','opted_out','complaint') then return false; end if;
 insert into public.engajar_events(enrollment_id,attempt_id,event_key,kind) values(e.id,p_attempt,p_key,p_kind) on conflict do nothing;
 get diagnostics inserted=row_count;
 if inserted=0 then return true; end if;
 if p_kind in ('bounced','opted_out','complaint') then
  insert into public.engajar_suppression(email,reason) values(e.email,p_kind) on conflict(email) do update set reason=case when engajar_suppression.reason='opted_out' then 'opted_out' else excluded.reason end;
  update public.engajar_enrollments set status=case when p_kind='bounced' then 'bounced' else 'opted_out' end,stop_reason=p_kind where email=e.email and status not in ('opted_out','bounced');
 elsif p_kind='replied' then update public.engajar_enrollments set status='replied',stop_reason='Resposta recebida' where email=e.email and status in ('draft','queued','sending','paused','review','completed');
 end if;
 return true;
end $$;
create function public.engajar_suppress(p_email text) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(641234980);
 if not public.engajar_owner_current() then raise exception 'Forbidden'; end if;
 insert into public.engajar_suppression(email,reason) values(p_email,'manual') on conflict do nothing;
 update public.engajar_enrollments set status='opted_out',stop_reason='Supressão manual' where email=p_email and status not in ('opted_out','bounced');
end $$;
revoke all on function public.engajar_owner_current(),public.engajar_activate(uuid),public.engajar_claim(),public.engajar_can_send(uuid),public.engajar_finish(uuid,text,boolean),public.engajar_signal(uuid,uuid,text,text),public.engajar_suppress(text) from public,anon,authenticated;
grant execute on function public.engajar_owner_current(),public.engajar_activate(uuid),public.engajar_claim(),public.engajar_can_send(uuid),public.engajar_finish(uuid,text,boolean),public.engajar_signal(uuid,uuid,text,text),public.engajar_suppress(text) to service_role;

create function public.engajar_sequence_metrics() returns table(sequence_id uuid,kind text,total bigint) language sql stable security invoker set search_path='' as $$
 select e.sequence_id,v.kind,count(*) from public.engajar_events v join public.engajar_enrollments e on e.id=v.enrollment_id group by e.sequence_id,v.kind
$$;
revoke all on function public.engajar_sequence_metrics() from public,anon,authenticated;
grant execute on function public.engajar_sequence_metrics() to service_role;

-- Worker secret stays in Vault. No invocation unless a contact was explicitly activated.
do $$ begin
 if not exists(select 1 from vault.secrets where name='atr_engajar_worker_secret') then
 perform vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,'atr_engajar_worker_secret');
 end if;
end $$;
select cron.schedule('atr-engajar-worker','*/5 * * * *',$job$
 select net.http_post(url:='https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/engajar-api?action=worker',headers:=jsonb_build_object('Authorization','Bearer '||decrypted_secret,'Content-Type','application/json'),timeout_milliseconds:=30000)
 from vault.decrypted_secrets where name='atr_engajar_worker_secret'
 and exists(select 1 from public.engajar_enrollments where status in ('queued','sending') and due_at<=now())
$job$);
