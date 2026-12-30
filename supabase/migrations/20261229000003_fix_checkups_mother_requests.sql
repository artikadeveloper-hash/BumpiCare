begin;

alter table public.checkups
  add column if not exists request_type text,
  add column if not exists request_date date,
  add column if not exists monitoring_date date;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.patients to authenticated;
grant select, insert, update, delete on public.pregnancies to authenticated;
grant select, insert, update, delete on public.checkups to authenticated;
grant usage, select on all sequences in schema public to authenticated;

drop policy if exists "pregnancies_select_own" on public.pregnancies;
create policy "pregnancies_select_own"
on public.pregnancies for select
to authenticated
using (
  exists (
    select 1 from public.patients
    where patients.id = pregnancies.patient_id
      and patients.profile_id = auth.uid()
  )
);

drop policy if exists "pregnancies_insert_own" on public.pregnancies;
create policy "pregnancies_insert_own"
on public.pregnancies for insert
to authenticated
with check (
  exists (
    select 1 from public.patients
    where patients.id = pregnancies.patient_id
      and patients.profile_id = auth.uid()
  )
);

drop policy if exists "pregnancies_update_own" on public.pregnancies;
create policy "pregnancies_update_own"
on public.pregnancies for update
to authenticated
using (
  exists (
    select 1 from public.patients
    where patients.id = pregnancies.patient_id
      and patients.profile_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.patients
    where patients.id = pregnancies.patient_id
      and patients.profile_id = auth.uid()
  )
);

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
