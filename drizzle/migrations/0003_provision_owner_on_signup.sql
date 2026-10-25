create or replace function public.assign_owner_access()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- One-time provisioning: grant owner access to the designated owner email,
  -- only while the portal has no admin yet.
  if new.email = 'azizhere918@gmail.com'
     and not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
    insert into public.venue_admins (venue_id, user_id)
      select v.id, new.id from public.venues v on conflict do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_owner_signup on auth.users;
create trigger on_owner_signup
  after insert on auth.users
  for each row execute function public.assign_owner_access();