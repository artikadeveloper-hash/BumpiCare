begin;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  profile_name text;
  profile_role text;
begin
  profile_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if profile_name is null then
    profile_name := nullif(btrim(coalesce(new.email, '')), '');
  end if;

  profile_role := lower(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'role', '')), ''));
  if profile_role not in ('ibu', 'bidan', 'admin') then
    profile_role := 'ibu';
  end if;

  insert into public.profiles(id, full_name, role)
  values (new.id, coalesce(profile_name, 'Pengguna'), profile_role::public.app_role)
  on conflict (id) do update
    set full_name = excluded.full_name,
        role = excluded.role,
        updated_at = timezone('utc', now());

  return new;
exception
  when others then
    raise warning 'Gagal membuat profil untuk auth user %: %', new.id, sqlerrm;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

commit;
