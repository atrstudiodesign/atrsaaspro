alter table public.whatsapp_accounts add column if not exists app_secret_ref text;
comment on column public.whatsapp_accounts.app_secret_ref is 'Vault reference for Meta App Secret used to verify X-Hub-Signature-256 webhook signatures.';
