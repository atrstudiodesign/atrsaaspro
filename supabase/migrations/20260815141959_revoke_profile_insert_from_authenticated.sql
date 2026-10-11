revoke insert on table public.profiles from authenticated;
revoke update on table public.profiles from authenticated;
grant update(name) on table public.profiles to authenticated;
