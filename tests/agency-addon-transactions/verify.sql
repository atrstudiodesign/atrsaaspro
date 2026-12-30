\set ON_ERROR_STOP on
insert into addon_sandbox.company values ('tenant-A'),('tenant-B');
insert into addon_sandbox.purchase(id,tenant_id,provider_account,environment,payment_id,period) values
 ('a1','tenant-A','account','sandbox','pay-a1','[2026-12-18 00:00Z,2027-01-18 00:00Z)'),
 ('a2','tenant-A','account','sandbox','pay-a2','[2027-01-18 00:00Z,2027-02-18 00:00Z)'),
 ('a3','tenant-A','account','sandbox','pay-a3','[2027-03-18 00:00Z,2027-04-18 00:00Z)'),
 ('b1','tenant-B','account','sandbox','pay-b1','[2026-12-18 00:00Z,2027-01-18 00:00Z)');
insert into addon_sandbox.grant_projection values
 ('tenant-A','manual','[2026-12-18 00:00Z,2027-01-18 00:00Z)');

create role agency_fixture_browser;
grant usage on schema addon_sandbox to agency_fixture_browser;
do $$
declare v text; clock constant timestamptz:='2027-01-01 12:00Z';
begin
 if has_function_privilege('agency_fixture_browser','addon_sandbox.apply_verified(text,text,text,text,text,bigint,text,timestamptz)','EXECUTE')
 or has_table_privilege('agency_fixture_browser','addon_sandbox.purchase','INSERT,UPDATE,DELETE')
 then raise exception 'Unexpected browser write permission'; end if;
 v:=addon_sandbox.apply_verified('a1','account','production','pay-a1','wrong-env',0,'settled',clock);
 if v<>'unlinked' then raise exception 'Wrong environment: %',v; end if;
 v:=addon_sandbox.apply_verified('a1','account','sandbox','pay-a1','a1-hold',0,'hold',clock);
 if v<>'applied' or exists (select 1 from addon_sandbox.grant_projection where source='addon')
 then raise exception 'Hold granted access: %',v; end if;
 v:=addon_sandbox.apply_verified('a1','account','sandbox','pay-a1','a1-settled',1,'settled',clock);
 if v<>'applied' then raise exception 'Settlement failed: %',v; end if;
 v:=addon_sandbox.apply_verified('a1','account','sandbox','pay-a1','a1-settled',1,'settled',clock);
 if v<>'duplicate' then raise exception 'Replay advanced state: %',v; end if;
 v:=addon_sandbox.apply_verified('b1','account','sandbox','pay-b1','a1-settled',0,'settled',clock);
 if v<>'event-mismatch' then raise exception 'Event crossed company: %',v; end if;
 v:=addon_sandbox.apply_verified('b1','account','sandbox','pay-b1','b1-settled',0,'settled',clock);
 if v<>'applied' then raise exception 'Second company failed: %',v; end if;
 v:=addon_sandbox.apply_verified('a2','account','sandbox','pay-a2','a2-settled',0,'settled',clock);
 if v<>'applied' then raise exception 'Contiguous renewal failed: %',v; end if;
 v:=addon_sandbox.apply_verified('a3','account','sandbox','pay-a3','a3-settled',0,'settled',clock);
 if v<>'applied' then raise exception 'Future renewal failed: %',v; end if;
 if (select period from addon_sandbox.grant_projection where tenant_id='tenant-A' and source='addon')
    is distinct from '[2026-12-18 00:00Z,2027-02-18 00:00Z)'::tstzrange
 then raise exception 'Unpaid gap included or contiguous renewal lost'; end if;
 v:=addon_sandbox.apply_verified('a2','account','sandbox','pay-a2','a2-refund',1,'revoked',clock);
 if v<>'applied' then raise exception 'Refund failed: %',v; end if;
 v:=addon_sandbox.apply_verified('a2','account','sandbox','pay-a2','a2-stale',1,'settled',clock);
 if v<>'conflict' then raise exception 'Stale settlement reused: %',v; end if;
 if (select period from addon_sandbox.grant_projection where tenant_id='tenant-A' and source='addon')
    is distinct from '[2026-12-18 00:00Z,2027-01-18 00:00Z)'::tstzrange
 then raise exception 'Another paid cycle was removed'; end if;
end $$;

create function addon_sandbox.expected_failure() returns trigger language plpgsql as $$
 begin raise exception using errcode='P0002',message='synthetic projection failure'; end $$;
create trigger fixture_failure before delete on addon_sandbox.grant_projection
 for each row when (old.source='addon') execute function addon_sandbox.expected_failure();
do $$
declare clock constant timestamptz:='2027-01-01 12:00Z';
begin
 begin
  perform addon_sandbox.apply_verified('a1','account','sandbox','pay-a1','a1-rollback',2,'revoked',clock);
  raise exception 'Expected rollback did not happen';
 exception when sqlstate 'P0002' then null;
 end;
 if (select state from addon_sandbox.purchase where id='a1')<>'settled'
 or exists (select 1 from addon_sandbox.event_done where event_id='a1-rollback')
 or exists (select 1 from addon_sandbox.transition_log where order_id='a1' and version>2)
 then raise exception 'Rollback leaked event, state or log'; end if;
end $$;
drop trigger fixture_failure on addon_sandbox.grant_projection;

do $$
declare v text; clock constant timestamptz:='2027-01-01 12:00Z';
begin
 v:=addon_sandbox.apply_verified('a1','account','sandbox','pay-a1','a1-rollback',2,'revoked',clock);
 if v<>'applied' or exists(select 1 from addon_sandbox.grant_projection where tenant_id='tenant-A' and source='addon')
 then raise exception 'Refund retry failed: %',v; end if;
 if (select count(*) from addon_sandbox.grant_projection where
       (tenant_id='tenant-A' and source='manual') or (tenant_id='tenant-B' and source='addon'))<>2
 then raise exception 'Refund touched manual grant or second company'; end if;
end $$;
