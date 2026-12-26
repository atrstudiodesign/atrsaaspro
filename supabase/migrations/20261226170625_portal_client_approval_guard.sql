-- Client approval stays transactional; no existing proposal, contract, payment or link is modified by this migration.
-- Only the authenticated Edge API's service role can invoke. A client identity and permissions are revalidated and locked inside the transaction.
CREATE OR REPLACE FUNCTION public.portal_approve_proposal_v1(
  p_actor_id uuid, p_tenant_id uuid, p_client_id uuid, p_proposal_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $function$
DECLARE
  prop public.proposals%ROWTYPE;
  opp public.opportunities%ROWTYPE;
  approved_time timestamptz;
BEGIN
  PERFORM 1 FROM public.tenant_memberships m
    WHERE m.tenant_id=p_tenant_id AND m.user_id=p_actor_id AND m.role='client' AND m.is_active
    FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT403', MESSAGE='Acesso do cliente não autorizado.'; END IF;
  PERFORM 1 FROM public.client_user_links l JOIN public.clients c ON c.id=l.client_id AND c.tenant_id=l.tenant_id
    WHERE l.tenant_id=p_tenant_id AND l.client_id=p_client_id AND l.user_id=p_actor_id AND l.is_active
      AND l.permissions->'portal.proposals.read'='true'::jsonb
      AND l.permissions->'portal.proposals.approve'='true'::jsonb
    FOR SHARE OF l,c;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT403', MESSAGE='Vínculo de cliente não autorizado.'; END IF;

  SELECT * INTO prop FROM public.proposals
    WHERE id=p_proposal_id AND tenant_id=p_tenant_id AND client_id=p_client_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT404', MESSAGE='Proposta não encontrada.'; END IF;
  IF prop.archived_at IS NOT NULL OR prop.signed_at IS NOT NULL OR prop.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Este documento já foi encerrado ou formalizado.';
  END IF;
  IF prop.status='approved' THEN
    RETURN jsonb_build_object('ok',true,'proposal_id',prop.id,'status','approved','approved_at',prop.approved_at,'already_approved',true);
  END IF;
  IF prop.status NOT IN ('sent','viewed') OR prop.approved_at IS NOT NULL OR
     (prop.valid_until IS NOT NULL AND prop.valid_until < (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date) THEN
    RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Esta proposta não está disponível para aprovação.';
  END IF;
  IF prop.opportunity_id IS NOT NULL THEN
    SELECT * INTO opp FROM public.opportunities
      WHERE id=prop.opportunity_id AND tenant_id=p_tenant_id AND client_id=p_client_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Vínculo da oportunidade requer revisão administrativa.'; END IF;
    IF opp.project_id IS NOT NULL THEN
      PERFORM 1 FROM public.projects WHERE id=opp.project_id AND tenant_id=p_tenant_id AND client_id=p_client_id FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Vínculo do projeto requer revisão administrativa.'; END IF;
    END IF;
  END IF;

  -- The existing AFTER UPDATE trigger proposal_approved_continue_flow converts the opportunity in this transaction.
  -- Do not call the conversion RPC a second time, or expose its internal project/finance output to the client.
  approved_time:=clock_timestamp();
  UPDATE public.proposals SET status='approved',approved_at=approved_time
    WHERE id=prop.id AND tenant_id=p_tenant_id AND client_id=p_client_id;
  INSERT INTO public.audit_logs(tenant_id,actor_id,action,entity_type,entity_id,metadata)
    VALUES(p_tenant_id,p_actor_id,'portal.proposal.approve','proposal',prop.id::text,
      jsonb_build_object('client_id',p_client_id,'approved_at',approved_time,'source','client_portal'));
  RETURN jsonb_build_object('ok',true,'proposal_id',prop.id,'status','approved','approved_at',approved_time,'already_approved',false);
END;
$function$;
REVOKE ALL ON FUNCTION public.portal_approve_proposal_v1(uuid,uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_approve_proposal_v1(uuid,uuid,uuid,uuid) TO service_role;
COMMENT ON FUNCTION public.portal_approve_proposal_v1(uuid,uuid,uuid,uuid) IS 'Client-scoped transactional proposal approval via verified portal-api only; minimal receipt.';
