// Upload page behaviour: drag and drop, photo preview, file checks and a busy state.
const form = document.getElementById("upload-form");
const input = document.getElementById("image");
const zone = document.getElementById("dropzone");
const preview = document.getElementById("preview");
const fileName = document.getElementById("file-name");
const button = document.getElementById("classify");

function showFile(file) {
  if (!file) {
    zone.classList.remove("has-file");
    fileName.textContent = "";
    return;
  }
  fileName.textContent = `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB`;
  if (file.type.startsWith("image/")) {
    preview.src = URL.createObjectURL(file);
    zone.classList.add("has-file");
  } else {
    zone.classList.remove("has-file");
  }
}

input.addEventListener("change", () => showFile(input.files[0]));

// Used by the 3D sample buttons (scene3d.js) to load a rendered sample as the input file.
window.useSampleFile = (file) => {
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  showFile(file);
  zone.scrollIntoView({ behavior: "smooth", block: "center" });
};

// "Try a real test image" buttons: load the photo as if the user had chosen it.
document.querySelectorAll(".sample").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const blob = await (await fetch(btn.dataset.src)).blob();
    window.useSampleFile(new File([blob], btn.dataset.name, { type: blob.type || "image/jpeg" }));
    document.querySelectorAll(".sample").forEach((b) => b.classList.toggle("active", b === btn));
  });
});

// Subtle 3D tilt on the main cards.
document.querySelectorAll(".tilt").forEach((card) => {
  card.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `perspective(900px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 4).toFixed(2)}deg)`;
  });
  card.addEventListener("pointerleave", () => { card.style.transform = ""; });
});

["dragenter", "dragover"].forEach((type) =>
  zone.addEventListener(type, (e) => { e.preventDefault(); zone.classList.add("drag"); }));
["dragleave", "drop"].forEach((type) =>
  zone.addEventListener(type, (e) => { e.preventDefault(); zone.classList.remove("drag"); }));
zone.addEventListener("drop", (e) => {
  if (e.dataTransfer.files.length) {
    input.files = e.dataTransfer.files;
    showFile(input.files[0]);
  }
});

form.addEventListener("submit", () => {
  // The server still validates everything; this only shows progress.
  button.classList.add("busy");
  button.querySelector(".btn-label").textContent = "Classifying...";
  setTimeout(() => { button.disabled = true; }, 0);
});
