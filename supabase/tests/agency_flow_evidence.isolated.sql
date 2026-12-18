\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.proposals(id int,tenant_id uuid,opportunity_id int,archived_at timestamptz,created_at timestamptz);
create table public.opportunities(id int,tenant_id uuid);
create table public.commercial_contracts(id int,tenant_id uuid,proposal_id int,archived_at timestamptz,signed_at timestamptz,status text);
create table public.projects(id int,tenant_id uuid,opportunity_id int);
create table public.finance(id int,tenant_id uuid,project_id int,kind text,status text,asaas_status text,asaas_synced_at timestamptz,asaas_payment_id text, amount numeric not null default 100);
\ir ../migrations/20261218184800_agency_flow_evidence.sql
\set own '00000000-0000-4000-8000-00000000000a'
\set foreign '00000000-0000-4000-8000-00000000000b'
insert into proposals values (1,:'own',10,null,now()),(2,:'own',99,null,now()),(3,:'own',33,null,now()-interval '100 days'),(4,:'foreign',40,null,now()),(5,:'own',20,null,now());
insert into opportunities values (10,:'own'),(99,:'foreign'),(33,:'own'),(40,:'foreign'),(20,:'own');
insert into commercial_contracts values (1,:'own',1,null,now(),'signed'),(2,:'foreign',2,null,now(),'signed'),(3,:'own',3,null,now(),'signed'),(4,:'foreign',4,null,now(),'signed'),(5,:'own',5,null,now(),'signed'),(6,:'own',5,null,now(),'signed');
insert into projects values (10,:'own',10),(33,:'own',33),(40,:'foreign',40),(20,:'own',20);
insert into finance(id,tenant_id,project_id,kind,status,asaas_status,asaas_synced_at,asaas_payment_id) values
 (1,:'own',10,'receber','pago','RECEIVED',now(),'one'),
 (2,:'own',10,'receber','pago','CONFIRMED',now(),'not-clear'),
 (3,:'own',10,'receber','pago','REFUNDED',now(),'refunded'),
 (4,:'own',10,'receber','pago','RECEIVED',now(),'duplicate'),
 (5,:'own',10,'receber','pago','REFUNDED',now(),'duplicate'),
 (6,:'foreign',10,'receber','pago','RECEIVED',now(),'foreign'),
 (7,:'own',33,'receber','pago','RECEIVED',now(),'outside'),
 (8,:'own',20,'receber','pago','RECEIVED',now(),'ambiguous'),
 (9,:'own',10,'pagar','pago','RECEIVED',now(),'outgoing'),
 (10,:'own',10,'receber','pago',null,now(),'manual');
do $$
begin
 if has_function_privilege('anon','public.agency_flow_evidence_v1(uuid,boolean)','execute')
 or has_function_privilege('authenticated','public.agency_flow_evidence_v1(uuid,boolean)','execute') then raise exception 'public access'; end if;
end $$;
set local role service_role;
do $$
declare a uuid:='00000000-0000-4000-8000-00000000000a'; data jsonb;
begin
 data:=public.agency_flow_evidence_v1(a,true);
 if data<>jsonb_build_object('window_days',90,'count_proposals',3,'count_linked_proposals',2,'count_signed_contracts',3,'receipt_access',true,'count_receipts',1) then raise exception 'incorrect receipt proof %',data; end if;
 data:=public.agency_flow_evidence_v1(a,false);
 if data->>'count_receipts' is not null or data->>'receipt_access'<>'false' then raise exception 'finance permission leak'; end if;
end $$;
rollback;
