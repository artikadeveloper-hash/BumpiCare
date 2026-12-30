begin;

alter table public.patients
  add column if not exists height_cm numeric(5,2),
  add column if not exists birth_interval_months integer,
  add column if not exists blood_rhesus text;

alter table public.checkups
  add column if not exists request_datetime timestamptz,
  add column if not exists pregnancy_age_weeks integer,
  add column if not exists request_type text,
  add column if not exists request_date date,
  add column if not exists monitoring_date date,
  add column if not exists height_cm numeric(5,2),
  add column if not exists muac_cm numeric(4,2),
  add column if not exists temperature_c numeric(4,2),
  add column if not exists pulse_bpm integer,
  add column if not exists fundus_height_cm numeric(5,2),
  add column if not exists fetal_heart_rate_bpm integer,
  add column if not exists urine_protein text,
  add column if not exists urine_glucose text,
  add column if not exists blood_rhesus text,
  add column if not exists hiv_screening text,
  add column if not exists syphilis_screening text,
  add column if not exists hepatitis_b_screening text,
  add column if not exists malaria_screening text,
  add column if not exists tb_screening text,
  add column if not exists usg_note text,
  add column if not exists iron_folate_tablets integer,
  add column if not exists calcium_supplement text,
  add column if not exists immunization_status text,
  add column if not exists pmt_status text,
  add column if not exists mental_health_screening text,
  add column if not exists p4k_status text,
  add column if not exists emergency_trigger boolean not null default false;

alter table public.checkups drop constraint if exists checkups_pregnancy_age_weeks_check;
alter table public.checkups add constraint checkups_pregnancy_age_weeks_check
  check (pregnancy_age_weeks is null or pregnancy_age_weeks between 1 and 42);
alter table public.checkups drop constraint if exists checkups_fetal_heart_rate_check;
alter table public.checkups add constraint checkups_fetal_heart_rate_check
  check (fetal_heart_rate_bpm is null or fetal_heart_rate_bpm between 60 and 220);
alter table public.checkups drop constraint if exists checkups_muac_check;
alter table public.checkups add constraint checkups_muac_check
  check (muac_cm is null or muac_cm between 10 and 60);

grant select, insert, update, delete on public.patients to authenticated;
grant select, insert, update, delete on public.pregnancies to authenticated;
grant select, insert, update, delete on public.checkups to authenticated;
grant usage, select on all sequences in schema public to authenticated;

notify pgrst, 'reload schema';
commit;
