// Real-time front end: every photo (upload, drop, camera or sample) is classified straight away
// through POST /api/predict, and the result card is updated without reloading the page.
const COLOURS = JSON.parse(document.getElementById("class-colours").textContent);
const $ = (id) => document.getElementById(id);
const input = $("image"), zone = $("dropzone"), preview = $("preview");
const fileBar = $("file-bar"), classifyBtn = $("classify-btn");
let selected = null;   // the photo waiting to be classified
const resultBody = $("result-body"), latency = $("latency"), toast = $("toast");
const historyBox = $("history"), historyList = $("history-list");
const pct = (v) => (v * 100).toFixed(1);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function showToast(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast.t);
  showToast.t = setTimeout(() => { toast.hidden = true; }, 4200);
}

function selectFile(file) {
  if (!file) return;
  selected = file;
  const isImage = file.type.startsWith("image/");
  const url = isImage ? URL.createObjectURL(file) : "";
  preview.src = url;
  zone.classList.toggle("has-file", isImage);
  $("file-thumb").src = url || "";
  $("file-thumb").style.visibility = isImage ? "visible" : "hidden";
  $("file-name").textContent = file.name;
  $("file-size").textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB · ready to classify`;
  fileBar.hidden = false;
  classifyBtn.disabled = false;
  classifyBtn.focus({ preventScroll: true });
}

function clearFile() {
  selected = null;
  input.value = "";
  preview.removeAttribute("src");
  zone.classList.remove("has-file");
  fileBar.hidden = true;
  classifyBtn.disabled = true;
  document.querySelectorAll(".sample").forEach((b) => b.classList.remove("active"));
}

function skeleton() {
  resultBody.innerHTML = `<div class="skeleton"><div class="sk-img"></div><div style="width:60%"></div>
    <div></div><div style="width:85%"></div><div style="width:70%"></div></div>`;
}

function renderError(message) {
  resultBody.innerHTML = `<div class="notice notice-error"><div><strong>Could not classify this input.</strong>
    <span>${esc(message)}</span></div></div>`;
}

function renderResult(r, imgUrl, name) {
  const c = COLOURS[r.label] || "#148a56";
  const [lo, hi] = r.interval[r.label];
  const width = hi - lo;
  const level = r.confidence >= 0.8 ? ["pill-good", "High"] : r.confidence >= 0.5 ? ["pill-mid", "Medium"] : ["pill-low", "Low – check the top 3"];
  const stab = width < 0.1 ? ["pill-good", "Stable"] : width < 0.3 ? ["pill-mid", "Some variation"] : ["pill-low", "Unstable"];
  const truth = r.true_label
    ? `<div class="truth ${r.true_label === r.label ? "truth-ok" : "truth-bad"}">True label: ${esc(r.true_label)} · ${r.true_label === r.label ? "correct" : "incorrect"}</div>` : "";
  const caution = (r.confidence < 0.6 || width >= 0.3)
    ? `<div class="notice notice-warn"><div><strong>Treat this result with caution</strong><span>The model is unsure about this photo.
       It may show something outside the 9 categories, several items, or a scene unlike the landfill photos it learned from.</span></div></div>` : "";
  const rows = r.top3.map(([n, p]) => {
    const [l, h] = r.interval[n];
    return `<div class="t-row"><span class="t-dot" style="background:${COLOURS[n] || "#888"}"></span><span class="t-name">${esc(n)}</span>
      <span class="t-bar"><span style="width:0;background:${COLOURS[n] || "#888"}" data-w="${pct(p)}"></span>
      <i class="t-ci" style="left:${pct(l)}%;width:${pct(h - l)}%" title="95% interval ${pct(l)}–${pct(h)}%"></i></span>
      <span class="t-pct">${pct(p)}%</span></div>`;
  }).join("");
  resultBody.innerHTML = `
    <div class="result" style="--accent:${c}">
      <div class="result-top">
        <img src="${imgUrl}" alt="Uploaded photo" class="thumb">
        <div><div class="eyebrow">Prediction</div><div class="label">${esc(r.label)}</div>
          <div class="file">${esc(name)}</div>${truth}</div>
      </div>
      <div class="conf">
        <div class="conf-row"><span>Confidence <strong>${pct(r.confidence)}%</strong></span><span class="pill ${level[0]}">${level[1]}</span></div>
        <div class="bar"><span style="width:0" data-w="${pct(r.confidence)}"></span><span class="ci" style="left:${pct(lo)}%;width:${pct(width)}%"></span></div>
        <div class="ci-text">95% interval across ${r.n_views} views of your photo: <strong>${pct(lo)}% – ${pct(hi)}%</strong>
          <span class="pill ${stab[0]}">${stab[1]}</span></div>
      </div>
      ${caution}
      <div class="top3"><div class="eyebrow">Top 3 categories</div>${rows}</div>
      <div class="meta"><span>Model time on CPU: <strong>${r.time_ms.toFixed(0)} ms</strong> · interval: ${r.tta_ms.toFixed(0)} ms</span>
        <span>Check local recycling rules before you bin it.</span></div>
    </div>`;
  requestAnimationFrame(() => resultBody.querySelectorAll("[data-w]").forEach((el) => { el.style.width = el.dataset.w + "%"; }));
}

function addHistory(r, imgUrl) {
  historyBox.hidden = false;
  const item = document.createElement("div");
  item.className = "h-item";
  item.innerHTML = `<img src="${imgUrl}" alt="" style="border-color:${COLOURS[r.label] || "#ccc"}"><b>${esc(r.label)}</b>${pct(r.confidence)}%`;
  historyList.prepend(item);
  while (historyList.children.length > 8) historyList.lastChild.remove();
}

async function classify(file) {
  if (!file) { showToast("Please add a photo first, then press Classify image."); return; }
  const imgUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
  zone.classList.add("busy");
  classifyBtn.classList.add("loading");
  classifyBtn.disabled = true;
  classifyBtn.querySelector(".btn-label").lastChild.textContent = "Classifying…";
  skeleton();
  latency.hidden = true;
  const form = new FormData();
  form.append("image", file, file.name);
  const t0 = performance.now();
  try {
    const res = await fetch("/api/predict", { method: "POST", body: form });
    const data = await res.json().catch(() => ({ error: "The server returned an unexpected response." }));
    if (!res.ok) { renderError(data.error); showToast(data.error); return; }
    renderResult(data, imgUrl, file.name);
    addHistory(data, imgUrl);
    latency.textContent = `${Math.round(performance.now() - t0)} ms round trip`;
    latency.hidden = false;
  } catch (err) {
    renderError("Could not reach the server. Check that the app is still running.");
  } finally {
    zone.classList.remove("busy");
    classifyBtn.classList.remove("loading");
    classifyBtn.disabled = !selected;
    classifyBtn.querySelector(".btn-label").lastChild.textContent = "Classify image";
  }
}

// Upload, browse and drag-and-drop: these only select the photo
classifyBtn.disabled = true;
input.addEventListener("change", () => selectFile(input.files[0]));
$("browse").addEventListener("click", () => input.click());
$("change-file").addEventListener("click", () => input.click());
$("clear-file").addEventListener("click", clearFile);
zone.addEventListener("click", (e) => { if (!zone.classList.contains("has-file") && !e.target.closest("button")) input.click(); });
let dragDepth = 0;
zone.addEventListener("dragenter", (e) => { e.preventDefault(); dragDepth++; zone.classList.add("drag"); });
zone.addEventListener("dragover", (e) => e.preventDefault());
zone.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; zone.classList.remove("drag"); } });
zone.addEventListener("drop", (e) => {
  e.preventDefault(); dragDepth = 0; zone.classList.remove("drag");
  if (e.dataTransfer.files.length) selectFile(e.dataTransfer.files[0]);
});
// stop the browser opening a photo dropped just outside the box
["dragover", "drop"].forEach((t) => window.addEventListener(t, (e) => { if (!zone.contains(e.target)) e.preventDefault(); }));

// The Classify image button
$("upload-form").addEventListener("submit", (e) => { e.preventDefault(); classify(selected); });

// Real test-set photos: select, then the user presses Classify image
document.querySelectorAll(".sample").forEach((btn) => btn.addEventListener("click", async () => {
  document.querySelectorAll(".sample").forEach((b) => b.classList.toggle("active", b === btn));
  const blob = await (await fetch(btn.dataset.src)).blob();
  document.querySelector('.tab[data-tab="upload"]').click();
  selectFile(new File([blob], btn.dataset.name, { type: blob.type || "image/jpeg" }));
  zone.scrollIntoView({ behavior: "smooth", block: "center" });
}));

// Upload / Camera tabs
let stream = null;
async function startCamera() {
  const msg = $("camera-msg");
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    $("video").srcObject = stream;
    msg.hidden = true;
  } catch (e) {
    msg.hidden = false;
    msg.textContent = "Camera not available here. Use Upload instead, or allow camera access in your browser.";
  }
}
function stopCamera() { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }
document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
  document.querySelectorAll(".pane").forEach((p) => { p.hidden = p.dataset.pane !== tab.dataset.tab; });
  if (tab.dataset.tab === "camera") startCamera(); else stopCamera();
}));
$("snap").addEventListener("click", () => {
  const video = $("video");
  if (!stream || !video.videoWidth) { showToast("The camera is not ready yet."); return; }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  canvas.getContext("2d").drawImage(video, 0, 0);
  canvas.toBlob((blob) => { selectFile(new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" })); document.querySelector('.tab[data-tab="upload"]').click(); }, "image/jpeg", 0.92);
});

// Live model status in the header
async function pollHealth() {
  const el = $("status"), text = $("status-text");
  try {
    const t0 = performance.now();
    const h = await (await fetch("/health", { cache: "no-store" })).json();
    const ok = h.status === "ok";
    el.className = "status " + (ok ? "status-ok" : "status-off");
    text.textContent = ok ? `Model online · ${Math.round(performance.now() - t0)} ms` : "Model offline";
  } catch (e) {
    el.className = "status status-off";
    text.textContent = "Server unreachable";
  }
}
pollHealth();
setInterval(pollHealth, 15000);
