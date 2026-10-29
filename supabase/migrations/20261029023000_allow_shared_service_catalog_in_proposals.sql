-- Allow shared (tenant_id NULL) catalog services in draft proposals,
-- while keeping private services limited to the current tenant.
-- Uses existing function definitions to preserve signatures, grants and business logic.
DO $migration$
DECLARE fname text; source text; old_fragment text; new_fragment text;
BEGIN
 FOR fname IN SELECT unnest(ARRAY['create_structured_proposal','update_commercial_proposal']) LOOP
  SELECT pg_get_functiondef(p.oid) INTO source
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname=fname LIMIT 1;
  IF source IS NULL THEN RAISE EXCEPTION 'Missing function %',fname; END IF;
  IF fname='create_structured_proposal' THEN
   old_fragment:='from public.service_catalog where id=v_service_id and tenant_id=v_tenant';
   new_fragment:='from public.service_catalog where id=v_service_id and (tenant_id=v_tenant or tenant_id is null)';
  ELSE
   old_fragment:='from public.service_catalog where id=(v_item->>''service_id'')::uuid and tenant_id=tid';
   new_fragment:='from public.service_catalog where id=(v_item->>''service_id'')::uuid and (tenant_id=tid or tenant_id is null)';
  END IF;
  IF position(new_fragment IN source)>0 THEN CONTINUE; END IF;
  IF position(old_fragment IN source)=0 THEN RAISE EXCEPTION 'Service ownership check changed unexpectedly in %',fname; END IF;
  EXECUTE replace(source,old_fragment,new_fragment);
 END LOOP;
END $migration$;
