# MaternalCare Pro

Aplikasi pemantauan kehamilan dengan frontend statis, REST API, SQLite, dan konfigurasi Docker.

## Struktur folder

```text
frontend/       Tampilan, CSS, dan pemanggilan API
backend/        Route, controller, dan logika risiko
database/       Schema dan penyimpanan SQLite
supabase/       Migration schema PostgreSQL untuk Supabase
server/         Entry point Express
Dockerfile      Build image produksi
docker-compose.yml  Menjalankan aplikasi dan volume database
```

## Menjalankan secara lokal

```powershell
npm install
cp .env.example .env
npm start
```

Buka `http://localhost:3000`.

Login demo bidan:

- Email: `bidan@gmail.com`
- Password: `123456`

## Pengembangan

```powershell
npm run dev
```

Konfigurasi dapat diubah melalui environment variable:

- `PORT`
- `BIDAN_EMAIL`
- `BIDAN_PASSWORD`
- `DATABASE_PATH`

## Menjalankan dengan Docker

```powershell
docker compose up --build
```

Database disimpan pada Docker volume `maternalcare-data`, sehingga tidak hilang saat container dibuat ulang.

## Supabase

1. Buka project Supabase BumpiCare.
2. Masuk ke **SQL Editor**.
3. Jalankan file [supabase/migrations/20261219000000_initial_maternalcare.sql](supabase/migrations/20261219000000_initial_maternalcare.sql).
4. Jika akun baru sebelumnya gagal dibuat, jalankan juga [supabase/migrations/20261228000000_fix_auth_profile_trigger.sql](supabase/migrations/20261228000000_fix_auth_profile_trigger.sql) untuk memperbaiki trigger profil pengguna.
5. Untuk pendaftaran ibu hamil, jalankan [supabase/migrations/20261228000001_fix_patient_account_policies.sql](supabase/migrations/20261228000001_fix_patient_account_policies.sql) agar kebijakan RLS memperbolehkan akun mengklaim data pasien melalui email.

## Konfirmasi email akun ibu

Jika email konfirmasi tidak diterima:

1. Di Supabase Dashboard, buka **Authentication -> Email**.
2. Pastikan **Enable email confirmations** sesuai kebutuhan dan template email aktif.
3. Jika menggunakan SMTP kustom, periksa SMTP host, port, username, password, sender address, dan log pengiriman.
4. Periksa folder spam atau gunakan tombol **Kirim Ulang Email Konfirmasi** pada formulir pendaftaran.

Untuk lingkungan pengembangan lokal yang tidak membutuhkan konfirmasi email, nonaktifkan **Enable email confirmations**. Untuk produksi, sebaiknya tetap aktif dan gunakan SMTP yang terverifikasi.

Migration membuat:

- Profil pengguna dengan peran `ibu`, `bidan`, atau `admin`.
- Data ibu hamil dan data kehamilan.
- Riwayat pemeriksaan bulanan.
- Hasil deteksi risiko.
- Jadwal ANC.
- Index, relasi, trigger `updated_at`, dan Row Level Security.

Untuk menjadikan akun sebagai bidan atau admin, ubah peran melalui SQL Editor setelah akun memiliki profil:

```sql
update public.profiles
set role = 'bidan'
where id = 'UUID_USER_SUPABASE';
```

## Deploy ke Vercel

```powershell
npm install -g vercel
vercel login
vercel
vercel --prod
```

Untuk penggunaan produksi jangka panjang, gunakan Supabase sebagai database utama. Deployment saat ini dapat memakai API Express dan SQLite lokal untuk demo, tetapi data SQLite tidak persisten antar-instance serverless Vercel.
