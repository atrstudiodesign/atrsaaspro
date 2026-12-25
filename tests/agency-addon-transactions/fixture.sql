-- Test fixture only. Never apply to a deployed application database.
create schema addon_sandbox;
revoke all on schema addon_sandbox from public;
create table addon_sandbox.company (
 id text primary key
);
create table addon_sandbox.purchase (
 id text primary key,
 tenant_id text not null references addon_sandbox.company,
 provider_account text not null,
 environment text not null check (environment in ('sandbox','production')),
 payment_id text not null,
 period tstzrange not null check (
   not isempty(period) and lower_inc(period) and not upper_inc(period)
   and not lower_inf(period) and not upper_inf(period)),
 state text not null default 'pending' check (state in ('pending','settled','revoked')),
 version bigint not null default 0,
 unique (provider_account, environment, payment_id)
);
create table addon_sandbox.event_done (
 provider_account text not null,
 environment text not null,
 event_id text not null,
 order_id text not null references addon_sandbox.purchase,
 primary key (provider_account,environment,event_id)
);
create table addon_sandbox.grant_projection (
 tenant_id text not null references addon_sandbox.company,
 source text not null check (source in ('manual','addon')),
 period tstzrange not null,
 primary key (tenant_id, source)
);
create table addon_sandbox.transition_log (
 order_id text not null references addon_sandbox.purchase,
 version bigint not null,
 state text not null,
 primary key (order_id, version)
);

-- Requires trusted, normalized provider verification output. Worker reads the
-- current version before retrieving provider state and retries with a fresh
-- retrieval (not a stale payload) after a conflict. This is NOT the HTTP inbox.
create function addon_sandbox.apply_verified(
 p_order text, p_account text, p_environment text, p_payment text,
 p_event text, p_expected_version bigint, p_decision text, p_clock timestamptz
) returns text language plpgsql set search_path = '' as $$
declare
 p addon_sandbox.purchase%rowtype;
 work_tenant text;
 logged_order text;
 projected tstzrange;
begin
 if p_clock is null or p_expected_version is null or p_expected_version < 0
 or p_event is null or p_event = '' or length(p_event) > 128
 or p_decision is null or p_decision not in ('settled', 'revoked', 'hold')
 then return 'invalid'; end if;

 select tenant_id into work_tenant from addon_sandbox.purchase
 where id=p_order and provider_account=p_account and environment=p_environment and payment_id=p_payment;
 if not found then return 'unlinked'; end if;
 -- Serialize across ALL purchases for this company, not just one payment.
 perform 1 from addon_sandbox.company where id=work_tenant for update;
 select * into strict p from addon_sandbox.purchase where id=p_order for update;
 if p.tenant_id is distinct from work_tenant or p.provider_account is distinct from p_account
 or p.environment is distinct from p_environment or p.payment_id is distinct from p_payment
 then return 'unlinked'; end if;
 select order_id into logged_order from addon_sandbox.event_done
 where provider_account=p_account and environment=p_environment and event_id=p_event;
 if found then return case when logged_order=p_order then 'duplicate' else 'event-mismatch' end; end if;
 if p.version <> p_expected_version then return 'conflict'; end if;
 insert into addon_sandbox.event_done values(p_account,p_environment,p_event,p_order)
 on conflict do nothing;
 if not found then
   -- Another company may hold a different company lock for this event.
   select order_id into logged_order from addon_sandbox.event_done
   where provider_account=p_account and environment=p_environment and event_id=p_event;
   return case when logged_order=p_order then 'duplicate' else 'event-mismatch' end;
 end if;

 -- Every accepted fresh read advances the version, even hold/no change.
 -- A hold does not extend or erase an earlier settlement. Actual refunds
 -- and disputes must map to revoked in the trusted adapter.
 update addon_sandbox.purchase set version=version+1,
 state=case when p_decision='hold' then state else p_decision end where id=p_order returning * into p;
 insert into addon_sandbox.transition_log values(p_order,p.version,p.state);

 -- Expand the continuous set containing now; do not bridge an unpaid gap.
 -- Scheduled re-projection is still required when future paid intervals
 -- start after a gap, even without a new webhook.
 select x into projected
 from unnest((select range_agg(period) from addon_sandbox.purchase
   where tenant_id=work_tenant and state='settled')) as x
 where x @> p_clock;
 if projected is null then
   delete from addon_sandbox.grant_projection where tenant_id=work_tenant and source='addon';
 else
   insert into addon_sandbox.grant_projection values(work_tenant,'addon',projected)
   on conflict (tenant_id,source) do update set period=excluded.period;
 end if;
 return 'applied';
end $$;
revoke all on function addon_sandbox.apply_verified(text,text,text,text,text,bigint,text,timestamptz) from public;
