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
  }

  if (checkup.hemoglobin !== null && checkup.hemoglobin < 11) {
    risks.push("Anemia");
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

  const level = risks.length >= 3 ? "Tinggi" : risks.length === 0 ? "Rendah" : "Sedang";

  return { level, score: risks.length, reasons: risks };
}

module.exports = { calculateRisk };
