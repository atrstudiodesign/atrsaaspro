do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.tenant_memberships'::regclass
      and conname = 'tenant_memberships_user_id_profiles_fkey'
  ) then
    alter table public.tenant_memberships
      add constraint tenant_memberships_user_id_profiles_fkey
      foreign key (user_id) references public.profiles(id)
      on delete cascade
      not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from public.tenant_memberships m
    left join public.profiles p on p.id = m.user_id
    where p.id is null
  ) then
    alter table public.tenant_memberships validate constraint tenant_memberships_user_id_profiles_fkey;
  end if;
end $$;

notify pgrst, 'reload schema';
