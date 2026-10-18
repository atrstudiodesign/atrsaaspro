-- Align user quotas with the published ATR SaaS Pro offer.
update public.subscription_plans set limits=jsonb_set(coalesce(limits,'{}'::jsonb),'{users}',to_jsonb(case code when 'starter' then 2 when 'pro' then 5 when 'business' then 10 end),true) where code in ('starter','pro','business');
