-- Expand existing pilot, preserving all previously created drafts, sequences and receipts.
alter table public.engajar_mailboxes add column ramp_started_at timestamptz, add column health_reason text, add column health_blocked_at timestamptz;
alter table public.engajar_sequences alter column mailbox_id drop not null;
alter table public.engajar_sequences drop constraint engajar_sequences_steps_check;
alter table public.engajar_sequences add constraint engajar_sequences_steps_check check(jsonb_typeof(steps)='array' and jsonb_array_length(steps) between 1 and 20);
alter table public.engajar_sequences add column timezone text not null default 'America/Sao_Paulo' check(timezone in ('America/Sao_Paulo','Europe/Lisbon','Africa/Luanda')), add column start_hour int not null default 9 check(start_hour between 0 and 23), add column end_hour int not null default 18 check(end_hour between 1 and 24), add constraint engajar_sequence_hours check(start_hour<end_hour);
alter table public.engajar_enrollments add column phone text, add column linkedin text, add column channels text[] not null default array['email']::text[] check(channels <@ array['email','call','whatsapp','linkedin','task']::text[]);
alter table public.engajar_enrollments drop constraint engajar_enrollments_status_check;
alter table public.engajar_enrollments add constraint engajar_enrollments_status_check check(status in ('draft','queued','sending','waiting_task','paused','completed','replied','bounced','opted_out','review'));
drop index public.engajar_one_live_email;
create unique index engajar_one_live_email on public.engajar_enrollments(email) where status in ('queued','sending','waiting_task','paused','review');
alter table public.engajar_attempts add column variant text not null default 'A' check(variant in ('A','B'));
alter table public.engajar_events drop constraint engajar_events_kind_check;
alter table public.engajar_events add constraint engajar_events_kind_check check(kind in ('accepted','delivered','opened','clicked','replied','bounced','opted_out','complaint','review','task_created','task_done','call_completed','call_connected','meeting'));
create table public.engajar_tasks(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null default 'd400a7f3-caa7-49f8-821d-0ead9302612b' check(tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'),
 enrollment_id uuid not null references public.engajar_enrollments(id), step_index int, channel text not null check(channel in ('manual_email','call','whatsapp','linkedin','task')),
 instruction text not null, due_at timestamptz not null, status text not null default 'pending' check(status in ('pending','done','cancelled')), priority text not null default 'normal' check(priority in ('normal','high')),
 outcome text, notes text, duration_seconds int check(duration_seconds between 0 and 14400), created_at timestamptz not null default now(), completed_at timestamptz, unique(enrollment_id,step_index));
create index engajar_task_due on public.engajar_tasks(due_at) where status='pending';
alter table public.engajar_tasks enable row level security;
revoke all on public.engajar_tasks from public,anon,authenticated;
grant select,insert,update,delete on public.engajar_tasks to service_role;
-- Progressive legitimate volume only: never generate synthetic warmup emails.
create function public.engajar_effective_limit(p_limit int,p_started timestamptz) returns int language sql stable security invoker set search_path='' as $$
 select least(p_limit,case when p_started is null or now()-p_started<interval '1 day' then 3 when now()-p_started<interval '3 days' then 5 when now()-p_started<interval '7 days' then 10 else p_limit end)
$$;
create function public.engajar_sequence_eligible(p_steps jsonb,p_channels text[],p_phone text,p_linkedin text) returns boolean language sql immutable security invoker set search_path='' as $$
 select not exists(select 1 from jsonb_array_elements(p_steps) s where
  case coalesce(s->>'channel','email')
   when 'email' then not('email'=any(p_channels))
   when 'manual_email' then not('email'=any(p_channels))
   when 'call' then not('call'=any(p_channels)) or p_phone is null
   when 'whatsapp' then not('whatsapp'=any(p_channels)) or p_phone is null
   when 'linkedin' then not('linkedin'=any(p_channels)) or p_linkedin is null
   when 'task' then false else true end)
$$;
create or replace function public.engajar_activate(p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare e public.engajar_enrollments%rowtype; s public.engajar_sequences%rowtype;
begin
 perform pg_advisory_xact_lock(641234980);
 if not public.engajar_owner_current() then return false; end if;
 select * into e from public.engajar_enrollments where id=p_id for update;
 if not found or e.status not in ('draft','paused') or exists(select 1 from public.engajar_attempts where enrollment_id=e.id and step_index=e.step_index)
 or exists(select 1 from public.engajar_tasks where enrollment_id=e.id and step_index=e.step_index and status='pending')
 or exists(select 1 from public.engajar_suppression where email=e.email)
 or exists(select 1 from public.engajar_enrollments where email=e.email and id<>e.id and status in ('queued','sending','waiting_task','paused','review')) then return false; end if;
 select * into s from public.engajar_sequences where id=e.sequence_id;
 if not found or s.paused or not public.engajar_sequence_eligible(s.steps,e.channels,e.phone,e.linkedin) then return false; end if;
 -- Manual-only sequences do not require a sending provider.
 if coalesce(s.steps->e.step_index->>'channel','email')='email' and not exists(select 1 from public.engajar_mailboxes m where m.id=s.mailbox_id and m.enabled and m.health_reason is null and m.verified_at>now()-interval '7 days' and m.inbound_verified_at is not null) then return false; end if;
 update public.engajar_enrollments set status='queued',due_at=greatest(e.due_at,now()),stop_reason=null where id=e.id;
 return true;
end $$;
create function public.engajar_variant_for(p_enrollment uuid,p_index int) returns text language sql immutable security invoker set search_path='' as $$
 select case when right(md5(p_enrollment::text||':'||p_index),1) in ('1','3','5','7','9','b','d','f') then 'B' else 'A' end
$$;
revoke all on function public.engajar_variant_for(uuid,int) from public,anon,authenticated;
grant execute on function public.engajar_variant_for(uuid,int) to service_role;
create or replace function public.engajar_claim() returns jsonb language plpgsql security invoker set search_path='' as $$
declare e public.engajar_enrollments%rowtype; s public.engajar_sequences%rowtype; m public.engajar_mailboxes%rowtype; a public.engajar_attempts%rowtype; task public.engajar_tasks%rowtype; step jsonb; dt timestamptz; channel text; variant text;
begin
 perform pg_advisory_xact_lock(641234980);
 if not public.engajar_owner_current() then return null; end if;
 dt:=date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
 update public.engajar_enrollments set status='review',stop_reason='Entrega incerta: revisar no provedor' where status='sending' and exists(select 1 from public.engajar_attempts prev where prev.enrollment_id=engajar_enrollments.id and prev.status='reserved' and prev.created_at<now()-interval '10 minutes');
 select q.* into e from public.engajar_enrollments q join public.engajar_sequences z on z.id=q.sequence_id left join public.engajar_mailboxes b on b.id=z.mailbox_id
 where q.status='queued' and q.due_at<=now() and not z.paused and q.step_index<jsonb_array_length(z.steps)
 and not exists(select 1 from public.engajar_suppression x where x.email=q.email)
 and public.engajar_sequence_eligible(z.steps,q.channels,q.phone,q.linkedin)
 and (coalesce(z.steps->q.step_index->>'channel','email')<>'email' or
  (b.enabled and b.health_reason is null and b.verified_at>now()-interval '7 days' and b.inbound_verified_at is not null
   and extract(isodow from now() at time zone z.timezone) between 1 and 5 and extract(hour from now() at time zone z.timezone)>=z.start_hour and extract(hour from now() at time zone z.timezone)<z.end_hour
   and (select count(*) from public.engajar_attempts where created_at>=dt)<30
   and (select count(*) from public.engajar_attempts x where x.mailbox_id=b.id and x.created_at>=dt)<public.engajar_effective_limit(b.daily_limit,b.ramp_started_at)))
 order by q.due_at,q.id limit 1 for update of q;
 if not found then return null; end if;
 select * into s from public.engajar_sequences where id=e.sequence_id;
 step:=s.steps->e.step_index;channel:=coalesce(step->>'channel','email');
 if channel<>'email' then
  insert into public.engajar_tasks(enrollment_id,step_index,channel,instruction,due_at,priority) values(e.id,e.step_index,channel,coalesce(step->>'instruction',case when channel='manual_email' then 'Assunto: '||(step->>'subject')||chr(10)||chr(10)||(step->>'body') else step->>'body' end,'Executar atividade'),e.due_at,'normal') returning * into task;
  update public.engajar_enrollments set status='waiting_task' where id=e.id;
  insert into public.engajar_events(enrollment_id,event_key,kind) values(e.id,'task-created:'||task.id,'task_created');
  return jsonb_build_object('kind','task','task_id',task.id);
 end if;
 select * into m from public.engajar_mailboxes where id=s.mailbox_id;
 variant:='A';
 if step ? 'variant_b' and public.engajar_variant_for(e.id,e.step_index)='B' then variant:='B';step:=(step->'variant_b')||jsonb_build_object('channel','email');end if;
 insert into public.engajar_attempts(enrollment_id,mailbox_id,step_index,link,tracking_consent,variant) values(e.id,m.id,e.step_index,step->>'link',e.tracking_consent,variant) returning * into a;
 update public.engajar_enrollments set status='sending' where id=e.id;
 return jsonb_build_object('kind','email','enrollment',to_jsonb(e),'mailbox',to_jsonb(m),'attempt',to_jsonb(a),'step',step);
end $$;
create or replace function public.engajar_can_send(p_attempt uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select public.engajar_owner_current() and exists(select 1 from public.engajar_attempts a join public.engajar_enrollments e on e.id=a.enrollment_id join public.engajar_sequences s on s.id=e.sequence_id join public.engajar_mailboxes m on m.id=a.mailbox_id where a.id=p_attempt and a.status='reserved' and e.status='sending' and m.enabled and m.health_reason is null and not s.paused and m.verified_at>now()-interval '7 days' and m.inbound_verified_at is not null and extract(isodow from now() at time zone s.timezone) between 1 and 5 and extract(hour from now() at time zone s.timezone)>=s.start_hour and extract(hour from now() at time zone s.timezone)<s.end_hour and not exists(select 1 from public.engajar_suppression x where x.email=e.email))
$$;
-- Manual completion advances only that waiting step. A positive response, meeting or opt-out is terminal.
create function public.engajar_complete_task(p_id uuid,p_outcome text,p_notes text,p_duration int) returns boolean language plpgsql security invoker set search_path='' as $$
declare task public.engajar_tasks%rowtype; e public.engajar_enrollments%rowtype; s public.engajar_sequences%rowtype;
begin
 perform pg_advisory_xact_lock(641234980);
 if not public.engajar_owner_current() or p_outcome not in ('done','no_answer','connected','responded','meeting','not_interested','opt_out') then return false; end if;
 select * into task from public.engajar_tasks where id=p_id for update;
 if not found or task.status<>'pending' then return false; end if;
 select * into e from public.engajar_enrollments where id=task.enrollment_id for update;
 select * into s from public.engajar_sequences where id=e.sequence_id;
 if exists(select 1 from public.engajar_suppression where email=e.email) or e.status in ('replied','bounced','opted_out') or (task.step_index is not null and (s.paused or e.status<>'waiting_task' or task.step_index<>e.step_index)) then return false; end if;
 update public.engajar_tasks set status='done',outcome=p_outcome,notes=left(p_notes,1000),duration_seconds=case when task.channel='call' then p_duration else null end,completed_at=now() where id=p_id;
 insert into public.engajar_events(enrollment_id,event_key,kind) values(e.id,'task-done:'||p_id,'task_done');
 if task.channel='call' then insert into public.engajar_events(enrollment_id,event_key,kind) values(e.id,'call:'||p_id,'call_completed');if p_outcome in ('connected','responded','meeting','not_interested','opt_out') then insert into public.engajar_events(enrollment_id,event_key,kind) values(e.id,'call-connected:'||p_id,'call_connected');end if;end if;
 if p_outcome='meeting' then insert into public.engajar_events(enrollment_id,event_key,kind) values(e.id,'meeting:'||p_id,'meeting');end if;
 if p_outcome in ('not_interested','opt_out') then perform public.engajar_signal(e.id,null,'manual-optout:'||p_id,'opted_out');
 elsif p_outcome in ('connected','responded','meeting') then perform public.engajar_signal(e.id,null,'manual-response:'||p_id,'replied');
 elsif task.step_index is not null then
  if e.step_index+1>=jsonb_array_length(s.steps) then update public.engajar_enrollments set status='completed',step_index=e.step_index+1 where id=e.id;
  else update public.engajar_enrollments set status='queued',step_index=e.step_index+1,due_at=now()+make_interval(days=>greatest(1,(s.steps->(e.step_index+1)->>'delay_days')::int)) where id=e.id; end if;
 end if;
 return true;
end $$;
-- Stop uncompleted manual activities when a suppression or reply ends the contact's workflow.
create function public.engajar_cancel_tasks() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status in ('replied','bounced','opted_out') and old.status is distinct from new.status then
 update public.engajar_tasks set status='cancelled' where enrollment_id=new.id and status='pending'; end if;
 return new;
end $$;
create trigger engajar_cancel_tasks_on_stop after update of status on public.engajar_enrollments for each row execute function public.engajar_cancel_tasks();
-- Delivery health tripwire: any complaint or >=2 bounces in 7 days at >=5% of accepted sends.
create function public.engajar_health_tripwire() returns trigger language plpgsql security invoker set search_path='' as $$
declare m uuid; b int; sent int;
begin
 if new.kind not in ('bounced','complaint') or new.attempt_id is null then return new; end if;
 select mailbox_id into m from public.engajar_attempts where id=new.attempt_id;
 if m is null then return new; end if;
 select count(distinct v.attempt_id) into b from public.engajar_events v join public.engajar_attempts a on a.id=v.attempt_id where a.mailbox_id=m and v.kind='bounced' and v.created_at>=now()-interval '7 days';
 select count(*) into sent from public.engajar_attempts where mailbox_id=m and status='accepted' and created_at>=now()-interval '7 days';
 if new.kind='complaint' or (b>=2 and b*100>=greatest(1,sent)*5) then
 update public.engajar_mailboxes set enabled=false,health_reason=case when new.kind='complaint' then 'Reclamação recebida; revisar reputação' else 'Bounces acima do limite de proteção' end,health_blocked_at=now() where id=m; end if;
 return new;
end $$;
create trigger engajar_delivery_tripwire after insert on public.engajar_events for each row execute function public.engajar_health_tripwire();
create function public.engajar_capacity() returns jsonb language sql stable security invoker set search_path='' as $$
 with bounds as(select date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' as day_start),
 boxes as(select m.id,m.sender,m.enabled,m.daily_limit,public.engajar_effective_limit(m.daily_limit,m.ramp_started_at) ramp_limit,m.ramp_started_at,m.health_reason,m.verified_at,m.inbound_verified_at,
 (select count(*) from public.engajar_attempts a,bounds where a.mailbox_id=m.id and a.created_at>=bounds.day_start) today,
 (select count(*) from public.engajar_attempts a where a.mailbox_id=m.id and a.status='accepted' and a.created_at>=now()-interval '7 days') sent_7d,
 (select count(distinct e.attempt_id) from public.engajar_events e join public.engajar_attempts a on a.id=e.attempt_id where a.mailbox_id=m.id and e.kind='bounced' and e.created_at>=now()-interval '7 days') bounces_7d,
 (select count(distinct e.attempt_id) from public.engajar_events e join public.engajar_attempts a on a.id=e.attempt_id where a.mailbox_id=m.id and e.kind='complaint' and e.created_at>=now()-interval '7 days') complaints_7d
 from public.engajar_mailboxes m)
 select jsonb_build_object('mailboxes',coalesce((select jsonb_agg(to_jsonb(boxes)) from boxes),'[]'::jsonb),'attempts_today',(select count(*) from public.engajar_attempts,bounds where created_at>=day_start),'global_limit',30,'pending_tasks',(select count(*) from public.engajar_tasks where status='pending'),'overdue_tasks',(select count(*) from public.engajar_tasks where status='pending' and due_at<now()),'queued',(select count(*) from public.engajar_enrollments where status='queued'))
$$;
create function public.engajar_ab_metrics() returns table(sequence_id uuid,step_index int,variant text,sent bigint,delivered bigint,opened bigint,clicked bigint,bounced bigint,replied bigint) language sql stable security invoker set search_path='' as $$
 select e.sequence_id,a.step_index,a.variant,count(distinct a.id) filter(where a.status='accepted'),count(distinct a.id) filter(where v.kind='delivered'),count(distinct a.id) filter(where v.kind='opened'),count(distinct a.id) filter(where v.kind='clicked'),count(distinct a.id) filter(where v.kind='bounced'),count(distinct a.id) filter(where v.kind='replied')
 from public.engajar_attempts a join public.engajar_enrollments e on e.id=a.enrollment_id left join public.engajar_events v on v.attempt_id=a.id group by e.sequence_id,a.step_index,a.variant
$$;
revoke all on function public.engajar_effective_limit(int,timestamptz),public.engajar_sequence_eligible(jsonb,text[],text,text),public.engajar_complete_task(uuid,text,text,int),public.engajar_cancel_tasks(),public.engajar_health_tripwire(),public.engajar_capacity(),public.engajar_ab_metrics() from public,anon,authenticated;
grant execute on function public.engajar_effective_limit(int,timestamptz),public.engajar_sequence_eligible(jsonb,text[],text,text),public.engajar_complete_task(uuid,text,text,int),public.engajar_cancel_tasks(),public.engajar_health_tripwire(),public.engajar_capacity(),public.engajar_ab_metrics() to service_role;
create function public.engajar_create_task(p_enrollment uuid,p_channel text,p_instruction text,p_due timestamptz,p_priority text) returns uuid language plpgsql security invoker set search_path='' as $$
declare e public.engajar_enrollments%rowtype;tid uuid;
begin
 perform pg_advisory_xact_lock(641234980);
 if not public.engajar_owner_current() or p_channel not in ('manual_email','call','whatsapp','linkedin','task') or p_priority not in ('normal','high') or length(p_instruction) not between 1 and 2000 then return null; end if;
 select * into e from public.engajar_enrollments where id=p_enrollment for update;
 if not found or e.status in ('replied','bounced','opted_out','review') or exists(select 1 from public.engajar_suppression where email=e.email) or not public.engajar_sequence_eligible(jsonb_build_array(jsonb_build_object('channel',p_channel)),e.channels,e.phone,e.linkedin) then return null; end if;
 insert into public.engajar_tasks(enrollment_id,channel,instruction,due_at,priority) values(e.id,p_channel,p_instruction,p_due,p_priority) returning id into tid;
 insert into public.engajar_events(enrollment_id,event_key,kind) values(e.id,'task-created:'||tid,'task_created');
 return tid;
end $$;
create table public.engajar_ai_usage(day date primary key,hits int not null check(hits between 1 and 3));
alter table public.engajar_ai_usage enable row level security;
revoke all on public.engajar_ai_usage from public,anon,authenticated;
grant select,insert,update on public.engajar_ai_usage to service_role;
create function public.engajar_reserve_ai() returns boolean language plpgsql security invoker set search_path='' as $$
declare n int;
begin
 if not public.engajar_owner_current() then return false; end if;
 insert into public.engajar_ai_usage(day,hits) values((now() at time zone 'America/Sao_Paulo')::date,1) on conflict(day) do update set hits=engajar_ai_usage.hits+1 where engajar_ai_usage.hits<3 returning hits into n;
 return n is not null;
end $$;
revoke all on function public.engajar_create_task(uuid,text,text,timestamptz,text),public.engajar_reserve_ai() from public,anon,authenticated;
grant execute on function public.engajar_create_task(uuid,text,text,timestamptz,text),public.engajar_reserve_ai() to service_role;
create table public.engajar_ai_settings(singleton boolean primary key default true check(singleton),model text not null check(model ~ '^gemini-[a-z0-9.-]{1,55}$'),enabled boolean not null default false,updated_at timestamptz not null default now());
alter table public.engajar_ai_settings enable row level security;
revoke all on public.engajar_ai_settings from public,anon,authenticated;
grant select,insert,update on public.engajar_ai_settings to service_role;
