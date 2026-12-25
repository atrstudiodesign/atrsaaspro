do $$
declare
 t constant uuid:='d400a7f3-caa7-49f8-821d-0ead9302612b';
 a jsonb; b jsonb; c jsonb; result jsonb; failed boolean:=false;
begin
 if has_function_privilege('anon','public.atr_site_lead_ingest(bigint,jsonb)','execute') or has_function_privilege('authenticated','public.atr_site_lead_ingest(bigint,jsonb)','execute') then raise exception 'public execute';end if;
 if has_table_privilege('authenticated','public.atr_site_lead_receipts','select') then raise exception 'public receipt access';end if;
 if (public.atr_site_lead_ingest(0,'[]')->>'status')<>'disabled' then raise exception 'unexpected activation';end if;
 update public.atr_site_lead_sync_state set enabled=true,activated_at=now()-interval '1 day' where tenant_id=t;
 a:=jsonb_build_object('id',1,'event_id','11111111-1111-4111-8111-111111111111','created_at',now()-interval '1 hour','status','new','name','New fixture','email','test@example.invalid','phone','11987654321','main_service','SEO');
 b:=jsonb_build_object('id',2,'event_id','22222222-2222-4222-8222-222222222222','created_at',now()-interval '1 hour','status','new','name','Existing fixture','email','existing@example.invalid','phone','11911111111');
 c:=jsonb_build_object('id',3,'event_id','33333333-3333-4333-8333-333333333333','created_at',now()-interval '1 hour','status','new','name','Conflicting fixture','email','different@example.invalid','phone','11911111111');
 result:=public.atr_site_lead_ingest(0,jsonb_build_array(a,b,c));
 if result->>'created'<>'1' or result->>'linked'<>'1' or result->>'review'<>'1' then raise exception 'bad outcomes %',result;end if;
 if (select count(*) from public.leads where tenant_id=t)<>2 then raise exception 'duplicate lead';end if;
 if (select count(*) from public.leads where tenant_id<>t)<>1 then raise exception 'tenant leak';end if;
 if (select notes from public.leads where email='existing@example.invalid')<>'preserve me' then raise exception 'manual changes overwritten';end if;
 if public.atr_site_lead_ingest(0,jsonb_build_array(a,b,c))->>'status'<>'conflict' then raise exception 'replay accepted';end if;
 begin
  perform public.atr_site_lead_ingest(3,jsonb_build_array(a||jsonb_build_object('id',4,'event_id','44444444-4444-4444-8444-444444444444'),jsonb_build_object('id',5)));
 exception when others then failed:=true; end;
 if not failed or (select cursor_id from public.atr_site_lead_sync_state where tenant_id=t)<>3 or (select count(*) from public.atr_site_lead_receipts)<>3 then raise exception 'partial transaction';end if;
 if public.atr_site_lead_ingest(3,'[]')->>'status'<>'success' then raise exception 'empty batch not acknowledged';end if;
end $$;
