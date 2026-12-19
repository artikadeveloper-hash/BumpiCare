const express = require("express");
const db = require("../../database/db");

const router = express.Router();

router.post("/login", (request, response) => {
  const { role, mother_name, husband_name, email, password } = request.body;

  if (role === "bidan") {
    if (email === (process.env.BIDAN_EMAIL || "bidan@gmail.com") &&
        password === (process.env.BIDAN_PASSWORD || "123456")) {
      return response.json({ role: "bidan", name: "Bidan", id: null });
    }

    return response.status(401).json({ message: "Email atau password bidan tidak valid" });
  }

  if (role === "ibu") {
    if (!mother_name?.trim()) {
      return response.status(400).json({ message: "Nama ibu wajib diisi" });
    }

    let patient = db.get(
      "SELECT * FROM patients WHERE lower(mother_name) = lower(?)",
      [mother_name.trim()]
    );

    if (!patient) {
      const id = db.run(
        "INSERT INTO patients (mother_name, husband_name) VALUES (?, ?)",
        [mother_name.trim(), husband_name?.trim() || ""]
      );
      patient = db.get("SELECT * FROM patients WHERE id = ?", [id]);
    }

    return response.json({ role: "ibu", name: patient.mother_name, id: patient.id });
  }

  response.status(400).json({ message: "Peran tidak valid" });
});

module.exports = router;
