const Api = {
  client: null,
  configLoaded: false,

  async initialize() {
    if (this.configLoaded) return this.client;

    try {
      const response = await fetch("/api/config");
      if (response.ok) {
        const config = await response.json();
        if (config.supabaseUrl && config.supabasePublishableKey &&
            window.supabase?.createClient) {
          this.client = window.supabase.createClient(
            config.supabaseUrl,
            config.supabasePublishableKey,
            { auth: { persistSession: true, autoRefreshToken: true } }
          );
        }
      }
    } catch (error) {
      console.warn("Konfigurasi Supabase belum tersedia", error);
    }

    this.configLoaded = true;
    return this.client;
  },

  async request(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Permintaan gagal");
    return data;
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
      await this.client.auth.signInAnonymously();
    if (authError) throw new Error(authError.message);

    const userId = authData.user.id;
    const profileName = payload.mother_name.trim();

    await this.client
      .from("profiles")
      .update({ full_name: profileName })
      .eq("id", userId);

    const { data: existing } = await this.client
      .from("patients")
      .select("id")
      .eq("profile_id", userId)
      .maybeSingle();

    let patientId = existing?.id || null;
    if (!patientId) {
      const { data: created, error } = await this.client
        .from("patients")
        .insert({
          profile_id: userId,
          mother_name: profileName,
          husband_name: payload.husband_name?.trim() || ""
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      patientId = created.id;
    } else {
      const { error } = await this.client
        .from("patients")
        .update({
          mother_name: profileName,
          husband_name: payload.husband_name?.trim() || ""
        })
        .eq("id", patientId);
      if (error) throw new Error(error.message);
    }

    return { role: "ibu", name: profileName, id: patientId };
  },

  async createPatient(payload) {
    await this.initialize();
    if (!this.client) {
      return this.request("/api/patients", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    }
    const { data, error } = await this.client
      .from("patients")
      .insert(payload)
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
    if (checkup.blood_pressure) {
      const [systolic, diastolic] = checkup.blood_pressure
        .split("/").map((value) => Number(value));
      if (systolic >= 140 || diastolic >= 90) reasons.push("Tekanan darah tinggi");
    }
    if (checkup.hemoglobin !== null && checkup.hemoglobin < 11) reasons.push("Anemia");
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

    const level = reasons.length >= 3 ? "Tinggi" :
      reasons.length === 0 ? "Rendah" : "Sedang";
    return { level, score: reasons.length, reasons };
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
