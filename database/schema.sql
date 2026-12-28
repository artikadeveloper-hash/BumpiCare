CREATE TABLE IF NOT EXISTS patients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mother_name TEXT NOT NULL,
  husband_name TEXT NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  nik TEXT UNIQUE,
  birth_date TEXT,
  address TEXT,
  phone TEXT,
  blood_type TEXT,
  allergies TEXT,
  previous_diseases TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pregnancies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL UNIQUE,
  hpht TEXT,
  hpl TEXT,
  pregnancy_age TEXT,
  gravida INTEGER,
  para INTEGER,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS checkups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  checkup_month INTEGER,
  weight REAL,
  blood_pressure TEXT,
  blood_sugar REAL,
  hemoglobin REAL,
  trimester INTEGER,
  blood_type TEXT,
  active_activity TEXT,
  vitamins TEXT,
  fetus_position TEXT,
  fetus_movement TEXT,
  edema TEXT,
  complaints TEXT,
  treatment TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
);
