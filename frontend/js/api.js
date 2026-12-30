const Api = {
  client: null,
  configLoaded: false,

  async initialize() {
    if (this.configLoaded) return this.client;

    try {
      const response = await fetch("/api/config");
      if (response.ok) {
        const config = await response.json();
        if (config.supabaseUrl === "https://project-id.supabase.co") {
          throw new Error("Konfigurasi Supabase deployment belum diisi");
        }
        if (config.supabaseUrl && config.supabasePublishableKey) {
          if (!window.supabase?.createClient) {
            throw new Error("Supabase SDK gagal dimuat");
          }
          this.client = window.supabase.createClient(
            config.supabaseUrl,
            config.supabasePublishableKey,
            { auth: { persistSession: true, autoRefreshToken: true } }
          );
        }
      }
    } catch (error) {
      console.warn("Konfigurasi Supabase belum tersedia", error);
      if (/Konfigurasi Supabase deployment belum diisi/i.test(error.message)) {
        this.configLoaded = true;
        throw error;
      }
      if (/Supabase SDK gagal dimuat/i.test(error.message)) {
        this.configLoaded = true;
        throw error;
      }
    }

    this.configLoaded = true;
    return this.client;
  },

  async request(path, options = {}) {
    let response;
    try {
      response = await fetch(path, {
        ...options,
        headers: { "Content-Type": "application/json", ...(options.headers || {}) }
      });
    } catch (error) {
      throw new Error(`Tidak dapat terhubung ke server (${path}). Periksa koneksi internet atau coba muat ulang halaman.`);
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Permintaan gagal");
    return data;
  },

  async logout() {
    await this.initialize();
    if (!this.client) return;
    const { error } = await this.client.auth.signOut();
    if (error) throw new Error(error.message);
  },

  async login(payload) {
    await this.initialize();
    if (!this.client) {
      return this.request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    }

    if (payload.role === "bidan") {
      const { data, error } = await this.client.auth.signInWithPassword({
        email: payload.email,
        password: payload.password
      });
      if (error) throw new Error(error.message);

      const { data: profile, error: profileError } = await this.client
        .from("profiles")
        .select("full_name, role")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profileError) throw new Error(profileError.message);
      if (!profile || !["bidan", "admin"].includes(profile.role)) {
        throw new Error("Akun ini bukan akun bidan");
      }

      return { role: "bidan", name: profile.full_name, id: null };
    }

    const { data: authData, error: authError } =
      await this.client.auth.signInWithPassword({
        email: payload.email,
        password: payload.password
      });
    if (authError) throw new Error("Email atau password tidak valid");

    const { data: profile, error: profileError } = await this.client
      .from("profiles")
      .select("full_name, role")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile || profile.role !== "ibu") {
      throw new Error("Akun ini bukan akun ibu hamil");
    }

    let { data: existing } = await this.client
      .from("patients")
      .select("id")
      .eq("profile_id", authData.user.id)
      .maybeSingle();
    if (!existing) {
      const claimed = await this.client
        .from("patients")
        .select("id")
        .eq("email", payload.email.trim().toLowerCase())
        .maybeSingle();
      existing = claimed.data;

      if (existing) {
        const { error: claimError } = await this.client
          .from("patients")
          .update({ profile_id: authData.user.id })
          .eq("id", existing.id);
        if (claimError) throw new Error(claimError.message);
      }
    }
    if (!existing) throw new Error("Akun belum terhubung dengan data ibu hamil");

    return { role: "ibu", name: profile.full_name, id: existing.id };
  },

  async registerMother(payload) {
    await this.initialize();
    if (!this.client) {
      return this.request("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    }
    const { data, error } = await this.client.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: {
          full_name: payload.mother_name,
          role: "ibu",
          phone: payload.phone
        }
      }
    });
    if (error) {
      if (/user already registered/i.test(error.message)) {
        throw new Error("Email atau nomor WhatsApp sudah terdaftar. Silakan login atau gunakan akun lain.");
      }
      if (/database error saving new user/i.test(error.message)) {
        throw new Error(
          "Pendaftaran akun belum aktif di Supabase. Jalankan migrasi pembaruan auth, atau hubungi administrator."
        );
      }
      throw new Error(error.message);
    }
    if (!data.user) throw new Error("Pendaftaran membutuhkan konfirmasi email");
    if (!data.session) {
      throw new Error("Supabase masih meminta konfirmasi email. Matikan Confirm email pada Authentication -> Providers -> Email.");
    }

    let { data: patient, error: patientError } = await this.client
      .from("patients")
      .select("id")
      .ilike("email", payload.email.trim())
      .maybeSingle();
    if (!patient && !patientError) {
      const match = await this.client
        .from("patients")
        .select("id")
        .ilike("mother_name", payload.mother_name.trim())
        .ilike("husband_name", payload.husband_name.trim())
        .maybeSingle();
      patient = match.data;
      patientError = match.error;
    }
    if (patientError) throw new Error(patientError.message);

    let patientId = patient?.id || null;
    if (patient) {
      const { error: updateError } = await this.client
        .from("patients")
        .update({
          profile_id: data.user.id,
          email: payload.email,
          phone: payload.phone,
          nik: payload.nik
        })
        .eq("id", patient.id);
      if (updateError) throw new Error(updateError.message);
    } else {
      const { data: created, error: insertError } = await this.client
        .from("patients")
        .insert({
          profile_id: data.user.id,
          mother_name: payload.mother_name,
          husband_name: payload.husband_name,
          email: payload.email,
          phone: payload.phone,
          nik: payload.nik
        })
        .select("id")
        .single();
      if (insertError) throw new Error(insertError.message);
      patientId = created.id;
    }

    return {
      role: "ibu",
      name: payload.mother_name,
      id: patientId,
      message: "Akun ibu hamil berhasil didaftarkan"
    };
  },

  async requestWhatsAppOtp(phone) {
    return this.request("/api/auth/whatsapp/request", {
      method: "POST",
      body: JSON.stringify({ phone })
    });
  },

  async verifyWhatsAppOtp(phone, code) {
    return this.request("/api/auth/whatsapp/verify", {
      method: "POST",
      body: JSON.stringify({ phone, code })
    });
  },

  async resendMotherConfirmation(email) {
    await this.initialize();
    if (!this.client) {
      throw new Error("Kirim ulang konfirmasi hanya tersedia saat menggunakan Supabase.");
    }
    const { error } = await this.client.auth.resend({
      type: "signup",
      email
    });
    if (error) throw new Error(error.message);
  },

  async createPatient(payload) {
    await this.initialize();
    if (!this.client) {
      return this.request("/api/patients", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    }
    const patientPayload = { ...payload };
    delete patientPayload.password;
    const { data, error } = await this.client
      .from("patients")
      .insert(patientPayload)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: data.id, message: "Pasien berhasil didaftarkan" };
  },

  async updatePatient(id, payload) {
    await this.initialize();
    if (!this.client) {
      return this.request(`/api/patients/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
    }
    const { error } = await this.client
      .from("patients")
      .update(payload)
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { message: "Data pasien berhasil diperbarui" };
  },

  async updatePregnancy(id, payload) {
    await this.initialize();
    if (!this.client) {
      return this.request(`/api/patients/${id}/pregnancy`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
    }
    const { error } = await this.client
      .from("pregnancies")
      .upsert({ patient_id: id, ...payload }, { onConflict: "patient_id" });
    if (error) throw new Error(error.message);
    return { message: "Data kehamilan berhasil disimpan" };
  },

  async getPatients() {
    await this.initialize();
    if (!this.client) return this.request("/api/patients");
    const { data, error } = await this.client
      .from("patients")
      .select("*, pregnancies(*)")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data.map((patient) => ({
      ...patient,
      ...(patient.pregnancies?.[0] || {})
    }));
  },

  async getPatient(id) {
    await this.initialize();
    if (!this.client) return this.request(`/api/patients/${id}`);

    const [patientResult, pregnancyResult, checkupsResult] = await Promise.all([
      this.client.from("patients").select("*").eq("id", id).single(),
      this.client.from("pregnancies").select("*").eq("patient_id", id).maybeSingle(),
      this.client.from("checkups").select("*").eq("patient_id", id)
        .order("created_at", { ascending: false })
    ]);
    if (patientResult.error) throw new Error(patientResult.error.message);
    if (pregnancyResult.error) throw new Error(pregnancyResult.error.message);
    if (checkupsResult.error) throw new Error(checkupsResult.error.message);

    return {
      patient: patientResult.data,
      pregnancy: pregnancyResult.data,
      checkups: checkupsResult.data || []
    };
  },

  async createCheckup(id, payload) {
    await this.initialize();
    if (!this.client) {
      return this.request(`/api/patients/${id}/checkups`, {
        method: "POST",
        body: JSON.stringify(payload)
      });
    }
    const { data, error } = await this.client
      .from("checkups")
      .insert({ patient_id: id, ...payload })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: data.id, message: "Pemeriksaan berhasil disimpan" };
  },

  calculateRisk(patient, pregnancy, checkup) {
    if (!checkup) {
      return { level: "Belum Dinilai", score: 0, reasons: ["Belum ada pemeriksaan bulanan"] };
    }

    const reasons = [];
    const acuteSymptoms = [
      "Perdarahan",
      "Pusing",
      "Bengkak",
      "Gerakan janin berkurang"
    ];
    let acute = false;
    if (checkup.complaints) {
      try {
        const complaints = JSON.parse(checkup.complaints);
        acute = Array.isArray(complaints) && complaints.some((item) => acuteSymptoms.includes(item));
      } catch {
        acute = /perdarahan|pusing|bengkak|gerakan janin berkurang/i.test(checkup.complaints);
      }
    }
    if (acute) reasons.push("Tanda bahaya akut terdeteksi");
    if (checkup.blood_pressure) {
      const [systolic, diastolic] = checkup.blood_pressure
        .split("/").map((value) => Number(value));
      if (systolic >= 140 || diastolic >= 90) reasons.push("Tekanan darah tinggi");
    }
    if (checkup.hemoglobin !== null && checkup.hemoglobin < 11) reasons.push("Anemia");
    if (checkup.muac_cm !== null && checkup.muac_cm < 23.5) reasons.push("LiLA < 23,5 cm (KEK)");
    if (checkup.fetal_heart_rate_bpm !== null &&
        (checkup.fetal_heart_rate_bpm < 120 || checkup.fetal_heart_rate_bpm > 160)) {
      reasons.push("DJJ di luar zona aman");
    }
    if (checkup.blood_sugar !== null && checkup.blood_sugar >= 140) reasons.push("Kadar gula tinggi");
    if (["Kurang", "Tidak Terasa"].includes(checkup.fetus_movement)) {
      reasons.push("Gerakan janin berkurang");
    }
    if (["Sungsang", "Melintang"].includes(checkup.fetus_position)) {
      reasons.push("Posisi janin tidak normal");
    }
    if (checkup.edema && checkup.edema !== "Tidak Ada") reasons.push("Edema terdeteksi");
    if (pregnancy && pregnancy.gravida >= 5) reasons.push("Gravida tinggi");
    if (patient.previous_diseases &&
        !/^(-|tidak ada)$/i.test(patient.previous_diseases)) {
      reasons.push("Memiliki riwayat penyakit");
    }

    let score = 0;
    if (acute) score = 12;
    else {
      const maternalAge = patient.birth_date
        ? new Date().getFullYear() - new Date(patient.birth_date).getFullYear()
        : null;
      if (maternalAge && (maternalAge < 20 || maternalAge >= 35)) score += 2;
      if (patient.height_cm && patient.height_cm < 145) score += 2;
      if (patient.birth_interval_months &&
          (patient.birth_interval_months < 24 || patient.birth_interval_months > 120)) score += 2;
      if (pregnancy?.gravida >= 4) score += 2;
      if (checkup.hemoglobin !== null && checkup.hemoglobin < 11) score += 2;
      if (checkup.muac_cm !== null && checkup.muac_cm < 23.5) score += 2;
    }
    const level = acute || score >= 12 ? "Sangat Tinggi" :
      score >= 6 ? "Tinggi" : "Rendah";
    return { level, score, reasons };
  },

  async getRisk(id) {
    await this.initialize();
    if (!this.client) return this.request(`/api/patients/${id}/risk`);
    const data = await this.getPatient(id);
    const checkup = data.checkups[0] || null;
    return this.calculateRisk(data.patient, data.pregnancy, checkup);
  },

  async getStats() {
    await this.initialize();
    if (!this.client) return this.request("/api/patients/stats/summary");

    const patients = await this.getPatients();
    let highRisk = 0;
    for (const patient of patients) {
      const data = await this.getPatient(patient.id);
      const risk = this.calculateRisk(
        data.patient,
        data.pregnancy,
        data.checkups[0] || null
      );
      if (risk.level === "Tinggi") highRisk++;
    }
    return { total: patients.length, highRisk };
  }
};
