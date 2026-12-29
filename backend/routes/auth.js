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

function normalizeIndonesianPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return digits;
}

function otpHash(phone, code) {
  return crypto.createHash("sha256").update(`${phone}:${code}`).digest("hex");
}

function supabaseAdminRequest(path, options = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Konfigurasi Supabase admin belum tersedia");

  return fetch(`${url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(options.headers || {})
    }
  });
}

async function sendFonnteOtp(phone, code) {
  const token = process.env.FONNTE_TOKEN;
  if (!token) throw new Error("Konfigurasi Fonnte belum tersedia");

  const response = await fetch("https://api.fonnte.com/send", {
    method: "POST",
    headers: {
      Authorization: token,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      target: phone,
      message: `Kode verifikasi BumpiCare Anda adalah ${code}. Kode berlaku selama 10 menit.`
    })
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.status === false) {
    throw new Error(
      `Fonnte: ${result.reason || result.message || `HTTP ${response.status}`}`
    );
  }
}

async function readSupabaseError(response) {
  const result = await response.json().catch(() => ({}));
  return result.message || result.error_description || result.error || `HTTP ${response.status}`;
}

router.post("/whatsapp/request", async (request, response) => {
  try {
    const phone = normalizeIndonesianPhone(request.body.phone);
    if (!/^62\d{8,13}$/.test(phone)) {
      return response.status(400).json({ message: "Nomor WhatsApp tidak valid" });
    }

    const code = crypto.randomInt(100000, 999999).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const insert = await supabaseAdminRequest("whatsapp_otps", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        phone,
        code_hash: otpHash(phone, code),
        expires_at: expiresAt,
        attempts: 0,
        verified: false
      })
    });
    if (!insert.ok) {
      throw new Error(`OTP tidak dapat disimpan: ${await readSupabaseError(insert)}`);
    }

    await sendFonnteOtp(phone, code);
    response.json({ message: "Kode verifikasi WhatsApp telah dikirim" });
  } catch (error) {
    response.status(500).json({ message: error.message });
  }
});

router.post("/whatsapp/verify", async (request, response) => {
  try {
    const phone = normalizeIndonesianPhone(request.body.phone);
    const code = String(request.body.code || "").trim();
    if (!/^62\d{8,13}$/.test(phone) || !/^\d{6}$/.test(code)) {
      return response.status(400).json({ message: "Nomor atau kode OTP tidak valid" });
    }

    const lookup = await supabaseAdminRequest(
      `whatsapp_otps?phone=eq.${phone}&verified=eq.false&order=created_at.desc&limit=1`
    );
    if (!lookup.ok) {
      throw new Error(`OTP tidak dapat diperiksa: ${await readSupabaseError(lookup)}`);
    }
    const [record] = await lookup.json();
    if (!record) return response.status(400).json({ message: "Kode OTP tidak ditemukan" });
    if (record.attempts >= 5) {
      return response.status(429).json({ message: "Percobaan OTP terlalu banyak" });
    }
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      return response.status(400).json({ message: "Kode OTP sudah kedaluwarsa" });
    }

    if (record.code_hash !== otpHash(phone, code)) {
      await supabaseAdminRequest(`whatsapp_otps?id=eq.${record.id}`, {
        method: "PATCH",
        body: JSON.stringify({ attempts: record.attempts + 1 })
      });
      return response.status(400).json({ message: "Kode OTP salah" });
    }

    const update = await supabaseAdminRequest(`whatsapp_otps?id=eq.${record.id}`, {
      method: "PATCH",
      body: JSON.stringify({ verified: true, used_at: new Date().toISOString() })
    });
    if (!update.ok) {
      throw new Error(`OTP tidak dapat dikonfirmasi: ${await readSupabaseError(update)}`);
    }

    response.json({ verified: true });
  } catch (error) {
    response.status(500).json({ message: error.message });
  }
});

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
