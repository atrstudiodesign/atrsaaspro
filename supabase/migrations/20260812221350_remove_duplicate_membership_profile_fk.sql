alter table public.tenant_memberships
  drop constraint if exists tenant_memberships_user_id_profiles_fkey;

notify pgrst, 'reload schema';
