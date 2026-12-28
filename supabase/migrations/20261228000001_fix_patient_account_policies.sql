alter table public.patients enable row level security;

drop policy if exists "patients_select_own" on public.patients;
drop policy if exists "patients_update_own" on public.patients;
drop policy if exists "patients_insert_own" on public.patients;
drop policy if exists "patients_claim_by_email" on public.patients;
drop policy if exists "patients_update_claim_by_email" on public.patients;

create policy "patients_select_own"
on public.patients for select
to authenticated
using (
  profile_id = auth.uid()
  or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

create policy "patients_insert_own"
on public.patients for insert
to authenticated
with check (
  profile_id = auth.uid()
);

create policy "patients_update_claim_by_email"
on public.patients for update
to authenticated
using (
  profile_id = auth.uid()
  or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
)
with check (
  profile_id = auth.uid()
);
