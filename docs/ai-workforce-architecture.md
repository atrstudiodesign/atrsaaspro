# ATR AI Workforce — P0 architecture

Status: proposed foundation; no provider credentials, production activation or tenant data transfer authorized by this document.

## Ownership
ATR SaaS is the control plane and source of truth. CrewAI coordinates bounded teams in a separate worker runtime; Dify handles approved specialist workflows; n8n handles event integrations; LangSmith receives redacted telemetry only. Do not duplicate orchestration or automatically fall back to another provider after an ambiguous write.

## Initial teams
Director (delegation), commercial (lead qualification and proposal drafts), marketing (content drafts and analytics), engineering (read-only repository diagnostics and proposed patches), finance (reconciliation and billing drafts), auditor (evidence and quality gates). All initially disabled. No direct SQL generation or execution against production by the existing Dify SQL agent.

## Contract
Every job has server-derived tenant_id, actor_id, agent_id, execution_id, idempotency_key, deadline, budget, input classification, allowed tool identifiers and approval state. Worker verifies signed request, expiration and replay protection; server verifies signed callback and correlates execution. Store state transitions queued/running/awaiting_approval/succeeded/failed/cancelled. Never mark success without external evidence. Never trust model-generated tenant IDs or tool arguments without validation.

## Rollout gates
- Inventory current auth, tenant membership, module permissions, secrets and existing AI integrations.
- Add tenant-scoped registry, jobs, approvals, append-only events, budgets and kill switch using existing RLS patterns; test cross-tenant denial with real fixtures.
- Implement provider adapters with fixed endpoints, bounded timeouts, redacted errors and no credentials in frontend.
- Configure CrewAI worker and Dify app-specific credentials in protected environment settings; configure redacted LangSmith project and n8n signed webhooks.
- Build authenticated command center using existing UI conventions; show only real execution status, never simulated metrics.
- Test one read-only audit workflow end to end; then commercial drafts, marketing drafts and other workflows.
- Require approval for external messages, billing, campaign spend, production writes and deployment. Approval binds exact payload hash and expires; revocation and kill switch checked immediately before side effects.
- CI, preview, tenant isolation, signed callbacks, failure/replay tests, production smoke test and rollback plan before release.

## Configuration names (no values)
DIFY_API_KEY, CREWAI_API_TOKEN, CREWAI_DEPLOYMENT_URL, LANGSMITH_API_KEY, LANGSMITH_PROJECT, N8N_WEBHOOK_URL, ATR_WORKFORCE_WEBHOOK_SECRET. Validate provider-specific API contracts before enabling. Keep secrets server-side and scoped by environment. Do not transmit customer data to providers before privacy review.

## Evidence
Every release must link code diff, successful build/test logs, commit and deployment, plus actual authenticated smoke test. No merge until verified.
