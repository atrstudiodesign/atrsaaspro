-- Synchronize the production hotfix for generated proposal_items.total.
-- Preserve existing function signatures, permissions, and tenant checks.
DO $fix$
DECLARE
  fn record;
  original_sql text;
  patched_sql text;
BEGIN
  FOR fn IN
    SELECT p.oid, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('create_structured_proposal', 'update_commercial_proposal')
  LOOP
    original_sql := pg_get_functiondef(fn.oid);
    patched_sql := replace(original_sql,
      'quantity,unit_price,total,sort_order)',
      'quantity,unit_price,sort_order)');
    patched_sql := replace(patched_sql,
      'v_qty,v_price,v_total,coalesce(',
      'v_qty,v_price,coalesce(');
    IF patched_sql <> original_sql THEN
      EXECUTE patched_sql;
    END IF;
  END LOOP;
END
$fix$;
