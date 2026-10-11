alter table public.tenant_memberships
  add constraint tenant_memberships_profile_id_fkey
  foreign key (user_id) references public.profiles(id) on delete cascade;

notify pgrst, 'reload schema';
