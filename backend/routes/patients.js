const express = require("express");
const crypto = require("crypto");
const db = require("../../database/db");
const { calculateRisk } = require("../services/riskService");

const router = express.Router();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

router.get("/", (_request, response) => {
  const patients = db.all(`
    SELECT p.*, q.hpht, q.hpl, q.pregnancy_age, q.gravida, q.para
    FROM patients p
    LEFT JOIN pregnancies q ON q.patient_id = p.id
    ORDER BY p.created_at DESC
  `);
  response.json(patients);
});

router.post("/", (request, response) => {
  const patient = request.body;
  const required = ["mother_name", "husband_name", "email", "password"];

  if (required.some((field) => !patient[field]?.trim())) {
    return response.status(400).json({ message: "Nama ibu, nama suami, email, dan password wajib diisi" });
  }

  if (patient.email?.trim()) {
    const normalizedEmail = patient.email.trim().toLowerCase();
    const existing = db.get("SELECT id FROM patients WHERE lower(email) = lower(?)", [normalizedEmail]);
    if (existing) {
      return response.status(409).json({ message: "Email pasien sudah terdaftar" });
    }
    if (!patient.password || patient.password.length < 6) {
      return response.status(400).json({ message: "Password minimal 6 karakter" });
    }
  }

  const id = db.run(
    `INSERT INTO patients
      (mother_name, husband_name, email, password_hash, nik, birth_date, address, phone, blood_type, allergies, previous_diseases, height_cm, birth_interval_months, blood_rhesus)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      patient.mother_name.trim(),
      patient.husband_name.trim(),
      patient.email?.trim().toLowerCase() || null,
      patient.password ? hashPassword(patient.password) : null,
      patient.nik || null,
      patient.birth_date || null,
      patient.address || null,
      patient.phone || null,
      patient.blood_type || null,
      patient.allergies || null,
      patient.previous_diseases || null,
      patient.height_cm || null,
      patient.birth_interval_months || null,
      patient.blood_rhesus || null
    ]
  );

  db.run(
    `INSERT INTO pregnancies
      (patient_id, hpht, hpl, pregnancy_age, gravida, para)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      patient.hpht || null,
      patient.hpl || null,
      patient.pregnancy_age || null,
      patient.gravida || null,
      patient.para || null
    ]
  );

  response.status(201).json({ id, message: "Pasien berhasil didaftarkan" });
});

router.get("/:id", (request, response) => {
  const patient = db.get("SELECT * FROM patients WHERE id = ?", [request.params.id]);

  if (!patient) {
    return response.status(404).json({ message: "Pasien tidak ditemukan" });
  }

  const pregnancy = db.get("SELECT * FROM pregnancies WHERE patient_id = ?", [request.params.id]);
  const checkups = db.all(
    "SELECT * FROM checkups WHERE patient_id = ? ORDER BY created_at DESC",
    [request.params.id]
  );

  response.json({ patient, pregnancy, checkups });
});

router.put("/:id", (request, response) => {
  const patient = request.body;

  db.run(
    `UPDATE patients SET mother_name = ?, husband_name = ?, nik = ?, birth_date = ?, address = ?,
      phone = ?, blood_type = ?, allergies = ?, previous_diseases = ?, height_cm = ?,
      birth_interval_months = ?, blood_rhesus = ? WHERE id = ?`,
    [
      patient.mother_name,
      patient.husband_name,
      patient.nik,
      patient.birth_date,
      patient.address,
      patient.phone,
      patient.blood_type,
      patient.allergies,
      patient.previous_diseases,
      patient.height_cm || null,
      patient.birth_interval_months || null,
      patient.blood_rhesus || null,
      request.params.id
    ]
  );

  response.json({ message: "Data pasien berhasil diperbarui" });
});

router.put("/:id/pregnancy", (request, response) => {
  const patient = db.get("SELECT id FROM patients WHERE id = ?", [request.params.id]);
  if (!patient) {
    return response.status(404).json({ message: "Pasien tidak ditemukan" });
  }

  const pregnancy = db.get("SELECT id FROM pregnancies WHERE patient_id = ?", [request.params.id]);
  const payload = request.body;

  if (pregnancy) {
    db.run(
      `UPDATE pregnancies SET hpht = ?, hpl = ?, pregnancy_age = ?, gravida = ?, para = ?
       WHERE patient_id = ?`,
      [
        payload.hpht || null,
        payload.hpl || null,
        payload.pregnancy_age || null,
        payload.gravida || null,
        payload.para || null,
        request.params.id
      ]
    );
  } else {
    db.run(
      `INSERT INTO pregnancies (patient_id, hpht, hpl, pregnancy_age, gravida, para)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        request.params.id,
        payload.hpht || null,
        payload.hpl || null,
        payload.pregnancy_age || null,
        payload.gravida || null,
        payload.para || null
      ]
    );
  }

  response.json({ message: "Data kehamilan berhasil disimpan" });
});

router.post("/:id/checkups", (request, response) => {
  const patient = db.get("SELECT * FROM patients WHERE id = ?", [request.params.id]);
  if (!patient) {
    return response.status(404).json({ message: "Pasien tidak ditemukan" });
  }

  const checkup = request.body;
  const id = db.run(
    `INSERT INTO checkups
      (patient_id, checkup_month, weight, blood_pressure, blood_sugar, hemoglobin, trimester,
       blood_type, active_activity, vitamins, fetus_position, fetus_movement, edema, complaints, treatment,
       request_datetime, pregnancy_age_weeks, request_type, request_date, monitoring_date, height_cm,
       muac_cm, temperature_c, pulse_bpm, fundus_height_cm, fetal_heart_rate_bpm, urine_protein,
       urine_glucose, blood_rhesus, hiv_screening, syphilis_screening, hepatitis_b_screening,
       malaria_screening, tb_screening, usg_note, iron_folate_tablets, calcium_supplement,
       immunization_status, pmt_status, mental_health_screening, p4k_status, emergency_trigger)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      request.params.id,
      checkup.checkup_month || null,
      checkup.weight || null,
      checkup.blood_pressure || null,
      checkup.blood_sugar || null,
      checkup.hemoglobin || null,
      checkup.trimester || null,
      checkup.blood_type || null,
      checkup.active_activity || null,
      checkup.vitamins || null,
      checkup.fetus_position || null,
      checkup.fetus_movement || null,
      checkup.edema || null,
      checkup.complaints || null,
      checkup.treatment || null,
      checkup.request_datetime || null,
      checkup.pregnancy_age_weeks || null,
      checkup.request_type || null,
      checkup.request_date || null,
      checkup.monitoring_date || null,
      checkup.height_cm || null,
      checkup.muac_cm || null,
      checkup.temperature_c || null,
      checkup.pulse_bpm || null,
      checkup.fundus_height_cm || null,
      checkup.fetal_heart_rate_bpm || null,
      checkup.urine_protein || null,
      checkup.urine_glucose || null,
      checkup.blood_rhesus || null,
      checkup.hiv_screening || null,
      checkup.syphilis_screening || null,
      checkup.hepatitis_b_screening || null,
      checkup.malaria_screening || null,
      checkup.tb_screening || null,
      checkup.usg_note || null,
      checkup.iron_folate_tablets || null,
      checkup.calcium_supplement || null,
      checkup.immunization_status || null,
      checkup.pmt_status || null,
      checkup.mental_health_screening || null,
      checkup.p4k_status || null,
      checkup.emergency_trigger ? 1 : 0
    ]
  );

  response.status(201).json({ id, message: "Pemeriksaan berhasil disimpan" });
});

router.get("/:id/risk", (request, response) => {
  const patient = db.get("SELECT * FROM patients WHERE id = ?", [request.params.id]);
  if (!patient) {
    return response.status(404).json({ message: "Pasien tidak ditemukan" });
  }

  const pregnancy = db.get("SELECT * FROM pregnancies WHERE patient_id = ?", [request.params.id]);
  const checkup = db.get(
    "SELECT * FROM checkups WHERE patient_id = ? ORDER BY created_at DESC LIMIT 1",
    [request.params.id]
  );

  response.json(calculateRisk(patient, pregnancy, checkup));
});

router.get("/stats/summary", (_request, response) => {
  const total = db.get("SELECT COUNT(*) AS value FROM patients").value;
  const patients = db.all("SELECT p.*, q.gravida FROM patients p LEFT JOIN pregnancies q ON q.patient_id = p.id");
  let highRisk = 0;

  for (const patient of patients) {
    const pregnancy = db.get("SELECT * FROM pregnancies WHERE patient_id = ?", [patient.id]);
    const checkup = db.get(
      "SELECT * FROM checkups WHERE patient_id = ? ORDER BY created_at DESC LIMIT 1",
      [patient.id]
    );
    if (calculateRisk(patient, pregnancy, checkup).level === "Tinggi") highRisk++;
  }

  response.json({ total, highRisk });
});

module.exports = router;
