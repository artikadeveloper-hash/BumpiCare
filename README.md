# MaternalCare Pro

Aplikasi pemantauan kehamilan dengan frontend statis, REST API, SQLite, dan konfigurasi Docker.

## Struktur folder

```text
frontend/       Tampilan, CSS, dan pemanggilan API
backend/        Route, controller, dan logika risiko
database/       Schema dan penyimpanan SQLite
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
