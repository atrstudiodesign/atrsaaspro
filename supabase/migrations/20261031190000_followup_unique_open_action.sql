-- Prevent concurrent duplicate open follow-up actions for the same source within a tenant.
-- Completed actions remain as history and do not block new follow-ups.
CREATE UNIQUE INDEX IF NOT EXISTS uq_tasks_followup_open_source_action
ON public.tasks (tenant_id, (niche_data->>'source_type'), (niche_data->>'source_id'), (niche_data->>'action_kind'))
WHERE (niche_data->>'follow_up') = 'true'
  AND status <> 'done'
  AND nullif(niche_data->>'source_type','') IS NOT NULL
  AND nullif(niche_data->>'source_id','') IS NOT NULL
  AND nullif(niche_data->>'action_kind','') IS NOT NULL;
