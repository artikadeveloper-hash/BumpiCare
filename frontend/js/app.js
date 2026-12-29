const state = {
  role: null,
  patientId: null,
  patientName: null
};

function setLoginLoading(button, loading, loadingText = "Memproses login...") {
  button.disabled = loading;
  button.classList.toggle("is-loading", loading);
  button.closest(".card")?.classList.toggle("is-loading", loading);
  button.setAttribute("aria-busy", String(loading));
  button.textContent = loading ? loadingText : button.dataset.originalText;
}

function showSlide(slideId) {
  document.querySelectorAll(".slide").forEach((slide) => slide.classList.remove("active"));
  document.getElementById(slideId)?.classList.add("active");

  document.querySelectorAll(".sidebar-menu button").forEach((item) => item.classList.remove("active"));
  document.querySelector(`.sidebar-menu [data-slide="${slideId}"]`)?.classList.add("active");

  if (slideId === "bidan") loadBidanDashboard();
  if (slideId === "checkups") loadCheckups();
  if (slideId === "charts") loadCharts();
  if (slideId === "risk") loadRisk();
  if (slideId === "profile") loadProfile();
  if (slideId === "anc") loadPregnancy();
}

function enterApp(role, name, patientId) {
  state.role = role;
  state.patientName = name;
  state.patientId = patientId;

  document.getElementById("app-wrapper").classList.remove("no-sidebar");
  document.getElementById("sidebar-name").textContent = name || "Pengguna";
  document.getElementById("sidebar-role").textContent = role === "bidan" ? "Bidan" : "Ibu Hamil";
  document.querySelectorAll(".menu-item-ibu").forEach((item) => {
    item.style.display = role === "ibu" ? "" : "none";
  });
  document.querySelectorAll(".menu-item-bidan").forEach((item) => {
    item.style.display = role === "bidan" ? "" : "none";
  });
  document.getElementById("checkup-form").style.display = role === "bidan" ? "" : "none";

  showSlide(role === "bidan" ? "bidan" : "dashboard");
  if (role === "ibu") {
    document.getElementById("lblDashName").textContent = `Halo, Ibu ${name}`;
  }
}

function logout() {
  Object.assign(state, { role: null, patientId: null, patientName: null });
  document.getElementById("app-wrapper").classList.add("no-sidebar");
  showSlide("role");
}

function calculatePregnancy(hphtValue) {
  if (!hphtValue) return { hpl: "", age: "" };

  const hpht = new Date(`${hphtValue}T00:00:00`);
  const hpl = new Date(hpht);
  hpl.setDate(hpl.getDate() + 280);

  const days = Math.max(0, Math.floor((Date.now() - hpht.getTime()) / 86400000));
  const weeks = Math.floor(days / 7);

  return {
    hpl: hpl.toISOString().slice(0, 10),
    age: `${weeks} minggu ${days % 7} hari`
  };
}

async function loginMother() {
  const button = document.getElementById("mother-login-button");
  button.dataset.originalText ||= button.textContent;
  setLoginLoading(button, true);
  try {
    const result = await Api.login({
      role: "ibu",
      email: document.getElementById("mother-email").value,
      password: document.getElementById("mother-password").value
    });
    enterApp(result.role, result.name, result.id);
  } catch (error) {
    alert(error.message);
  } finally {
    setLoginLoading(button, false);
  }
}

async function registerMother(event) {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.target).entries());
  if (!/^\d{16}$/.test(payload.nik)) {
    alert("NIK harus terdiri dari tepat 16 angka");
    return;
  }
  if (!/^\d{10,13}$/.test(payload.phone)) {
    alert("Nomor WhatsApp harus terdiri dari 10 sampai 13 angka");
    return;
  }
  if (!/^[A-Za-z0-9]{6,}$/.test(payload.password)) {
    alert("Password minimal 6 karakter dan hanya boleh huruf atau angka");
    return;
  }
  const button = event.submitter || event.target.querySelector('button[type="submit"]');
  button.dataset.originalText ||= button.textContent;
  button.dataset.originalText = "Daftar dan Masuk";
  setLoginLoading(button, true, "Memproses pendaftaran...");
  try {
    const verification = await Api.verifyWhatsAppOtp(payload.phone, payload.whatsapp_code);
    if (!verification.verified) throw new Error("Kode WhatsApp belum terverifikasi");
    const result = await Api.registerMother(payload);
    if (result.id) enterApp(result.role, result.name, result.id);
    else alert(result.message || "Akun berhasil didaftarkan. Silakan login.");
  } catch (error) {
    alert(error.message);
  } finally {
    setLoginLoading(button, false);
  }
}

async function requestWhatsAppOtp() {
  const phone = document.querySelector("#mother-register-form [name='phone']").value;
  const button = document.getElementById("whatsapp-otp-button");
  const label = document.getElementById("whatsapp-otp-label");
  if (!phone) return alert("Nomor WhatsApp wajib diisi");
  button.disabled = true;
  button.textContent = "Mengirim kode...";
  try {
    await Api.requestWhatsAppOtp(phone);
    label.style.display = "";
    label.querySelector("input").required = true;
    alert("Kode WhatsApp telah dikirim. Masukkan kode selama 10 menit.");
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Kirim Kode WhatsApp";
  }
}

async function loginBidan() {
  const button = document.getElementById("bidan-login-button");
  button.dataset.originalText ||= button.textContent;
  setLoginLoading(button, true);
  try {
    const result = await Api.login({
      role: "bidan",
      email: document.getElementById("bidan-email").value,
      password: document.getElementById("bidan-password").value
    });
    enterApp(result.role, result.name, null);
  } catch (error) {
    alert(error.message);
  } finally {
    setLoginLoading(button, false);
  }
}

async function saveProfile(event) {
  event.preventEvent?.();
  event.preventDefault();
  if (state.role !== "bidan" && state.role !== "ibu") return;
  if (state.role === "ibu") return alert("Data diri hanya dapat diisi oleh bidan");
  if (!state.patientId) return alert("Masuk sebagai ibu hamil terlebih dahulu");

  const payload = Object.fromEntries(new FormData(event.target).entries());
  try {
    await Api.updatePatient(state.patientId, payload);
    alert("Data diri berhasil disimpan");
  } catch (error) {
    alert(error.message);
  }
}

async function savePregnancy(event) {
  event.preventDefault();
  if (state.role === "ibu") return alert("Data kehamilan hanya dapat diisi oleh bidan");
  if (!state.patientId) return alert("Masuk sebagai ibu hamil terlebih dahulu");

  const payload = Object.fromEntries(new FormData(event.target).entries());
  payload.gravida = Number(payload.gravida) || null;
  payload.para = Number(payload.para) || null;

  try {
    await Api.updatePregnancy(state.patientId, payload);
    alert("Data kehamilan berhasil disimpan");
  } catch (error) {
    alert(error.message);
  }
}

async function loadProfile() {
  if (!state.patientId) return;
  const data = await Api.getPatient(state.patientId);
  const form = document.getElementById("profile-form");
  for (const [key, value] of Object.entries(data.patient)) {
    if (form.elements[key]) form.elements[key].value = value || "";
  }
}

async function loadPregnancy() {
  if (!state.patientId) return;
  const data = await Api.getPatient(state.patientId);
  const form = document.getElementById("anc-form");
  if (!data.pregnancy) return;

  for (const [key, value] of Object.entries(data.pregnancy)) {
    if (form.elements[key]) form.elements[key].value = value || "";
  }
}

async function saveCheckup(event) {
  event.preventDefault();
  if (state.role !== "bidan") return alert("Pemeriksaan hanya dapat diinput oleh bidan");
  if (!state.patientId) return alert("Masuk sebagai ibu hamil terlebih dahulu");

  const payload = Object.fromEntries(new FormData(event.target).entries());
  ["weight", "blood_sugar", "hemoglobin", "trimester"].forEach((key) => {
    payload[key] = payload[key] === "" ? null : Number(payload[key]);
  });

  try {
    await Api.createCheckup(state.patientId, payload);
    event.target.reset();
    await loadCheckups();
  } catch (error) {
    alert(error.message);
  }
}

async function loadCheckups() {
  if (!state.patientId) return;
  const data = await Api.getPatient(state.patientId);
  const container = document.getElementById("checkup-history");
  container.innerHTML = data.checkups.length
    ? data.checkups.map((item) => `
      <div class="history-item">
        <strong>${item.created_at}</strong>
        <div>Berat: ${item.weight || "-"} kg | Tensi: ${item.blood_pressure || "-"}</div>
        <div>Keluhan: ${item.complaints || "-"}</div>
        <div>Penanganan: ${item.treatment || "-"}</div>
      </div>`).join("")
    : "<p>Belum ada pemeriksaan.</p>";
}

let tensiChart;
let weightChart;

async function loadCharts() {
  if (!state.patientId) return;
  const data = await Api.getPatient(state.patientId);
  const checkups = [...data.checkups].reverse();
  const labels = checkups.map((item, index) => `Pemeriksaan ${index + 1}`);
  const systolic = checkups.map((item) => Number(item.blood_pressure?.split("/")[0]) || null);
  const diastolic = checkups.map((item) => Number(item.blood_pressure?.split("/")[1]) || null);
  const weights = checkups.map((item) => item.weight);

  tensiChart?.destroy();
  weightChart?.destroy();
  tensiChart = new Chart(document.getElementById("chart-tensi"), {
    type: "line",
    data: { labels, datasets: [
      { label: "Sistolik", data: systolic, borderColor: "#dc3545" },
      { label: "Diastolik", data: diastolic, borderColor: "#1a73e8" }
    ] },
    options: { responsive: true, maintainAspectRatio: false }
  });
  weightChart = new Chart(document.getElementById("chart-weight"), {
    type: "line",
    data: { labels, datasets: [{ label: "Berat badan (kg)", data: weights, borderColor: "#e66a87", fill: false }] },
    options: { responsive: true, maintainAspectRatio: false }
  });
}

async function loadRisk() {
  if (!state.patientId) return;
  const risk = await Api.getRisk(state.patientId);
  const riskClass = risk.level === "Tinggi" ? "risk-high" : risk.level === "Sedang" ? "risk-medium" : "risk-low";
  document.getElementById("risk-output").innerHTML = `
    <h3>Status Risiko: <span class="${riskClass}">${risk.level}</span></h3>
    <p>Skor: ${risk.score}</p>
    ${risk.reasons.length ? `<ul>${risk.reasons.map((reason) => `<li>${reason}</li>`).join("")}</ul>` : "<p>Tidak ada faktor risiko yang terdeteksi.</p>"}`;
}

async function loadBidanDashboard() {
  if (state.role !== "bidan") return;
  const [stats, patients] = await Promise.all([Api.getStats(), Api.getPatients()]);
  document.getElementById("bidan-total").textContent = stats.total;
  document.getElementById("bidan-risk").textContent = stats.highRisk;
  window.bidanPatients = patients;
  renderPatientList();
}

function renderPatientList() {
  const query = document.getElementById("patient-search").value.toLowerCase();
  const filtered = (window.bidanPatients || []).filter((patient) =>
    `${patient.mother_name} ${patient.nik || ""}`.toLowerCase().includes(query)
  );

  document.getElementById("patient-list").innerHTML = filtered.length
    ? filtered.map((patient) => `
      <div class="patient-row">
        <div><strong>${patient.mother_name}</strong><br><small>NIK: ${patient.nik || "-"}</small></div>
        <button onclick="showPatientDetail(${patient.id})">Lihat Rekam Medis</button>
      </div>`).join("")
    : "<p>Tidak ada pasien ditemukan.</p>";
}

async function showPatientDetail(id) {
  state.patientId = id;
  const data = await Api.getPatient(id);
  document.getElementById("patient-detail").style.display = "block";
  document.getElementById("patient-detail").innerHTML = `
    <h3>Rekam Medis: ${data.patient.mother_name}</h3>
    <p>NIK: ${data.patient.nik || "-"} | HP: ${data.patient.phone || "-"}</p>
    <p>Alamat: ${data.patient.address || "-"}</p>
    <p>HPHT: ${data.pregnancy?.hpht || "-"} | HPL: ${data.pregnancy?.hpl || "-"} | Gravida: ${data.pregnancy?.gravida || "-"} | Para: ${data.pregnancy?.para || "-"}</p>
    ${data.checkups.length ? data.checkups.map((item) => `
      <div class="history-item">
        <strong>${item.created_at}</strong>
        <div>BB: ${item.weight || "-"} kg | Tensi: ${item.blood_pressure || "-"}</div>
        <div>Keluhan: ${item.complaints || "-"} | Penanganan: ${item.treatment || "-"}</div>
      </div>`).join("") : "<p>Belum ada pemeriksaan.</p>"}
    <form id="bidan-checkup-form" class="card">
      <h3>Tambah Pemeriksaan (Bidan)</h3>
      <div class="row">
        <label>Berat Badan (kg)<input name="weight" type="number" step="0.1"></label>
        <label>Tensi<input name="blood_pressure" placeholder="120/80"></label>
      </div>
      <div class="row">
        <label>Kadar Gula<input name="blood_sugar" type="number" step="0.1"></label>
        <label>Hemoglobin<input name="hemoglobin" type="number" step="0.1"></label>
      </div>
      <div class="row">
        <label>Trimester<select name="trimester"><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
        <label>Aktivitas Fisik<select name="active_activity"><option>Ya</option><option>Tidak</option></select></label>
      </div>
      <label>Keluhan<textarea name="complaints" rows="2"></textarea></label>
      <label>Penanganan<textarea name="treatment" rows="2"></textarea></label>
      <button class="btn btn-petugas" type="submit">Simpan Pemeriksaan</button>
    </form>`;
  document.getElementById("bidan-checkup-form").addEventListener("submit", saveBidanCheckup);
}

async function saveBidanCheckup(event) {
  event.preventDefault();
  if (state.role !== "bidan" || !state.patientId) return;
  const payload = Object.fromEntries(new FormData(event.target).entries());
  ["weight", "blood_sugar", "hemoglobin", "trimester"].forEach((key) => {
    payload[key] = payload[key] === "" ? null : Number(payload[key]);
  });
  try {
    await Api.createCheckup(state.patientId, payload);
    event.target.reset();
    await showPatientDetail(state.patientId);
  } catch (error) {
    alert(error.message);
  }
}

async function registerPatient(event) {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.target).entries());
  if (!/^\d{16}$/.test(payload.nik)) {
    alert("NIK harus terdiri dari tepat 16 angka");
    return;
  }
  if (!/^\d{10,13}$/.test(payload.phone)) {
    alert("Nomor HP harus terdiri dari 10 sampai 13 angka");
    return;
  }
  if (!/^[A-Za-z0-9]{6,}$/.test(payload.password)) {
    alert("Password minimal 6 karakter dan hanya boleh huruf atau angka");
    return;
  }
  payload.gravida = Number(payload.gravida);
  payload.para = Number(payload.para);
  payload.pregnancy_age = calculatePregnancy(payload.hpht).age;

  try {
    await Api.createPatient(payload);
    event.target.reset();
    document.getElementById("register-form").style.display = "none";
    await loadBidanDashboard();
  } catch (error) {
    alert(error.message);
  }
}

document.querySelectorAll("[data-slide]").forEach((element) => {
  element.addEventListener("click", () => showSlide(element.dataset.slide));
});
document.querySelectorAll("[data-login-slide]").forEach((element) => {
  element.addEventListener("click", () => showSlide(element.dataset.loginSlide));
});
document.getElementById("mother-login-button").addEventListener("click", loginMother);
document.getElementById("mother-register-form").addEventListener("submit", registerMother);
document.getElementById("whatsapp-otp-button").addEventListener("click", requestWhatsAppOtp);
document.getElementById("mother-register-toggle").addEventListener("click", () => {
  const form = document.getElementById("mother-register-form");
  form.style.display = form.style.display === "none" ? "block" : "none";
});
document.getElementById("bidan-login-button").addEventListener("click", loginBidan);
document.getElementById("logout-button").addEventListener("click", logout);
document.getElementById("profile-form").addEventListener("submit", saveProfile);
document.getElementById("anc-form").addEventListener("submit", savePregnancy);
document.getElementById("checkup-form").addEventListener("submit", saveCheckup);
document.getElementById("register-form").addEventListener("submit", registerPatient);
document.getElementById("patient-search").addEventListener("input", renderPatientList);
document.getElementById("toggle-register").addEventListener("click", () => {
  const form = document.getElementById("register-form");
  form.style.display = form.style.display === "none" ? "block" : "none";
});

document.getElementById("print-report").addEventListener("click", () => {
  const total = document.getElementById("bidan-total").textContent;
  const risk = document.getElementById("bidan-risk").textContent;
  const reportWindow = window.open("", "_blank", "width=900,height=700");
  reportWindow.document.write(`
    <html><head><title>Laporan BumpiCare</title>
    <style>body{font-family:Arial;padding:40px;color:#19385f}h1{border-bottom:3px solid #5d91b8;padding-bottom:12px}.summary{display:flex;gap:20px;margin:30px 0}.card{border:1px solid #dfe7ed;border-radius:12px;padding:20px;min-width:180px}.card strong{font-size:32px}</style></head>
    <body><h1>Laporan Rekam Medis Ibu Hamil</h1><p>Tanggal cetak: ${new Date().toLocaleDateString("id-ID")}</p>
    <div class="summary"><div class="card">Total Ibu Hamil<strong>${total}</strong></div><div class="card">Risiko Tinggi<strong>${risk}</strong></div></div>
    <p>Laporan ringkas dashboard BumpiCare.</p></body></html>`);
  reportWindow.document.close();
  reportWindow.focus();
  reportWindow.print();
});

document.querySelector("#anc-form [name='hpht']").addEventListener("change", (event) => {
  const result = calculatePregnancy(event.target.value);
  document.querySelector("#anc-form [name='hpl']").value = result.hpl;
  document.querySelector("#anc-form [name='pregnancy_age']").value = result.age;
});
document.querySelector("#register-form [name='hpht']").addEventListener("change", (event) => {
  document.querySelector("#register-form [name='hpl']").value = calculatePregnancy(event.target.value).hpl;
});

const mobileMenuButton = document.getElementById("mobile-menu-button");
const sidebar = document.getElementById("sidebar");

mobileMenuButton.addEventListener("click", () => {
  sidebar.classList.toggle("open");
  mobileMenuButton.setAttribute(
    "aria-label",
    sidebar.classList.contains("open") ? "Tutup menu" : "Buka menu"
  );
});

document.querySelectorAll(".sidebar-menu button").forEach((button) => {
  button.addEventListener("click", () => {
    sidebar.classList.remove("open");
  });
});
