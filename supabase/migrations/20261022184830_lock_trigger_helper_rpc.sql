revoke execute on function public.enforce_subscription_user_limit() from public, anon, authenticated;
revoke execute on function public.is_super_admin(uuid) from public, anon;
grant execute on function public.is_super_admin(uuid) to authenticated;

comment on function public.enforce_subscription_user_limit() is 'Internal trigger helper; direct RPC execution is disabled.';
comment on function public.is_super_admin(uuid) is 'Super-admin lookup restricted to authenticated users.';
