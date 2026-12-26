-- No record is replaced, merged, reassigned or deleted. This idempotent index protects
-- only explicit same-jurisdiction fiscal documents with recognized CPF/CNPJ/NIF shape.
-- Formatting is ignored; other countries, missing/ambiguous identifiers and placeholders
-- remain subject to human review. Country aliases cannot bypass the tenant-scoped key.
CREATE UNIQUE INDEX IF NOT EXISTS clients_declared_tax_identity_uq
ON public.clients (
  tenant_id,
  (CASE WHEN lower(btrim(address->>'country')) IN ('brasil','brazil','br') THEN 'BR'
        WHEN lower(btrim(address->>'country')) IN ('portugal','pt') THEN 'PT' END),
  (regexp_replace(btrim(tax_id),'[^0-9]','','g'))
)
WHERE btrim(tax_id) ~ '^[0-9./ -]+$'
  AND regexp_replace(btrim(tax_id),'[^0-9]','','g') !~ '^([0-9])\1+$'
  AND (
    (lower(btrim(address->>'country')) IN ('brasil','brazil','br') AND length(regexp_replace(btrim(tax_id),'[^0-9]','','g')) IN (11,14))
    OR (lower(btrim(address->>'country')) IN ('portugal','pt') AND length(regexp_replace(btrim(tax_id),'[^0-9]','','g'))=9)
  );
COMMENT ON INDEX public.clients_declared_tax_identity_uq IS 'Unique declared fiscal document within the same tenant and supported jurisdiction; no automatic name or email matching.';
