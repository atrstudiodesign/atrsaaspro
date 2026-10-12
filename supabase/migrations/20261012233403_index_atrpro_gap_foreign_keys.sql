create index if not exists seo_sites_client_idx on public.seo_sites(client_id);
create index if not exists marketing_daily_metrics_campaign_idx on public.marketing_daily_metrics(campaign_id);
create index if not exists authorized_emails_created_by_idx on public.authorized_emails(created_by);
create index if not exists integration_oauth_states_tenant_idx on public.integration_oauth_states(tenant_id);
create index if not exists integration_oauth_states_user_idx on public.integration_oauth_states(user_id);
