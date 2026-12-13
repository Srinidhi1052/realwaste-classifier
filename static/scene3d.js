// 3D hero scene and 3D sample renders (three.js).
// The samples are synthetic renders of simple waste items, made in the browser, so users can
// try the app without a photo. They are not real photos and are labelled as such on the page.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const COLOURS = {
  cardboard: 0xb7793f, glass: 0x5fb3bf, metal: 0xaab4bf, plastic: 0x3d7fd1,
  paper: 0xf1ead6, food: 0xc8392f, vegetation: 0x3f9a4f, textile: 0xc0567a,
};

// ---------- procedural items ----------
function cardboardBox() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1),
    new THREE.MeshStandardMaterial({ color: COLOURS.cardboard, roughness: 0.9 }));
  const tape = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.02, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xd9b27a, roughness: 0.5 }));
  tape.position.y = 0.51;
  g.add(box, tape);
  return g;
}

function lathe(points, material) {
  return new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 48), material);
}

function bottle(colour, glassy) {
  const mat = glassy
    ? new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.05, transmission: 0.6, thickness: 0.4, transparent: true, opacity: 0.85 })
    : new THREE.MeshStandardMaterial({ color: colour, roughness: 0.25, metalness: 0.0, transparent: true, opacity: 0.9 });
  const g = new THREE.Group();
  g.add(lathe([[0, -0.9], [0.38, -0.9], [0.42, -0.8], [0.42, 0.25], [0.2, 0.6], [0.14, 0.75], [0.14, 0.9], [0, 0.9]], mat));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 24),
    new THREE.MeshStandardMaterial({ color: glassy ? 0x9aa3a8 : 0xffffff, roughness: 0.4 }));
  cap.position.y = 0.95;
  g.add(cap);
  return g;
}

function can() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 40),
    new THREE.MeshStandardMaterial({ color: COLOURS.metal, metalness: 0.9, roughness: 0.25 }));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.365, 0.365, 0.45, 40),
    new THREE.MeshStandardMaterial({ color: 0xd2453b, metalness: 0.4, roughness: 0.4 }));
  g.add(body, band);
  return g;
}

function apple() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 32),
    new THREE.MeshStandardMaterial({ color: COLOURS.food, roughness: 0.45 }));
  body.scale.set(1, 0.9, 1);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.25, 8),
    new THREE.MeshStandardMaterial({ color: 0x5b3a1e }));
  stem.position.y = 0.52;
  g.add(body, stem);
  return g;
}

function leaf() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.7);
  shape.quadraticCurveTo(0.6, -0.1, 0, 0.8);
  shape.quadraticCurveTo(-0.6, -0.1, 0, -0.7);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: COLOURS.vegetation, roughness: 0.6, side: THREE.DoubleSide }));
  m.geometry.center();
  return m;
}

function paper() {
  const geo = new THREE.PlaneGeometry(1.1, 1.4, 12, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 3) * 0.06 + Math.cos(pos.getY(i) * 2) * 0.05);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: COLOURS.paper, roughness: 0.95, side: THREE.DoubleSide }));
}

function tshirt() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.45, -0.7); shape.lineTo(0.45, -0.7); shape.lineTo(0.45, 0.25); shape.lineTo(0.75, 0.05);
  shape.lineTo(0.9, 0.35); shape.lineTo(0.45, 0.7); shape.lineTo(0.15, 0.7); shape.quadraticCurveTo(0, 0.55, -0.15, 0.7);
  shape.lineTo(-0.45, 0.7); shape.lineTo(-0.9, 0.35); shape.lineTo(-0.75, 0.05); shape.lineTo(-0.45, 0.25); shape.lineTo(-0.45, -0.7);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }),
    new THREE.MeshStandardMaterial({ color: COLOURS.textile, roughness: 1 }));
  m.geometry.center();
  return m;
}

export const SAMPLES = {
  "Cardboard box": cardboardBox,
  "Glass bottle": () => bottle(COLOURS.glass, true),
  "Drinks can": can,
  "Plastic bottle": () => bottle(COLOURS.plastic, false),
  "Newspaper sheet": paper,
  "Apple": apple,
  "Leaf": leaf,
  "T-shirt": tshirt,
};

function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c8bf, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfe6cf, 0.6);
  rim.position.set(-4, 2, -3);
  scene.add(rim);
}

// ---------- hero scene ----------
function hero() {
  const host = document.getElementById("hero3d");
  if (!host) return;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 9);
  lights(scene);

  const items = Object.values(SAMPLES).map((make, i, all) => {
    const obj = make();
    const angle = (i / all.length) * Math.PI * 2;
    obj.userData = { angle, radius: 2.6 + (i % 2) * 0.6, speed: 0.15 + (i % 3) * 0.05, spin: 0.4 + (i % 4) * 0.15, y: (i % 3 - 1) * 0.9 };
    obj.scale.setScalar(0.75);
    scene.add(obj);
    return obj;
  });

  // a simple recycling bin in the middle
  const bin = new THREE.Group();
  const binBody = lathe([[0, -1], [0.7, -1], [0.85, 0.8], [0, 0.8]],
    new THREE.MeshStandardMaterial({ color: 0x1f7a4d, roughness: 0.5, side: THREE.DoubleSide }));
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.06, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0x165c3a }));
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.8;
  bin.add(binBody, rimRing);
  scene.add(bin);

  let mx = 0, my = 0;
  window.addEventListener("pointermove", (e) => {
    mx = (e.clientX / window.innerWidth - 0.5) * 2;
    my = (e.clientY / window.innerHeight - 0.5) * 2;
  });

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clock = new THREE.Clock();
  (function frame() {
    const t = reduce ? 0 : clock.getElapsedTime();
    items.forEach((o) => {
      const d = o.userData, a = d.angle + t * d.speed;
      o.position.set(Math.cos(a) * d.radius, d.y + Math.sin(t + d.angle) * 0.25, Math.sin(a) * d.radius * 0.6);
      o.rotation.set(t * d.spin * 0.6, t * d.spin, 0);
    });
    bin.rotation.y = t * 0.2;
    scene.rotation.x += ((my * 0.15) - scene.rotation.x) * 0.05;
    scene.rotation.y += ((mx * 0.3) - scene.rotation.y) * 0.05;
    renderer.render(scene, camera);
    if (!reduce) requestAnimationFrame(frame);
  })();
}

// ---------- sample renders ----------
const sampleRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
sampleRenderer.setSize(448, 448, false);

function renderSample(name) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9ece8);
  lights(scene);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48),
    new THREE.MeshStandardMaterial({ color: 0xd7dcd6, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1;
  scene.add(floor);
  const obj = SAMPLES[name]();
  obj.rotation.set(0.35, 0.6, 0.1);
  scene.add(obj);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0.6, 4);
  camera.lookAt(0, 0, 0);
  sampleRenderer.render(scene, camera);
  return sampleRenderer.domElement.toDataURL("image/png");
}

function samples() {
  const strip = document.getElementById("samples");
  if (!strip) return;
  Object.keys(SAMPLES).forEach((name) => {
    const url = renderSample(name);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sample";
    btn.innerHTML = `<img src="${url}" alt="3D render of a ${name.toLowerCase()}"><span>${name}</span>`;
    btn.addEventListener("click", async () => {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `3d-sample-${name.toLowerCase().replace(/\s+/g, "-")}.png`, { type: "image/png" });
      window.useSampleFile(file);
      strip.querySelectorAll(".sample").forEach((b) => b.classList.toggle("active", b === btn));
    });
    strip.appendChild(btn);
  });
}

try { hero(); samples(); } catch (err) { console.warn("3D view unavailable:", err); }
