// Shows the chosen photo before upload and disables the button while the model runs.
const input = document.getElementById("image");
const preview = document.getElementById("preview");
const button = document.getElementById("classify");

input.addEventListener("change", () => {
  const file = input.files[0];
  if (file && file.type.startsWith("image/")) {
    preview.src = URL.createObjectURL(file);
    preview.style.display = "block";
  } else {
    preview.style.display = "none";
  }
});

document.querySelector("form").addEventListener("submit", () => {
  button.disabled = true;
  button.textContent = "Classifying...";
});
