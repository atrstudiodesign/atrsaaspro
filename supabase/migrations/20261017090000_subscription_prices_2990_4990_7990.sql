-- ATR SaaS Pro monthly price catalog, preserving existing codes and subscriptions.
-- This migration does not alter authentication or grant elevated access.
update public.subscription_plans
set name=case code when 'starter' then 'Essencial' when 'pro' then 'Profissional' when 'business' then 'Completo' end,
    price_monthly=case code when 'starter' then 29.90 when 'pro' then 49.90 when 'business' then 79.90 end,
    active=true
where code in ('starter','pro','business');
