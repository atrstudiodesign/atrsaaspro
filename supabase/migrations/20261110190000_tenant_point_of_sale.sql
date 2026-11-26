
create table public.pos_registers(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),actor_id uuid not null,opened_at timestamptz not null default now(),closed_at timestamptz,opening numeric(12,2) not null check(opening>=0),counted numeric(12,2),expected numeric(12,2));
create unique index pos_one_open_register on public.pos_registers(tenant_id) where closed_at is null;
create table public.pos_sales(id uuid primary key,tenant_id uuid not null references public.tenants(id),register_id uuid not null references public.pos_registers(id),actor_id uuid not null,client_id uuid references public.clients(id),items jsonb not null,payments jsonb not null,discount numeric(12,2) not null,total numeric(12,2) not null,status text not null default 'completed',finance_id uuid references public.finance(id),created_at timestamptz not null default now(),cancel_reason text);
create table public.pos_cash_events(id uuid primary key,tenant_id uuid not null references public.tenants(id),register_id uuid not null references public.pos_registers(id),actor_id uuid not null,amount numeric(12,2) not null,reason text not null,created_at timestamptz not null default now());
alter table public.pos_registers enable row level security;
alter table public.pos_sales enable row level security;
alter table public.pos_cash_events enable row level security;
create policy pos_register_read on public.pos_registers for select to authenticated using(tenant_id=public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.read'));
create policy pos_sale_read on public.pos_sales for select to authenticated using(tenant_id=public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.read'));
create policy pos_cash_read on public.pos_cash_events for select to authenticated using(tenant_id=public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.read'));
revoke all on public.pos_registers,public.pos_sales,public.pos_cash_events from anon,authenticated;
grant select on public.pos_registers,public.pos_sales,public.pos_cash_events to authenticated;
create or replace function public.pos_execute(operation text,payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public as $$
declare tid uuid:=public.current_tenant_id(); aid uuid:=auth.uid(); reg public.pos_registers; prod public.products; svc public.service_catalog; item jsonb; payment jsonb; lines jsonb:='[]'; subtotal numeric:=0; total numeric; paid numeric:=0; disc numeric:=0; qty numeric; saleid uuid; finid uuid; sale public.pos_sales; expected_cash numeric; enabled boolean; target uuid; is_owner boolean;
begin
select exists(select 1 from public.profiles where id=aid and is_super_admin and lower(email)='tramposshop@gmail.com') into is_owner;
if operation='configure' then
 if not is_owner then raise exception 'Acesso exclusivo do Super Admin' using errcode='42501'; end if;
 target:=(payload->>'tenant_id')::uuid;
 update public.tenants set settings=jsonb_set(coalesce(settings,'{}'),'{pos_enabled}',to_jsonb((payload->>'enabled')::boolean),true) where id=target;
 if not found then raise exception 'Empresa inexistente'; end if;
 insert into public.audit_logs(tenant_id,actor_id,action,entity_type,entity_id,metadata) values(target,aid,'pos.configure','tenant',target::text,payload);
 return jsonb_build_object('ok',true);
end if;
if aid is null or not public.tenant_has_permission(tid,'inventory.read') then raise exception 'Sem acesso ao balcão' using errcode='42501'; end if;
select coalesce((settings->>'pos_enabled')::boolean,false) into enabled from public.tenants where id=tid;
if not coalesce(enabled,false) then raise exception 'Balcão desabilitado para esta empresa' using errcode='42501'; end if;
if operation='overview' then return jsonb_build_object('register',(select to_jsonb(r) from public.pos_registers r where tenant_id=tid and closed_at is null),'sales',(select coalesce(jsonb_agg(s),'[]') from (select * from public.pos_sales where tenant_id=tid order by created_at desc limit 50)s)); end if;
if not public.tenant_has_permission(tid,'inventory.write') or not public.tenant_has_permission(tid,'finance.write') then raise exception 'Exige permissão de estoque e financeiro' using errcode='42501'; end if;
perform 1 from public.tenants where id=tid for update;
select * into reg from public.pos_registers where tenant_id=tid and closed_at is null for update;
if operation='open' then
 if reg.id is not null then return to_jsonb(reg); end if;
 insert into public.pos_registers(tenant_id,actor_id,opening) values(tid,aid,(payload->>'amount')::numeric) returning * into reg;
elsif operation='sale' then
 saleid:=(payload->>'id')::uuid;
 select * into sale from public.pos_sales where id=saleid;
 if found then if sale.tenant_id<>tid then raise exception 'Identificador indisponível'; end if; return to_jsonb(sale); end if;
 if reg.id is null then raise exception 'Abra o caixa'; end if;
 if coalesce(jsonb_typeof(payload->'items'),'')<>'array' or jsonb_array_length(payload->'items')=0 then raise exception 'Carrinho vazio'; end if;
 if payload->>'client_id' is not null and not exists(select 1 from public.clients where id=(payload->>'client_id')::uuid and tenant_id=tid) then raise exception 'Cliente inválido'; end if;
 for item in select value from jsonb_array_elements(payload->'items') order by value->>'id' loop
  qty:=(item->>'quantity')::numeric;
  if qty is null or qty<=0 or qty>100000 then raise exception 'Quantidade inválida'; end if;
  if item->>'kind'='service' then
    select * into svc from public.service_catalog where id=(item->>'id')::uuid and tenant_id=tid and active;
    if not found or svc.base_price<0 then raise exception 'Serviço indisponível'; end if;
    subtotal:=subtotal+round(svc.base_price*qty,2);
    lines:=lines||jsonb_build_array(jsonb_build_object('id',svc.id,'kind','service','name',svc.name,'quantity',qty,'price',svc.base_price));
    continue;
  end if;
  select * into prod from public.products where id=(item->>'id')::uuid and tenant_id=tid for update;
  if not found or prod.stock<qty or prod.price<0 then raise exception 'Produto indisponível ou estoque insuficiente'; end if;
  update public.products set stock=stock-qty where id=prod.id;
  subtotal:=subtotal+round(prod.price*qty,2);
  lines:=lines||jsonb_build_array(jsonb_build_object('id',prod.id,'name',prod.name,'quantity',qty,'price',prod.price));
 end loop;
 disc:=coalesce((payload->>'discount')::numeric,0);total:=subtotal-disc;
 if disc<0 or total<=0 then raise exception 'Desconto ou total inválido'; end if;
 if coalesce(jsonb_typeof(payload->'payments'),'')<>'array' or jsonb_array_length(payload->'payments')=0 then raise exception 'Informe pagamento'; end if;
 for payment in select value from jsonb_array_elements(payload->'payments') loop
  if coalesce(payment->>'method','') not in ('cash','pix','card') or coalesce((payment->>'amount')::numeric,0)<=0 then raise exception 'Pagamento inválido'; end if;
  paid:=paid+(payment->>'amount')::numeric;
 end loop;
 if round(paid,2)<>round(total,2) then raise exception 'Pagamentos devem corresponder ao total'; end if;
 insert into public.finance(tenant_id,description,kind,amount,due_date,status,category,client_id) values(tid,'Balcão '||saleid,'receber',total,current_date,'pendente','Balcão',(payload->>'client_id')::uuid) returning id into finid;
 insert into public.pos_sales(id,tenant_id,register_id,actor_id,client_id,items,payments,discount,total,finance_id) values(saleid,tid,reg.id,aid,(payload->>'client_id')::uuid,lines,payload->'payments',disc,total,finid) returning * into sale;
elsif operation='cancel' then
 select * into sale from public.pos_sales where id=(payload->>'id')::uuid and tenant_id=tid for update;
 if not found then raise exception 'Venda não encontrada'; end if;
 if sale.status='cancelled' then return to_jsonb(sale); end if;
 if reg.id is null or reg.id<>sale.register_id then raise exception 'Cancelamento exige o caixa original aberto'; end if;
 if length(trim(coalesce(payload->>'reason','')))<5 then raise exception 'Informe motivo'; end if;
 for item in select value from jsonb_array_elements(sale.items) order by value->>'id' loop
 if coalesce(item->>'kind','product')<>'service' then update public.products set stock=stock+(item->>'quantity')::numeric where id=(item->>'id')::uuid and tenant_id=tid; end if;
 end loop;
 update public.finance set amount=0,description=description||' — CANCELADA' where id=sale.finance_id and tenant_id=tid;
 update public.pos_sales set status='cancelled',cancel_reason=payload->>'reason' where id=sale.id returning * into sale;
elsif operation='cash' then
 if reg.id is null then raise exception 'Abra o caixa'; end if;
 if (payload->>'amount')::numeric=0 or length(trim(coalesce(payload->>'reason','')))<5 then raise exception 'Valor ou motivo inválido'; end if;
 insert into public.pos_cash_events(id,tenant_id,register_id,actor_id,amount,reason) values((payload->>'id')::uuid,tid,reg.id,aid,(payload->>'amount')::numeric,payload->>'reason') on conflict(id) do nothing;
elsif operation='close' then
 if reg.id is null then raise exception 'Caixa fechado'; end if;
 select reg.opening+coalesce((select sum((p->>'amount')::numeric) from public.pos_sales s cross join lateral jsonb_array_elements(s.payments)p where s.register_id=reg.id and s.status='completed' and p->>'method'='cash'),0)+coalesce((select sum(amount) from public.pos_cash_events where register_id=reg.id),0) into expected_cash;
 if (payload->>'amount') is null or (payload->>'amount')::numeric<0 then raise exception 'Valor inválido'; end if;
 update public.pos_registers set closed_at=now(),counted=(payload->>'amount')::numeric,expected=expected_cash where id=reg.id returning * into reg;
else raise exception 'Operação inválida';
end if;
insert into public.audit_logs(tenant_id,actor_id,action,entity_type,entity_id,metadata) values(tid,aid,'pos.'||operation,'pos',coalesce(sale.id,reg.id)::text,jsonb_build_object('sale_id',sale.id,'register_id',reg.id,'reason',payload->>'reason'));
if sale.id is not null then return to_jsonb(sale); elsif reg.id is not null then return to_jsonb(reg); else return jsonb_build_object('ok',true); end if;
end; $$;
revoke all on function public.pos_execute(text,jsonb) from public,anon;
grant execute on function public.pos_execute(text,jsonb) to authenticated;
