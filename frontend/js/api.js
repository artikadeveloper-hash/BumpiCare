const Api = {
  async request(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Permintaan gagal");
    return data;
  },

  login(payload) {
    return this.request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
  },

  createPatient(payload) {
    return this.request("/api/patients", { method: "POST", body: JSON.stringify(payload) });
  },

  updatePatient(id, payload) {
    return this.request(`/api/patients/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  },

  updatePregnancy(id, payload) {
    return this.request(`/api/patients/${id}/pregnancy`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  },

  getPatients() {
    return this.request("/api/patients");
  },

  getPatient(id) {
    return this.request(`/api/patients/${id}`);
  },

  createCheckup(id, payload) {
    return this.request(`/api/patients/${id}/checkups`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  getRisk(id) {
    return this.request(`/api/patients/${id}/risk`);
  },

  getStats() {
    return this.request("/api/patients/stats/summary");
  }
};
