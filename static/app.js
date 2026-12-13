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
