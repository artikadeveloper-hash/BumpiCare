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
  if (slideId === "checkups") {
    loadCheckups();
    updatePregnancyAgeForRequest();
  }
  if (slideId === "charts") loadCharts();
  if (slideId === "risk") loadRisk();
  if (slideId === "profile") loadProfile();
  if (slideId === "anc") loadPregnancy();
  if (slideId === "mother-report") loadMotherReport();
  if (slideId === "mother-history") loadMotherHistory();
  if (slideId === "bidan-report") loadBidanReport();
  if (slideId === "bidan-checkups") prepareBidanPatientViews("bidan-patient-select", "bidan-checkup-detail");
  if (slideId === "bidan-charts") prepareBidanCharts();
  if (slideId === "bidan-history") prepareBidanPatientViews("bidan-history-patient", "bidan-history-content");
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
  document.getElementById("checkup-form").style.display = role === "ibu" ? "" : "none";

  showSlide(role === "bidan" ? "bidan" : "dashboard");
  if (role === "ibu") {
    document.getElementById("lblDashName").textContent = `Halo, Ibu ${name}`;
  }
}

async function logout() {
  Object.assign(state, { role: null, patientId: null, patientName: null });
  clearInterval(notificationTimer);
  try {
    await Api.logout();
  } catch (error) {
    console.warn("Sesi Supabase belum dapat ditutup:", error);
  }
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
  const errorBox = document.getElementById("mother-login-error");
  errorBox.textContent = "";
  errorBox.classList.remove("visible");
  button.dataset.originalText ||= button.textContent;
  setLoginLoading(button, true);
  try {
    const result = await Api.login({
      role: "ibu",
      email: document.getElementById("mother-email").value,
      password: document.getElementById("mother-password").value
    });
    enterApp(result.role, result.name, result.id);
    loadNotifications();
  } catch (error) {
    errorBox.textContent = error.message || "Email atau password tidak valid";
    errorBox.classList.add("visible");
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
  const errorBox = document.getElementById("bidan-login-error");
  errorBox.textContent = "";
  errorBox.classList.remove("visible");
  button.dataset.originalText ||= button.textContent;
  setLoginLoading(button, true);
  try {
    const result = await Api.login({
      role: "bidan",
      email: document.getElementById("bidan-email").value,
      password: document.getElementById("bidan-password").value
    });
    enterApp(result.role, result.name, null);
    loadNotifications();
  } catch (error) {
    errorBox.textContent = error.message || "Email atau password bidan tidak valid";
    errorBox.classList.add("visible");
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
  if (!["bidan", "ibu"].includes(state.role)) return alert("Silakan masuk terlebih dahulu");
  if (!state.patientId) return alert("Data ibu hamil belum terhubung");

  const payload = Object.fromEntries(new FormData(event.target).entries());
  if (state.role === "ibu") {
    const complaints = new FormData(event.target).getAll("complaints");
    if (!complaints.length) return showToast("Pilih minimal satu keluhan atau 'Tidak ada keluhan'.", "error");
    payload.complaints = JSON.stringify(complaints);
    ["pregnancy_age_weeks"].forEach((key) => {
      payload[key] = payload[key] === "" ? null : Number(payload[key]);
    });
    payload.treatment = `Menunggu tindak lanjut bidan.${payload.treatment ? ` Catatan ibu: ${payload.treatment}` : ""}`;
  } else {
    ["weight", "blood_sugar", "hemoglobin", "trimester"].forEach((key) => {
      payload[key] = payload[key] === "" ? null : Number(payload[key]);
    });
  }

  async function updatePregnancyAgeForRequest() {
    if (!state.patientId) return;
    const data = await Api.getPatient(state.patientId);
    const hpht = data.pregnancy?.hpht;
    const input = document.querySelector("#checkup-form [name='pregnancy_age_weeks']");
    if (!hpht || !input) return;
    const days = Math.max(0, Math.floor((Date.now() - new Date(`${hpht}T00:00:00`).getTime()) / 86400000));
    input.value = Math.min(42, Math.max(1, Math.floor(days / 7)));
  }

  try {
    await Api.createCheckup(state.patientId, payload);
    event.target.reset();
    await loadCheckups();
    showToast("Pengajuan berhasil dikirim ke bidan.", "success");
  } catch (error) {
    showToast(error.message.includes("permission denied")
      ? "Akses data kehamilan ditolak. Jalankan migrasi Supabase terbaru dan refresh halaman."
      : error.message, "error");
  }
}

async function loadCheckups() {
  if (!state.patientId) return;
  const data = await Api.getPatient(state.patientId);
  const container = document.getElementById("checkup-history");
  container.innerHTML = data.checkups.length
    ? data.checkups.map((item) => `
      <div class="history-item">
        <strong>${formatDate(item.created_at)}</strong>
        <div>Berat: ${item.weight || "-"} kg | Tensi: ${item.blood_pressure || "-"}</div>
        <div>Keluhan: ${formatComplaintText(item.complaints)}</div>
        <div>Penanganan: ${item.treatment || "-"}</div>
      </div>`).join("")
    : "<p>Belum ada pemeriksaan.</p>";
}

async function loadMotherReport() {
  if (!state.patientId) return;
  const container = document.getElementById("mother-report-content");
  container.innerHTML = '<div class="card report-loading">Memuat laporan kehamilan...</div>';
  try {
    const data = await Api.getPatient(state.patientId);
    const latest = data.checkups[0];
    const pregnancy = data.pregnancy;
    const risk = await Api.getRisk(state.patientId);
    container.innerHTML = `
      <article class="card report-card">
        <i class="fa-solid fa-calendar-days"></i>
        <span>Usia Kehamilan</span>
        <strong>${pregnancy?.pregnancy_age || "Belum diisi"}</strong>
        <small>HPHT: ${pregnancy?.hpht ? formatDate(pregnancy.hpht) : "-"}</small>
      </article>
      <article class="card report-card">
        <i class="fa-solid fa-heart-pulse"></i>
        <span>Status Risiko</span>
        <strong class="risk-${risk.level === "Tinggi" ? "high" : risk.level === "Sedang" ? "medium" : "low"}">${risk.level}</strong>
        <small>Skor: ${risk.score}</small>
      </article>
      <article class="card report-card">
        <i class="fa-solid fa-weight-scale"></i>
        <span>Berat Terakhir</span>
        <strong>${latest?.weight ? `${latest.weight} kg` : "-"}</strong>
        <small>${latest ? formatDate(latest.created_at) : "Belum ada pemeriksaan"}</small>
      </article>
      <article class="card report-card">
        <i class="fa-solid fa-gauge-high"></i>
        <span>Tensi Terakhir</span>
        <strong>${latest?.blood_pressure || "-"}</strong>
        <small>Nilai terakhir tercatat</small>
      </article>
      <article class="card report-card">
        <i class="fa-solid fa-ruler"></i>
        <span>LiLA</span>
        <strong>${latest?.muac_cm ? `${latest.muac_cm} cm` : "-"}</strong>
        <small>${latest?.muac_cm && latest.muac_cm < 23.5 ? "KEK" : "Normal / belum dinilai"}</small>
      </article>
      <article class="card report-card">
        <i class="fa-solid fa-person-pregnant"></i>
        <span>TFU</span>
        <strong>${latest?.fundus_height_cm ? `${latest.fundus_height_cm} cm` : "-"}</strong>
        <small>Tinggi fundus uteri</small>
      </article>
      <article class="card report-card">
        <i class="fa-solid fa-heart"></i>
        <span>DJJ</span>
        <strong>${latest?.fetal_heart_rate_bpm ? `${latest.fetal_heart_rate_bpm} bpm` : "-"}</strong>
        <small>Zona aman 120-160 bpm</small>
      </article>
      <article class="card report-card">
        <i class="fa-solid fa-droplet"></i>
        <span>Hemoglobin</span>
        <strong>${latest?.hemoglobin ? `${latest.hemoglobin} g/dL` : "-"}</strong>
        <small>${latest?.hemoglobin && latest.hemoglobin < 11 ? "Anemia" : "Normal / belum dinilai"}</small>
      </article>
      <article class="card report-summary">
        <h3>Ringkasan Terbaru</h3>
        <p><strong>Keluhan:</strong> ${latest?.complaints || "Belum ada keluhan tercatat"}</p>
        <p><strong>Tindak lanjut:</strong> ${latest?.treatment || "Belum ada tindak lanjut"}</p>
      </article>`;
  } catch (error) {
    container.innerHTML = `<div class="card report-error">${error.message}</div>`;
  }
}

async function loadMotherHistory() {
  if (!state.patientId) return;
  const container = document.getElementById("mother-history-content");
  try {
    const data = await Api.getPatient(state.patientId);
    window.motherHistoryData = data.checkups || [];
    populateHistoryFilters("mother-history-year", "mother-history-month");
    renderMotherHistory();
  } catch (error) {
    container.innerHTML = `<p class="report-error">${error.message}</p>`;
  }
}

function renderMotherHistory() {
  const container = document.getElementById("mother-history-content");
  const year = document.getElementById("mother-history-year").value;
  const month = document.getElementById("mother-history-month").value;
  const checkups = filterHistoryByPeriod(window.motherHistoryData || [], year, month);
  container.innerHTML = checkups.length
      ? checkups.map((item) => `
        <article class="timeline-item">
          <div class="timeline-dot"></div>
          <time>${formatDate(item.created_at)}</time>
          <h4><span class="history-source source-ibu"><i class="fa-solid fa-person-pregnant"></i> Ibu Hamil</span>${item.request_type ? "Pengajuan Pemeriksaan" : "Pemeriksaan"}</h4>
          <p>Berat: ${item.weight || "-"} kg | Tensi: ${item.blood_pressure || "-"}</p>
          <p>${formatComplaintText(item.complaints)}</p>
          <small>${item.treatment || "Menunggu tindak lanjut bidan"}</small>
        </article>`).join("")
      : '<div class="empty-state"><i class="fa-solid fa-clock-rotate-left"></i><p>Belum ada riwayat pemantauan atau pemeriksaan.</p></div>';

  let notificationTimer;

  async function loadNotifications() {
    const panelList = document.getElementById("notification-list");
    const badge = document.getElementById("notification-count");
    if (!state.role) return;

    try {
      let notifications = [];
      if (state.role === "ibu") {
        const data = await Api.getPatient(state.patientId);
        notifications = data.checkups
          .filter((item) => item.treatment && !/^Menunggu tindak lanjut bidan/i.test(item.treatment))
          .slice(0, 8)
          .map((item) => ({
            title: "Tindak lanjut dari Bidan",
            message: item.treatment,
            time: item.created_at
          }));
      } else {
        const patients = await Api.getPatients();
        const records = await Promise.all(patients.map(async (patient) => {
          const data = await Api.getPatient(patient.id);
          return data.checkups
            .filter((item) => item.request_type || item.request_datetime)
            .map((item) => ({
              title: `Pengajuan dari ${patient.mother_name}`,
              message: formatComplaintText(item.complaints),
              time: item.created_at
            }));
        }));
        notifications = records.flat().sort((a, b) => new Date(b.time) - new Date(a.time)).slice(0, 8);
      }

      badge.textContent = notifications.length;
      badge.classList.toggle("has-notifications", notifications.length > 0);
      panelList.innerHTML = notifications.length
        ? notifications.map((item) => `
          <article class="notification-item">
            <i class="fa-solid ${state.role === "ibu" ? "fa-user-nurse" : "fa-person-pregnant"}"></i>
            <div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.message)}</p><time>${formatDate(item.time)}</time></div>
          </article>`).join("")
        : '<p class="notification-empty">Belum ada notifikasi baru.</p>';
    } catch (error) {
      panelList.innerHTML = `<p class="notification-empty">Notifikasi belum dapat dimuat: ${escapeHtml(error.message)}</p>`;
    }

    clearInterval(notificationTimer);
    notificationTimer = setInterval(loadNotifications, 30000);
  }
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

function formatComplaintText(value) {
  if (!value) return "-";
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.join(", ") : value;
  } catch {
    return value;
  }
}

function showToast(message, type = "info") {
  let toast = document.getElementById("app-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "app-toast";
    toast.className = "app-toast";
    document.body.appendChild(toast);
  }
  toast.className = `app-toast visible ${type}`;
  toast.innerHTML = `<i class="fa-solid ${type === "success" ? "fa-circle-check" : "fa-circle-exclamation"}"></i><span>${message}</span>`;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("visible"), 4200);
}

let combinedChart;
let fetalChart;
let clinicalChart;

async function loadCharts() {
  if (!state.patientId) return;
  const data = await Api.getPatient(state.patientId);
  const checkups = [...data.checkups].reverse();
  const labels = checkups.map((item, index) => formatDate(item.created_at) || `Pemeriksaan ${index + 1}`);
  const systolic = checkups.map((item) => Number(item.blood_pressure?.split("/")[0]) || null);
  const diastolic = checkups.map((item) => Number(item.blood_pressure?.split("/")[1]) || null);
  const weights = checkups.map((item) => item.weight);

  combinedChart?.destroy();
  fetalChart?.destroy();
  clinicalChart?.destroy();
  combinedChart = new Chart(document.getElementById("chart-combined"), {
    type: "line",
    data: { labels, datasets: [
      { label: "Sistolik", data: systolic, borderColor: "#19385f", backgroundColor: "#19385f", tension: .25, yAxisID: "y" },
      { label: "Diastolik", data: diastolic, borderColor: "#dc3545", backgroundColor: "#dc3545", tension: .25, yAxisID: "y" },
      { label: "Berat Badan (kg)", data: weights, borderColor: "#e98f3f", backgroundColor: "#e98f3f", tension: .25, yAxisID: "yWeight" }
    ] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { position: "bottom" } },
      scales: {
        y: { position: "left", title: { display: true, text: "Tensi (mmHg)" }, grid: { color: "#e6edf2" } },
        yWeight: { position: "right", title: { display: true, text: "Berat (kg)" }, grid: { drawOnChartArea: false } },
        x: { grid: { color: "#edf2f5" } }
      }
    }
  });
  fetalChart = new Chart(document.getElementById("chart-fetal"), {
    type: "line",
    data: { labels, datasets: [
      { label: "TFU (cm)", data: checkups.map((item) => item.fundus_height_cm), borderColor: "#315d82", yAxisID: "y", tension: .25 },
      { label: "DJJ (bpm)", data: checkups.map((item) => item.fetal_heart_rate_bpm), borderColor: "#d95c63", yAxisID: "yFetal", tension: .25 }
    ] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: {
        y: { position: "left", title: { display: true, text: "TFU (cm)" } },
        yFetal: { position: "right", min: 60, max: 220, title: { display: true, text: "DJJ (bpm)" }, grid: { drawOnChartArea: false } }
      }
    }
  });
  clinicalChart = new Chart(document.getElementById("chart-clinical"), {
    type: "line",
    data: { labels, datasets: [
      { label: "LiLA (cm)", data: checkups.map((item) => item.muac_cm), borderColor: "#2f9d78", yAxisID: "y", tension: .25 },
      { label: "Hemoglobin (g/dL)", data: checkups.map((item) => item.hemoglobin), borderColor: "#b47e27", yAxisID: "yClinical", tension: .25 }
    ] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: {
        y: { position: "left", min: 10, title: { display: true, text: "LiLA (cm)" } },
        yClinical: { position: "right", min: 5, title: { display: true, text: "Hb (g/dL)" }, grid: { drawOnChartArea: false } }
      }
    }
  });
}

async function loadRisk() {
  if (!state.patientId) return;
  const risk = await Api.getRisk(state.patientId);
  const riskClass = risk.level === "Sangat Tinggi" ? "risk-critical" :
    risk.level === "Tinggi" ? "risk-high" : "risk-low";
  document.getElementById("risk-output").innerHTML = `
    <h3>Status Risiko: <span class="${riskClass}">${risk.level}</span></h3>
    <p>Skor: ${risk.score}</p>
    ${risk.reasons.length ? `<ul>${risk.reasons.map((reason) => `<li>${reason}</li>`).join("")}</ul>` : "<p>Tidak ada faktor risiko yang terdeteksi.</p>"}
    ${risk.level === "Sangat Tinggi" ? '<div class="risk-emergency"><strong>Peringatan Darurat</strong><p>Segera hubungi bidan atau fasilitas kesehatan terdekat.</p><a href="tel:+6287785514574">Hubungi Bidan Cecil</a></div>' : ""}`;
}

async function loadBidanDashboard() {
  if (state.role !== "bidan") return;
  try {
    const [stats, patients] = await Promise.all([Api.getStats(), Api.getPatients()]);
    document.getElementById("bidan-total").textContent = stats.total;
    document.getElementById("bidan-risk").textContent = stats.highRisk;
    window.bidanPatients = patients;
    renderPatientList();
  } catch (error) {
    window.bidanPatients = [];
    renderPatientList(error.message);
  }
}

function renderPatientList(errorMessage = "") {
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
    : `<div class="empty-state"><i class="fa-solid fa-users"></i><p>${errorMessage ? `Data pasien gagal dimuat: ${errorMessage}` : "Belum ada pasien terdaftar atau data belum sinkron."}</p></div>`;
}

function populateBidanSelect(selectId) {
  const input = document.getElementById(selectId);
  if (!input) return;
  const datalistId = {
    "bidan-patient-select": "bidan-patient-options",
    "bidan-chart-patient": "bidan-chart-options",
    "bidan-history-patient": "bidan-history-options"
  }[selectId];
  const datalist = document.getElementById(datalistId);
  if (!datalist) return;
  datalist.innerHTML = (window.bidanPatients || []).map((patient) =>
    `<option value="${escapeHtml(patient.mother_name)}"></option>`
  ).join("");
}

async function loadBidanReport() {
  const container = document.getElementById("bidan-report-content");
  if (!window.bidanPatients) await loadBidanDashboard();
  const patients = window.bidanPatients || [];
  const patientDetails = await Promise.all(patients.map(async (patient) => {
    try {
      const data = await Api.getPatient(patient.id);
      return { patient, data };
    } catch {
      return { patient, data: { checkups: [], pregnancy: null } };
    }
  }));
  const totalCheckups = patientDetails.reduce((sum, item) => sum + item.data.checkups.length, 0);
  const totalRequests = patientDetails.reduce((sum, item) =>
    sum + item.data.checkups.filter((checkup) => checkup.request_type || checkup.request_datetime).length, 0);
  container.innerHTML = patients.length
    ? `
      <article class="card report-card"><i class="fa-solid fa-person-pregnant"></i><span>Total Ibu Hamil</span><strong>${patients.length}</strong></article>
      <article class="card report-card"><i class="fa-solid fa-stethoscope"></i><span>Total Pemeriksaan</span><strong>${totalCheckups}</strong></article>
      <article class="card report-card"><i class="fa-solid fa-paper-plane"></i><span>Pengajuan Masuk</span><strong>${totalRequests}</strong></article>
      <article class="card report-summary">
        <h3>Ringkasan Rekam Medis</h3>
        ${patientDetails.map(({ patient, data }) => `
          <div class="report-patient-row">
            <div><strong>${escapeHtml(patient.mother_name)}</strong><small>HPHT: ${patient.hpht || "-"} | Gravida: ${patient.gravida || "-"} | Para: ${patient.para || "-"}</small></div>
            <span class="report-count">${data.checkups.length} pemeriksaan</span>
          </div>`).join("")}
      </article>`
    : '<div class="card report-error">Belum ada data ibu hamil untuk dibuatkan laporan.</div>';
}

async function prepareBidanPatientViews(selectId, targetId) {
  populateBidanSelect(selectId);
  const input = document.getElementById(selectId);
  const target = document.getElementById(targetId);
  if (!window.bidanPatients) await loadBidanDashboard();
  populateBidanSelect(selectId);
  input.onchange = input.oninput = async () => {
    const patient = findBidanPatient(input.value);
    if (!patient) {
      target.innerHTML = "";
      return;
    }
    state.patientId = Number(patient.id);
    if (targetId === "bidan-checkup-detail") {
      const data = await Api.getPatient(state.patientId);
      target.innerHTML = `
        <div class="history-item"><strong>${data.patient.mother_name}</strong><p>Riwayat pemeriksaan: ${data.checkups.length} catatan</p></div>
        <div id="bidan-selected-history">${renderCheckupHistory(data.checkups)}</div>
        <form id="bidan-selected-checkup-form" class="card">
          <h3>Tambah Pemeriksaan</h3>
          <div class="row">
            <label>Berat Badan (kg)<input name="weight" type="number" step="0.1"></label>
            <label>Tensi<input name="blood_pressure" placeholder="120/80"></label>
          </div>
          <div class="row">
            <label>LiLA (cm)<input name="muac_cm" type="number" step="0.1"></label>
            <label>TFU (cm)<input name="fundus_height_cm" type="number" step="0.1"></label>
          </div>
          <div class="row">
            <label>DJJ (bpm)<input name="fetal_heart_rate_bpm" type="number" min="60" max="220"></label>
            <label>Hemoglobin (g/dL)<input name="hemoglobin" type="number" step="0.1"></label>
          </div>
          <label>Keluhan<textarea name="complaints" rows="2"></textarea></label>
          <label>Penanganan<textarea name="treatment" rows="2"></textarea></label>
          <button class="btn btn-petugas" type="submit">Simpan Pemeriksaan</button>
        </form>`;
      document.getElementById("bidan-selected-checkup-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const payload = Object.fromEntries(new FormData(event.target).entries());
        payload.weight = payload.weight === "" ? null : Number(payload.weight);
        ["muac_cm", "fundus_height_cm", "fetal_heart_rate_bpm", "hemoglobin"].forEach((key) => {
          payload[key] = payload[key] === "" ? null : Number(payload[key]);
        });
        await Api.createCheckup(state.patientId, payload);
        showToast("Pemeriksaan berhasil disimpan.", "success");
        event.target.reset();
        await prepareBidanPatientViews(selectId, targetId);
      });
    } else {
      const data = await Api.getPatient(state.patientId);
      window.bidanHistoryData = data.checkups || [];
      populateHistoryFilters("bidan-history-year", "bidan-history-month");
      renderBidanHistory();
    }
  };
}

function populateHistoryFilters(yearId, monthId) {
  const yearSelect = document.getElementById(yearId);
  const monthSelect = document.getElementById(monthId);
  const source = yearId === "mother-history-year"
    ? window.motherHistoryData || []
    : window.bidanHistoryData || [];
  const years = [...new Set(source.map((item) => new Date(item.created_at).getFullYear()).filter(Number.isFinite))].sort((a, b) => b - a);
  yearSelect.innerHTML = '<option value="">Semua Tahun</option>' + years.map((year) => `<option value="${year}">${year}</option>`).join("");
  monthSelect.innerHTML = '<option value="">Semua Bulan</option>' +
    Array.from({ length: 12 }, (_, index) => `<option value="${index + 1}">${new Date(2000, index, 1).toLocaleDateString("id-ID", { month: "long" })}</option>`).join("");
}

function filterHistoryByPeriod(records, year, month) {
  return records.filter((item) => {
    const date = new Date(item.created_at);
    return (!year || date.getFullYear() === Number(year)) &&
      (!month || date.getMonth() + 1 === Number(month));
  });
}

function renderBidanHistory() {
  const year = document.getElementById("bidan-history-year").value;
  const month = document.getElementById("bidan-history-month").value;
  document.getElementById("bidan-history-content").innerHTML =
    renderCheckupHistory(filterHistoryByPeriod(window.bidanHistoryData || [], year, month));
}

function renderCheckupHistory(checkups) {
  return checkups.length ? checkups.map((item) => `
    <div class="history-item">
      <strong>${formatDate(item.created_at)}</strong>
      <span class="history-source ${item.request_type || item.request_datetime ? "source-ibu" : "source-bidan"}">
        <i class="fa-solid ${item.request_type || item.request_datetime ? "fa-person-pregnant" : "fa-user-nurse"}"></i>
        ${item.request_type || item.request_datetime ? "Ibu Hamil" : "Bidan"}
      </span>
      <div>BB: ${item.weight || "-"} kg | Tensi: ${item.blood_pressure || "-"}</div>
      <div>${formatComplaintText(item.complaints)}</div>
      <small>${item.treatment || "Menunggu tindak lanjut"}</small>
    </div>`).join("") : '<div class="empty-state"><p>Belum ada riwayat pemeriksaan.</p></div>';
}

let bidanCombinedChart;
let bidanFetalChart;
let bidanClinicalChart;

async function prepareBidanCharts() {
  populateBidanSelect("bidan-chart-patient");
  const input = document.getElementById("bidan-chart-patient");
  input.onchange = input.oninput = async () => {
    const patient = findBidanPatient(input.value);
    if (!patient) return;
    const data = await Api.getPatient(Number(patient.id));
    const checkups = [...data.checkups].reverse();
    const labels = checkups.map((_, index) => `Pemeriksaan ${index + 1}`);
    bidanCombinedChart?.destroy();
    bidanFetalChart?.destroy();
    bidanClinicalChart?.destroy();
    bidanCombinedChart = new Chart(document.getElementById("bidan-chart-combined"), {
      type: "line",
      data: { labels, datasets: [
        { label: "Sistolik", data: checkups.map((i) => Number(i.blood_pressure?.split("/")[0]) || null), borderColor: "#19385f", yAxisID: "y", tension: .25 },
        { label: "Diastolik", data: checkups.map((i) => Number(i.blood_pressure?.split("/")[1]) || null), borderColor: "#dc3545", yAxisID: "y", tension: .25 },
        { label: "Berat Badan (kg)", data: checkups.map((i) => i.weight), borderColor: "#e98f3f", yAxisID: "yWeight", tension: .25 }
      ] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { position: "bottom" } },
        scales: {
          y: { position: "left", title: { display: true, text: "Tensi (mmHg)" }, grid: { color: "#e6edf2" } },
          yWeight: { position: "right", title: { display: true, text: "Berat (kg)" }, grid: { drawOnChartArea: false } },
          x: { grid: { color: "#edf2f5" } }
        }
      }
    });
    bidanFetalChart = new Chart(document.getElementById("bidan-chart-fetal"), {
      type: "line",
      data: { labels, datasets: [
        { label: "TFU (cm)", data: checkups.map((i) => i.fundus_height_cm), borderColor: "#315d82", yAxisID: "y", tension: .25 },
        { label: "DJJ (bpm)", data: checkups.map((i) => i.fetal_heart_rate_bpm), borderColor: "#d95c63", yAxisID: "yFetal", tension: .25 }
      ] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } }, scales: {
        y: { position: "left", title: { display: true, text: "TFU (cm)" } },
        yFetal: { position: "right", min: 60, max: 220, title: { display: true, text: "DJJ (bpm)" }, grid: { drawOnChartArea: false } }
      } }
    });
    bidanClinicalChart = new Chart(document.getElementById("bidan-chart-clinical"), {
      type: "line",
      data: { labels, datasets: [
        { label: "LiLA (cm)", data: checkups.map((i) => i.muac_cm), borderColor: "#2f9d78", yAxisID: "y", tension: .25 },
        { label: "Hemoglobin (g/dL)", data: checkups.map((i) => i.hemoglobin), borderColor: "#b47e27", yAxisID: "yClinical", tension: .25 }
      ] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } }, scales: {
        y: { position: "left", min: 10, title: { display: true, text: "LiLA (cm)" } },
        yClinical: { position: "right", min: 5, title: { display: true, text: "Hb (g/dL)" }, grid: { drawOnChartArea: false } }
      } }
    });
  };
}

function findBidanPatient(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized) return null;
  return (window.bidanPatients || []).find((patient) =>
    patient.mother_name.toLowerCase() === normalized
  ) || (window.bidanPatients || []).find((patient) =>
    patient.mother_name.toLowerCase().includes(normalized)
  ) || null;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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
        <span class="history-source ${item.request_type || item.request_datetime ? "source-ibu" : "source-bidan"}">
          <i class="fa-solid ${item.request_type || item.request_datetime ? "fa-person-pregnant" : "fa-user-nurse"}"></i>
          ${item.request_type || item.request_datetime ? "Ibu Hamil" : "Bidan"}
        </span>
        <div>BB: ${item.weight || "-"} kg | Tensi: ${item.blood_pressure || "-"}</div>
        <div>Keluhan: ${formatComplaintText(item.complaints)} | Penanganan: ${item.treatment || "-"}</div>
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
      <div class="row">
        <label>LiLA (cm)<input name="muac_cm" type="number" step="0.1"></label>
        <label>TFU (cm)<input name="fundus_height_cm" type="number" step="0.1"></label>
      </div>
      <div class="row">
        <label>DJJ (bpm)<input name="fetal_heart_rate_bpm" type="number" min="60" max="220"></label>
        <label>Suhu (°C)<input name="temperature_c" type="number" step="0.1"></label>
      </div>
      <div class="row">
        <label>Nadi (bpm)<input name="pulse_bpm" type="number"></label>
        <label>Protein Urine<select name="urine_protein"><option>Negatif</option><option>Positif</option></select></label>
      </div>
      <div class="row">
        <label>Glukosa Urine<select name="urine_glucose"><option>Negatif</option><option>Positif</option></select></label>
        <label>Golongan Rhesus<select name="blood_rhesus"><option>Positif (+)</option><option>Negatif (-)</option></select></label>
      </div>
      <div class="row">
        <label>HIV<input name="hiv_screening" placeholder="Negatif / Positif / Belum"></label>
        <label>Sifilis (RPR/TP)<input name="syphilis_screening" placeholder="Negatif / Positif / Belum"></label>
      </div>
      <div class="row">
        <label>HBsAg<input name="hepatitis_b_screening" placeholder="Negatif / Positif / Belum"></label>
        <label>USG<input name="usg_note" placeholder="Keterangan USG"></label>
      </div>
      <div class="row">
        <label>Malaria<input name="malaria_screening" placeholder="Negatif / Positif / Belum"></label>
        <label>Skrining TBC<input name="tb_screening" placeholder="Negatif / Gejala / Belum"></label>
      </div>
      <div class="row">
        <label>Status Imunisasi Td<input name="immunization_status" placeholder="T1-T5 / Belum"></label>
        <label>PMT / Suplementasi<input name="pmt_status" placeholder="Tidak / Diberikan"></label>
      </div>
      <div class="row">
        <label>Tablet Zat Besi/Folat<input name="iron_folate_tablets" type="number" min="0"></label>
        <label>Kalsium<input name="calcium_supplement" placeholder="Tidak / Diberikan"></label>
      </div>
      <div class="row">
        <label>P4K<select name="p4k_status"><option>Belum</option><option>Selesai</option></select></label>
        <label>Skrining Mental<select name="mental_health_screening"><option>Belum</option><option>Normal</option><option>Perlu tindak lanjut</option></select></label>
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
  ["muac_cm", "fundus_height_cm", "fetal_heart_rate_bpm", "temperature_c", "pulse_bpm", "iron_folate_tablets"].forEach((key) => {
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
document.getElementById("mother-password").addEventListener("keydown", (event) => {
  if (event.key === "Enter") loginMother();
});
document.getElementById("mother-register-form").addEventListener("submit", registerMother);
document.getElementById("whatsapp-otp-button").addEventListener("click", requestWhatsAppOtp);
document.getElementById("mother-register-toggle").addEventListener("click", () => {
  const form = document.getElementById("mother-register-form");
  form.style.display = form.style.display === "none" ? "block" : "none";
});
document.getElementById("bidan-login-button").addEventListener("click", loginBidan);
document.getElementById("bidan-password").addEventListener("keydown", (event) => {
  if (event.key === "Enter") loginBidan();
});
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

document.getElementById("mother-history-year").addEventListener("change", renderMotherHistory);
document.getElementById("mother-history-month").addEventListener("change", renderMotherHistory);
document.getElementById("bidan-history-year").addEventListener("change", renderBidanHistory);
document.getElementById("bidan-history-month").addEventListener("change", renderBidanHistory);

document.getElementById("notification-toggle").addEventListener("click", () => {
  const panel = document.getElementById("notification-panel");
  panel.classList.toggle("open");
  if (panel.classList.contains("open")) loadNotifications();
});
document.getElementById("notification-close").addEventListener("click", () => {
  document.getElementById("notification-panel").classList.remove("open");
});

const aboutModal = document.getElementById("about-modal");
function openAboutModal() {
  aboutModal.classList.add("open");
  document.body.classList.add("modal-open");
  document.getElementById("about-close").focus();
}
document.getElementById("about-sidebar-button").addEventListener("click", openAboutModal);
document.getElementById("about-sidebar-button-bidan").addEventListener("click", openAboutModal);
document.getElementById("about-close").addEventListener("click", closeAboutModal);
aboutModal.addEventListener("click", (event) => {
  if (event.target === aboutModal) closeAboutModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && aboutModal.classList.contains("open")) closeAboutModal();
});

function closeAboutModal() {
  aboutModal.classList.remove("open");
  document.body.classList.remove("modal-open");
  document.querySelector(".sidebar-menu button:not([style*='display: none'])")?.focus();
}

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
