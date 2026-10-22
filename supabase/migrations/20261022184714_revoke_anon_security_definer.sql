revoke execute on function public.enforce_subscription_user_limit() from anon;
revoke execute on function public.is_super_admin(uuid) from anon;

grant execute on function public.enforce_subscription_user_limit() to authenticated;
grant execute on function public.is_super_admin(uuid) to authenticated;

comment on function public.enforce_subscription_user_limit() is 'Trigger helper; not callable by anonymous users.';
comment on function public.is_super_admin(uuid) is 'Super-admin lookup restricted to authenticated users.';
