begin;

alter table public.checkups
  add column if not exists request_type text,
  add column if not exists request_date date,
  add column if not exists monitoring_date date;

grant select, insert, update, delete on public.checkups to authenticated;

update public.profiles
set role = 'bidan'::public.app_role,
    updated_at = timezone('utc', now())
where id in (
  select id
  from auth.users
  where lower(coalesce(email, '')) = 'bidan@gmail.com'
);

notify pgrst, 'reload schema';

commit;
