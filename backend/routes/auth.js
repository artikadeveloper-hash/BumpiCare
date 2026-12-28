const express = require("express");
const crypto = require("crypto");
const db = require("../../database/db");

const router = express.Router();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expected] = storedHash.split(":");
  const actual = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(actual, "hex"));
}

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
    if (!email?.trim() || !password) {
      return response.status(400).json({ message: "Email dan password wajib diisi" });
    }
    const patient = db.get(
      "SELECT * FROM patients WHERE lower(email) = lower(?)",
      [email.trim()]
    );
    if (!patient || !verifyPassword(password, patient.password_hash)) {
      return response.status(401).json({ message: "Email atau password tidak valid" });
    }
    return response.json({ role: "ibu", name: patient.mother_name, id: patient.id });
  }

  response.status(400).json({ message: "Peran tidak valid" });
});

router.post("/register", (request, response) => {
  const { mother_name, husband_name, email, password } = request.body;

  if (!mother_name?.trim() || !husband_name?.trim()) {
    return response.status(400).json({ message: "Nama ibu dan nama suami wajib diisi" });
  }
  if (!email?.trim() || !password) {
    return response.status(400).json({ message: "Email dan password wajib diisi" });
  }
  if (password.length < 6) {
    return response.status(400).json({ message: "Password minimal 6 karakter" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.get("SELECT id FROM patients WHERE lower(email) = lower(?)", [normalizedEmail]);
  if (existing) {
    return response.status(409).json({ message: "Email sudah terdaftar. Silakan login." });
  }

  let patient = db.get(
    "SELECT * FROM patients WHERE lower(mother_name) = lower(?) AND lower(husband_name) = lower(?)",
    [mother_name.trim(), husband_name.trim()]
  );

  if (patient) {
    db.run(
      "UPDATE patients SET email = ?, password_hash = ? WHERE id = ?",
      [normalizedEmail, hashPassword(password), patient.id]
    );
  } else {
    const id = db.run(
      "INSERT INTO patients (mother_name, husband_name, email, password_hash) VALUES (?, ?, ?, ?)",
      [mother_name.trim(), husband_name.trim(), normalizedEmail, hashPassword(password)]
    );
    patient = db.get("SELECT * FROM patients WHERE id = ?", [id]);
  }

  response.status(201).json({
    role: "ibu",
    name: patient.mother_name,
    id: patient.id,
    message: "Akun ibu hamil berhasil didaftarkan"
  });
});

module.exports = router;
