function calculateRisk(patient, pregnancy, checkup) {
  const risks = [];

  if (!checkup) {
    return { level: "Belum Dinilai", score: 0, reasons: ["Belum ada pemeriksaan bulanan"] };
  }

  if (checkup.blood_pressure) {
    const [systolic, diastolic] = checkup.blood_pressure
      .split("/")
      .map((value) => Number(value));

    if (systolic >= 140 || diastolic >= 90) {
      risks.push("Tekanan darah tinggi");
    }

    if (checkup.complaints && /perdarahan|sakit kepala hebat|pandangan kabur|kejang|bengkak mendadak|demam tinggi|air ketuban|gerakan janin berkurang/i.test(checkup.complaints)) {
      risks.push("Tanda bahaya akut");
    }
  }

  if (checkup.hemoglobin !== null && checkup.hemoglobin < 11) {
    risks.push("Anemia");
  }

  if (checkup.muac_cm !== null && checkup.muac_cm < 23.5) {
    risks.push("LiLA < 23,5 cm (KEK)");
  }

  if (checkup.fetal_heart_rate_bpm !== null &&
      (checkup.fetal_heart_rate_bpm < 120 || checkup.fetal_heart_rate_bpm > 160)) {
    risks.push("DJJ di luar zona aman");
  }

  if (checkup.blood_sugar !== null && checkup.blood_sugar >= 140) {
    risks.push("Kadar gula tinggi");
  }

  if (checkup.fetus_movement === "Kurang" ||
      checkup.fetus_movement === "Tidak Terasa") {
    risks.push("Gerakan janin berkurang");
  }

  if (checkup.fetus_position === "Sungsang" ||
      checkup.fetus_position === "Melintang") {
    risks.push("Posisi janin tidak normal");
  }

  if (checkup.edema && checkup.edema !== "Tidak Ada") {
    risks.push("Edema terdeteksi");
  }

  if (pregnancy && pregnancy.gravida >= 5) {
    risks.push("Gravida tinggi");
  }

  if (patient.previous_diseases && !/^(-|tidak ada)$/i.test(patient.previous_diseases)) {
    risks.push("Memiliki riwayat penyakit");
  }

  let score = 0;
  const maternalAge = patient.birth_date
    ? new Date().getFullYear() - new Date(patient.birth_date).getFullYear()
    : null;
  if (maternalAge && (maternalAge < 20 || maternalAge >= 35)) score += 2;
  if (patient.height_cm && patient.height_cm < 145) score += 2;
  if (patient.birth_interval_months &&
      (patient.birth_interval_months < 24 || patient.birth_interval_months > 120)) score += 2;
  if (pregnancy && pregnancy.gravida >= 4) score += 2;
  if (checkup.hemoglobin !== null && checkup.hemoglobin < 11) score += 2;
  if (checkup.muac_cm !== null && checkup.muac_cm < 23.5) score += 2;

  const level = risks.some((risk) => /tanda bahaya|perdarahan|kejang|ketuban|demam tinggi/i.test(risk))
    ? "Sangat Tinggi"
    : score >= 12 ? "Sangat Tinggi"
    : score >= 6 ? "Tinggi"
    : "Rendah";

  return { level, score, reasons: risks };
}

module.exports = { calculateRisk };
