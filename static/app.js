// RealWaste Sorter front end. Nothing is classified automatically: only the
// "Classify image" button or a click on a test photo sends a photo to POST /api/predict.
const COLOURS = JSON.parse(document.getElementById("class-colours").textContent);
const METRICS = JSON.parse(document.getElementById("model-metrics").textContent || "{}") || {};
const $ = (id) => document.getElementById(id);
const input = $("image"), zone = $("dropzone"), preview = $("preview");
const fileBar = $("file-bar"), classifyBtn = $("classify-btn"), resultBody = $("result-body");
const latency = $("latency"), toast = $("toast");
const pct = (v, d = 1) => (v * 100).toFixed(d);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const colour = (n) => COLOURS[n] || "#64748b";
let selected = null;

/* ---------------- confidence threshold (0–100 %) ---------------- */
const thInput = $("threshold");
let THRESHOLD = (() => { try { const v = parseInt(localStorage.getItem("realwaste-threshold"), 10); return isNaN(v) ? 60 : Math.min(100, Math.max(0, v)); } catch (e) { return 60; } })();
function applyThreshold(v, redraw = true) {
  THRESHOLD = v;
  thInput.value = v;
  thInput.style.setProperty("--fill", v + "%");
  $("threshold-value").textContent = v + "%";
  $("legend-th").textContent = v + "%";
  try { localStorage.setItem("realwaste-threshold", String(v)); } catch (e) { /* ignore */ }
  if (!redraw) return;
  if (lastShown) renderResult(...lastShown, false);
  if (!$("view-dashboard").hidden) renderDashboard();
}
const above = (conf) => conf * 100 >= THRESHOLD;
let lastShown = null;   // last result, re-drawn when the interval level changes
let CI_LEVEL = 0.95;
try { CI_LEVEL = parseFloat(localStorage.getItem("realwaste-ci")) || 0.95; } catch (e) { /* storage blocked */ }

// Same linear-interpolation quantile as torch.quantile on the server.
function quantile(values, q) {
  const v = [...values].sort((a, b) => a - b);
  const pos = (v.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}
function intervalFor(r, name) {
  if (!r.views || !r.views[name]) return r.interval[name];
  const a = (1 - CI_LEVEL) / 2, p = r.probabilities[name];
  return [Math.min(quantile(r.views[name], a), p), Math.max(quantile(r.views[name], 1 - a), p)];  // always contains the headline value
}
function syncLevelButtons() {
  document.querySelectorAll("#ci-levels [data-level]").forEach((b) => {
    const on = Math.abs(parseFloat(b.dataset.level) - CI_LEVEL) < 1e-6;
    b.classList.toggle("active", on); b.setAttribute("aria-checked", on);
  });
}
document.querySelectorAll("#ci-levels [data-level]").forEach((b) => b.addEventListener("click", () => {
  CI_LEVEL = parseFloat(b.dataset.level);
  try { localStorage.setItem("realwaste-ci", String(CI_LEVEL)); } catch (e) { /* ignore */ }
  syncLevelButtons();
  if (lastShown) renderResult(...lastShown, false);
}));
syncLevelButtons();

function showToast(msg) {
  toast.textContent = msg; toast.hidden = false;
  clearTimeout(showToast.t); showToast.t = setTimeout(() => { toast.hidden = true; }, 4000);
}

/* ---------------- views ---------------- */
function showView(name) {
  document.querySelectorAll(".nav-tab").forEach((t) => t.classList.toggle("active", t.dataset.view === name));
  $("view-classify").hidden = name !== "classify";
  $("view-dashboard").hidden = name !== "dashboard";
  if (name === "dashboard") renderDashboard();
  history.replaceState(null, "", name === "dashboard" ? "#dashboard" : location.pathname);
}
document.querySelectorAll(".nav-tab").forEach((t) => t.addEventListener("click", () => showView(t.dataset.view)));
if (location.hash === "#dashboard") showView("dashboard");

/* ---------------- choosing a photo ---------------- */
function selectFile(file) {
  if (!file) return;
  selected = file;
  const isImage = file.type.startsWith("image/");
  const url = isImage ? URL.createObjectURL(file) : "";
  preview.src = url;
  zone.classList.toggle("has-file", isImage);
  $("file-thumb").src = url;
  $("file-thumb").style.visibility = isImage ? "visible" : "hidden";
  $("file-name").textContent = file.name;
  $("file-size").textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB · ready to classify`;
  fileBar.hidden = false;
  classifyBtn.disabled = false;
}

function clearFile() {
  selected = null; input.value = "";
  preview.removeAttribute("src");
  zone.classList.remove("has-file");
  fileBar.hidden = true; classifyBtn.disabled = true;
  document.querySelectorAll(".sample").forEach((b) => b.classList.remove("active"));
}

classifyBtn.disabled = true;
input.addEventListener("change", () => selectFile(input.files[0]));
$("browse").addEventListener("click", (e) => { e.stopPropagation(); input.click(); });
zone.addEventListener("click", () => { if (!zone.classList.contains("has-file")) input.click(); });
$("clear-file").addEventListener("click", clearFile);
let dragDepth = 0;
zone.addEventListener("dragenter", (e) => { e.preventDefault(); dragDepth++; zone.classList.add("drag"); });
zone.addEventListener("dragover", (e) => e.preventDefault());
zone.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; zone.classList.remove("drag"); } });
zone.addEventListener("drop", (e) => {
  e.preventDefault(); dragDepth = 0; zone.classList.remove("drag");
  if (e.dataTransfer.files.length) selectFile(e.dataTransfer.files[0]);
});
["dragover", "drop"].forEach((t) => window.addEventListener(t, (e) => { if (!zone.contains(e.target)) e.preventDefault(); }));

$("upload-form").addEventListener("submit", (e) => { e.preventDefault(); classify(selected); });

// A click on a test photo selects it AND classifies it straight away.
document.querySelectorAll(".sample").forEach((btn) => btn.addEventListener("click", async () => {
  if (classifyBtn.classList.contains("loading")) return;
  document.querySelectorAll(".sample").forEach((b) => b.classList.toggle("active", b === btn));
  const blob = await (await fetch(btn.dataset.src)).blob();
  selectTab("upload");
  selectFile(new File([blob], btn.dataset.name, { type: blob.type || "image/jpeg" }));
  classify(selected);
}));

/* ---------------- classifying ---------------- */
function skeleton() {
  resultBody.innerHTML = `<div class="skeleton"><div class="sk-img"></div><div style="width:60%"></div><div></div><div style="width:80%"></div></div>`;
}

async function classify(file) {
  if (!file) { showToast("Add a photo first, then press Classify image."); return; }
  const imgUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
  zone.classList.add("busy");
  classifyBtn.classList.add("loading"); classifyBtn.disabled = true;
  classifyBtn.querySelector(".btn-label").textContent = "Classifying…";
  skeleton(); latency.hidden = true;
  const form = new FormData();
  form.append("image", file, file.name);
  const t0 = performance.now();
  try {
    const res = await fetch("/api/predict", { method: "POST", body: form });
    const data = await res.json().catch(() => ({ error: "The server returned an unexpected response." }));
    if (!res.ok) { renderError(data.error); return; }
    renderResult(data, imgUrl, file.name);
    const round = Math.round(performance.now() - t0);
    latency.textContent = `${round} ms round trip`; latency.hidden = false;
    addHistory(data, file, imgUrl);
  } catch (err) {
    renderError("Could not reach the server. Check that the app is still running.");
  } finally {
    zone.classList.remove("busy");
    classifyBtn.classList.remove("loading"); classifyBtn.disabled = !selected;
    classifyBtn.querySelector(".btn-label").textContent = "Classify image";
  }
}

function renderError(message) {
  resultBody.innerHTML = `<div class="notice notice-error"><div><strong>Could not classify this input.</strong><span>${esc(message)}</span></div></div>`;
}

function renderResult(r, imgUrl, name, animate = true) {
  lastShown = [r, imgUrl, name];
  const c = colour(r.label);
  const [lo, hi] = intervalFor(r, r.label);
  const width = hi - lo;
  const level = above(r.confidence) ? ["pill-good", `Above ${THRESHOLD}% threshold`] : ["pill-low", `Below ${THRESHOLD}% threshold`];
  const stab = width < 0.1 ? ["pill-good", "Stable"] : width < 0.3 ? ["pill-mid", "Some variation"] : ["pill-low", "Unstable"];
  const truth = r.true_label
    ? `<div class="truth ${r.true_label === r.label ? "truth-ok" : "truth-bad"}">True label: ${esc(r.true_label)} · ${r.true_label === r.label ? "correct" : "incorrect"}</div>` : "";
  const caution = (!above(r.confidence) || width >= 0.3)
    ? `<div class="notice notice-warn"><div><strong>Treat this result with caution</strong><span>${above(r.confidence) ? "The confidence moves a lot between views of the photo." : `The confidence is below your ${THRESHOLD}% threshold.`} The photo may show something outside the 9 categories, several items, or a scene unlike the landfill photos it learned from. Check the top 3.</span></div></div>` : "";
  const w0 = (v) => (animate ? 0 : v);
  const rows = r.top3.map(([n, p]) => {
    const [l, h] = intervalFor(r, n);
    return `<div class="t-row"><span class="t-dot" style="background:${colour(n)}"></span><span>${esc(n)}</span>
      <span class="t-bar"><span style="width:${w0(pct(p))}%;background:${colour(n)}" data-w="${pct(p)}"></span><i class="t-ci" style="left:${pct(l)}%;width:${pct(h - l)}%" title="${Math.round(CI_LEVEL * 100)}% interval ${pct(l)}–${pct(h)}%"></i></span>
      <span class="t-pct">${pct(p)}%</span></div>`;
  }).join("");
  resultBody.innerHTML = `
    <div class="result" style="--accent:${c}">
      <div class="result-top"><img src="${imgUrl}" alt="Classified photo" class="thumb">
        <div><div class="eyebrow">Prediction</div><div class="label">${esc(r.label)}</div><div class="file">${esc(name)}</div>${truth}</div></div>
      <div class="conf">
        <div class="conf-row"><span>Confidence <strong>${pct(r.confidence)}%</strong></span><span class="pill ${level[0]}">${level[1]}</span></div>
        <div class="bar"><span style="width:${w0(pct(r.confidence))}%" data-w="${pct(r.confidence)}"></span><span class="ci" style="left:${pct(lo)}%;width:${pct(width)}%"></span><span class="th-mark" style="left:${THRESHOLD}%" title="Your threshold: ${THRESHOLD}%"></span></div>
        <div class="ci-text">${Math.round(CI_LEVEL * 100)}% interval over ${r.n_views} views: <strong>${pct(lo)}% – ${pct(hi)}%</strong><span class="pill ${stab[0]}">${stab[1]}</span></div>
      </div>
      ${caution}
      <div class="top3"><div class="eyebrow">Top 3 categories</div>${rows}</div>
      <div class="meta"><span>Model time on CPU: <strong>${r.time_ms.toFixed(0)} ms</strong></span><span>Check local recycling rules before you bin it.</span></div>
    </div>`;
  requestAnimationFrame(() => resultBody.querySelectorAll("[data-w]").forEach((el) => { el.style.width = el.dataset.w + "%"; }));
}

/* ---------------- history (kept in this browser) ---------------- */
const KEY = "realwaste-history";
function loadHistory() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
function saveHistory(h) { try { localStorage.setItem(KEY, JSON.stringify(h.slice(0, 60))); } catch (e) { /* storage full or blocked */ } }
let HISTORY = loadHistory();

function thumbOf(imgUrl) {
  return new Promise((resolve) => {
    if (!imgUrl) return resolve("");
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = c.height = 72;
      const s = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 72, 72);
      resolve(c.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = () => resolve("");
    img.src = imgUrl;
  });
}

async function addHistory(r, file, imgUrl) {
  HISTORY.unshift({ name: file.name, label: r.label, conf: r.confidence, ms: r.time_ms, at: Date.now(), thumb: await thumbOf(imgUrl) });
  saveHistory(HISTORY); updateCount();
}
function updateCount() { const n = $("nav-count"); n.textContent = HISTORY.length; n.hidden = HISTORY.length === 0; }
$("clear-history").addEventListener("click", () => { HISTORY = []; saveHistory(HISTORY); updateCount(); renderDashboard(); showToast("History cleared."); });
updateCount();

/* ---------------- dashboard ---------------- */
function hbars(el, items, max = 1, fmt = (v) => pct(v) + "%") {
  if (!items.length) { el.innerHTML = `<div class="empty-chart">No predictions yet.</div>`; return; }
  el.innerHTML = items.map((it) => `<div class="hb${it.chosen ? " chosen" : ""}"><span class="hb-name" title="${esc(it.name)}"><i style="background:${it.colour}"></i>${esc(it.name)}</span>
    <span class="hb-track"><span style="background:${it.colour}" data-w="${(it.value / max) * 100}"></span></span><span class="hb-val">${fmt(it.value)}</span></div>`).join("");
  requestAnimationFrame(() => el.querySelectorAll("[data-w]").forEach((s) => { s.style.width = s.dataset.w + "%"; }));
}

function renderDashboard() {
  const h = HISTORY, n = h.length;
  $("s-count").textContent = n;
  $("s-count-sub").textContent = n ? `last at ${new Date(h[0].at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "none yet";
  const avgConf = n ? h.reduce((a, x) => a + x.conf, 0) / n : 0;
  $("s-conf").textContent = n ? pct(avgConf) + "%" : "–";
  $("s-conf-sub").textContent = n ? `${h.filter((x) => !above(x.conf)).length} below the ${THRESHOLD}% threshold` : " ";
  $("s-speed").textContent = n ? Math.round(h.reduce((a, x) => a + x.ms, 0) / n) + " ms" : "–";
  const counts = {};
  h.forEach((x) => { counts[x.label] = (counts[x.label] || 0) + 1; });
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  $("s-top").textContent = sorted.length ? sorted[0][0] : "–";
  $("s-top-sub").textContent = sorted.length ? `${sorted[0][1]} of ${n} photos` : " ";

  hbars($("chart-categories"), sorted.map(([name, c]) => ({ name, value: c, colour: colour(name) })),
    sorted.length ? sorted[0][1] : 1, (v) => String(v));

  const recent = h.slice(0, 24).reverse();
  const colEl = $("chart-confidence");
  colEl.innerHTML = recent.length
    ? recent.map((x) => `<div class="col ${above(x.conf) ? "c-high" : "c-low"}" data-h="${pct(x.conf)}" data-tip="${esc(x.label)} · ${pct(x.conf)}%"></div>`).join("")
    : `<div class="empty-chart" style="width:100%">No predictions yet.</div>`;
  if (recent.length) colEl.insertAdjacentHTML("beforeend", `<div class="th-line" style="bottom:${THRESHOLD}%"><span>${THRESHOLD}%</span></div>`);
  requestAnimationFrame(() => colEl.querySelectorAll("[data-h]").forEach((c) => { c.style.height = c.dataset.h + "%"; }));

  const models = (METRICS.models || []).map((m) => ({ name: m.name.replace("ResNet-18 ", ""), value: m.macro_f1, chosen: m.chosen,
    colour: m.chosen ? "linear-gradient(90deg,#4f46e5,#0891b2)" : "#a5b4fc" }));
  hbars($("chart-models"), models);
  const pcs = Object.entries(METRICS.per_class_f1 || {}).sort((a, b) => b[1] - a[1]).map(([name, v]) => ({ name, value: v, colour: colour(name) }));
  hbars($("chart-classes"), pcs);

  $("history-body").innerHTML = h.map((x) => `<tr>
      <td><div class="h-photo">${x.thumb ? `<img src="${x.thumb}" alt="">` : ""}<span title="${esc(x.name)}">${esc(x.name)}</span></div></td>
      <td><span class="badge"><i style="background:${colour(x.label)}"></i>${esc(x.label)}</span></td>
      <td><span class="pill ${above(x.conf) ? "pill-good" : "pill-low"}">${pct(x.conf)}%</span></td>
      <td>${Math.round(x.ms)} ms</td>
      <td>${new Date(x.at).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td></tr>`).join("");
  $("history-empty").hidden = n > 0;
}

/* ---------------- upload / camera tabs ---------------- */
let stream = null;
async function startCamera() {
  const msg = $("camera-msg");
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    $("video").srcObject = stream; msg.hidden = true;
  } catch (e) {
    msg.hidden = false; msg.textContent = "Camera not available here. Use Upload instead, or allow camera access.";
  }
}
function stopCamera() { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }
function selectTab(name) {
  document.querySelectorAll(".tab[data-tab]").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
  document.querySelectorAll(".pane").forEach((p) => { p.hidden = p.dataset.pane !== name; });
  if (name === "camera") startCamera(); else stopCamera();
}
document.querySelectorAll(".tab[data-tab]").forEach((t) => t.addEventListener("click", () => selectTab(t.dataset.tab)));
$("snap").addEventListener("click", () => {
  const video = $("video");
  if (!stream || !video.videoWidth) { showToast("The camera is not ready yet."); return; }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  canvas.getContext("2d").drawImage(video, 0, 0);
  canvas.toBlob((blob) => { selectTab("upload"); selectFile(new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" })); }, "image/jpeg", 0.92);
});

/* ---------------- live model status ---------------- */
async function pollHealth() {
  const el = $("status"), text = $("status-text");
  try {
    const t0 = performance.now();
    const h = await (await fetch("/health", { cache: "no-store" })).json();
    const ok = h.status === "ok";
    el.className = "status " + (ok ? "status-ok" : "status-off");
    text.textContent = ok ? `Model online · ${Math.round(performance.now() - t0)} ms` : "Model offline";
  } catch (e) { el.className = "status status-off"; text.textContent = "Server unreachable"; }
}
pollHealth();
setInterval(pollHealth, 20000);

/* ---------------- threshold slider ---------------- */
thInput.addEventListener("input", () => applyThreshold(parseInt(thInput.value, 10)));
applyThreshold(THRESHOLD, false);
