begin;

alter table public.profiles enable row level security;
alter table public.patients enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant select on public.profiles to authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.patients to authenticated;
grant usage, select on all sequences in schema public to authenticated;

drop policy if exists "profiles_select_own_or_staff" on public.profiles;
create policy "profiles_select_own_or_staff"
on public.profiles for select
to authenticated
using (id = auth.uid() or public.is_staff());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

drop policy if exists "patients_select_own" on public.patients;
create policy "patients_select_own"
on public.patients for select
to authenticated
using (
  profile_id = auth.uid()
  or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

drop policy if exists "patients_insert_own" on public.patients;
create policy "patients_insert_own"
on public.patients for insert
to authenticated
with check (profile_id = auth.uid());

drop policy if exists "patients_update_claim_by_email" on public.patients;
create policy "patients_update_claim_by_email"
on public.patients for update
to authenticated
using (
  profile_id = auth.uid()
  or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
)
with check (profile_id = auth.uid());

commit;
