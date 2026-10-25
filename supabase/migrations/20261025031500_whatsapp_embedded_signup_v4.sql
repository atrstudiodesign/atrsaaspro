-- One WhatsApp Cloud API sender belongs to exactly one ATR SaaS tenant.
-- This also makes status/configuration reads deterministic.
create unique index if not exists whatsapp_accounts_tenant_unique
  on public.whatsapp_accounts (tenant_id);

create unique index if not exists whatsapp_accounts_phone_number_unique
  on public.whatsapp_accounts (phone_number_id);

comment on index public.whatsapp_accounts_tenant_unique is
  'One active WhatsApp Cloud API account per tenant.';

comment on index public.whatsapp_accounts_phone_number_unique is
  'Prevents one Meta phone number from being assigned to multiple tenants.';
