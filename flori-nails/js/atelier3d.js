// Flori Nails · Atelier 3D. Una mano con piel realista sobre un pedestal de alta
// joyería, sobre un pedestal lacado dentro del arco de oro. Cada uña muestra el
// diseño elegido y se puede tocar para editarla.
import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { buildNail, disposeNail, createStudioEnvironment, buildVitrine, getBrushedGold } from "./nails3d.js";

const NAIL_NAMES = ["Pulgar", "Índice", "Medio", "Anular", "Meñique"];
const HAND_SCALE = 0.205;
const PEDESTAL_HEIGHT = 0.42;
export const HAND_TONES = [
  { id: "clara", label: "Clara", value: "#efcdb9" },
  { id: "media", label: "Media", value: "#d7a586" },
  { id: "miel", label: "Miel", value: "#bf8a68" },
  { id: "canela", label: "Canela", value: "#98654a" },
  { id: "cacao", label: "Cacao", value: "#66412f" }
];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglAvailable() {
  try {
    return Boolean(window.WebGL2RenderingContext && document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

async function loadHand() {
  const meta = await fetch("assets/3d/mano.json").then((response) => response.json());
  // La malla viaja en base64 dentro del JSON para servirse como un archivo de texto.
  const binary = atob(meta.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const buffer = bytes.buffer;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(buffer, meta.offsets.position, meta.vertexCount * 3);
  const normals = new Int16Array(buffer, meta.offsets.normal, meta.vertexCount * 3);
  const IndexArray = meta.indexType === "uint16" ? Uint16Array : Uint32Array;
  const indices = new IndexArray(buffer, meta.offsets.index, meta.indexCount);
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3, true));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  if (meta.offsets.uv !== undefined) {
    geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(buffer, meta.offsets.uv, meta.vertexCount * 2), 2));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(buffer, meta.offsets.color, meta.vertexCount * 4), 4, true));
  }
  geometry.computeBoundingSphere();
  return { geometry, meta };
}

// Poros y micro relieve de la piel: normales y rugosidad finas en mosaico.
function skinMaps() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const rough = document.createElement("canvas");
  rough.width = rough.height = size;
  const ctx = canvas.getContext("2d");
  const rctx = rough.getContext("2d");
  const image = ctx.createImageData(size, size);
  const rimage = rctx.createImageData(size, size);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i += 1) height[i] = rand() * 0.25;
  for (let k = 0; k < 2600; k += 1) {
    const cx = Math.floor(rand() * size);
    const cy = Math.floor(rand() * size);
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const d = Math.hypot(dx, dy);
        if (d > 2) continue;
        height[((cy + dy + size) % size) * size + ((cx + dx + size) % size)] -= (1 - d / 2) * 0.9;
      }
    }
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const h = (xx, yy) => height[((yy + size) % size) * size + ((xx + size) % size)];
      const nx = (h(x - 1, y) - h(x + 1, y)) * 1.4;
      const ny = (h(x, y - 1) - h(x, y + 1)) * 1.4;
      const length = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      image.data[i] = (nx / length * 0.5 + 0.5) * 255;
      image.data[i + 1] = (ny / length * 0.5 + 0.5) * 255;
      image.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
      const r = 0.42 + Math.max(0, -h(x, y)) * 0.35 + rand() * 0.08;
      rimage.data[i] = rimage.data[i + 1] = rimage.data[i + 2] = Math.min(255, r * 255);
      rimage.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  rctx.putImageData(rimage, 0, 0);
  const normalMap = new THREE.CanvasTexture(canvas);
  const roughnessMap = new THREE.CanvasTexture(rough);
  [normalMap, roughnessMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 9);
  });
  return { normalMap, roughnessMap };
}

function buildPedestal() {
  const group = new THREE.Group();
  const lacquer = new THREE.MeshPhysicalMaterial({ color: "#0a3134", roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 });
  const gold = getBrushedGold();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, PEDESTAL_HEIGHT, 96), lacquer);
  body.position.y = PEDESTAL_HEIGHT / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.018, 12, 120), gold);
  top.rotation.x = Math.PI / 2;
  top.position.y = PEDESTAL_HEIGHT;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.07, 96), gold);
  base.position.y = 0.035;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(body, top, base);
  return group;
}

class NailAtelier {
  constructor(stage) {
    this.stage = stage;
    this.nails = [];
    this.selected = "all";
    this.focus = null;
    this.autoRotate = false;
    this.userActive = false;
    this.lastInteraction = 0;
    this.visible = true;
    this.clock = new THREE.Clock();
    this.pointer = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
    this.pulse = new Map();
  }

  async init() {
    const stage = this.stage;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.6 : 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "nail-stage__canvas";
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "Mano en 3D con tu diseño de uñas. Arrastra para girarla y toca una uña para editarla.");
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;
    this.parts = buildVitrine(scene, renderer, { drop: false, archSize: { halfWidth: 2.5, legHeight: 3.7 } });
    this.parts.spot.position.set(0.8, 10, 6);
    this.parts.spot.target.position.set(0, 2.2, 0);
    this.parts.spot.angle = 0.36;
    const fill = new THREE.DirectionalLight("#fff4e8", 1.1);
    fill.position.set(-4, 6, 8);
    const rim = new THREE.DirectionalLight("#f6d9a4", 1.6);
    rim.position.set(5, 7, -5);
    scene.add(fill, rim);

    const { geometry, meta } = await loadHand();
    this.meta = meta;
    const skin = skinMaps();
    this.skin = new THREE.MeshPhysicalMaterial({
      color: HAND_TONES[1].value,
      vertexColors: Boolean(geometry.getAttribute("color")),
      roughness: 1,
      roughnessMap: skin.roughnessMap,
      normalMap: skin.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
      // Brillo rojizo en los bordes y sombras cálidas imitan la luz que atraviesa la piel.
      sheen: 0.18,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color("#f3c2b0"),
      emissive: new THREE.Color("#3a1a10"),
      emissiveIntensity: 0.06,
      envMapIntensity: 0.9
    });
    const handMesh = new THREE.Mesh(geometry, this.skin);
    handMesh.castShadow = true;
    handMesh.receiveShadow = true;

    this.display = new THREE.Group();
    this.display.add(buildPedestal());
    this.hand = new THREE.Group();
    this.hand.scale.setScalar(HAND_SCALE);
    this.hand.position.y = PEDESTAL_HEIGHT - meta.wristCut * HAND_SCALE;
    this.hand.add(handMesh);
    this.display.add(this.hand);
    this.display.rotation.y = -0.18;
    scene.add(this.display);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const controls = new OrbitControls(this.camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minPolarAngle = 1.0;
    controls.maxPolarAngle = 1.62;
    controls.minAzimuthAngle = -1.05;
    controls.maxAzimuthAngle = 1.05;
    controls.rotateSpeed = 0.6;
    controls.zoomSpeed = 0.6;
    controls.addEventListener("start", () => {
      this.userActive = true;
      this.focus = null;
      stage.classList.add("is-grabbing");
    });
    controls.addEventListener("end", () => {
      this.userActive = false;
      this.lastInteraction = performance.now();
      stage.classList.remove("is-grabbing");
    });
    this.controls = controls;

    stage.append(renderer.domElement);
    this.resize();
    this.camera.position.copy(this.views().mano.position);
    controls.target.copy(this.views().mano.target);
    new ResizeObserver(() => this.resize()).observe(stage);
    this.bindPointer();
    stage.classList.add("is-3d");

    const snapshot = window.FloriDesigner?.getState?.();
    if (snapshot) this.applyDesign(snapshot);
    document.addEventListener("flori:design", (event) => this.applyDesign(event.detail));
    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
    }, { rootMargin: "100px" }).observe(stage);
    renderer.setAnimationLoop(() => this.frame());
    return this;
  }

  views() {
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const aspect = this.camera.aspect || 1;
    const distance = Math.max(3.0 / (tan * aspect), 3.45 / tan);
    return {
      mano: { target: new THREE.Vector3(0, 2.75, 0), position: new THREE.Vector3(0.4, 3.3, distance) },
      detalle: { target: new THREE.Vector3(-0.25, 4.3, 0.2), position: new THREE.Vector3(0.2, 4.7, Math.max(1.5 / (tan * Math.min(aspect, 1)), 4.2)) }
    };
  }

  resize() {
    const { clientWidth, clientHeight } = this.stage;
    if (!clientWidth || !clientHeight) return;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    const views = this.views();
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = views.mano.position.z + 4;
    if (this.selected === "all" && !this.userActive) this.focus = views.mano;
  }

  applyDesign({ nails, selected }) {
    const frames = this.meta.frames;
    nails.forEach((design, index) => {
      const key = JSON.stringify(design);
      const current = this.nails[index];
      if (current?.userData.key === key) return;
      if (current) {
        this.hand.remove(current);
        disposeNail(current);
      }
      const frame = frames[index];
      const nail = buildNail(design, index + 1);
      nail.position.fromArray(frame.position);
      nail.quaternion.fromArray(frame.quaternion);
      nail.scale.setScalar(frame.scale);
      nail.userData.key = key;
      nail.userData.index = index;
      nail.userData.design = design;
      nail.userData.baseScale = frame.scale;
      nail.userData.mesh.userData.nailIndex = index;
      nail.traverse((child) => {
        if (child.isMesh) child.castShadow = true;
      });
      this.hand.add(nail);
      this.nails[index] = nail;
      if (current) this.pulse.set(index, performance.now());
    });
    if (selected !== this.selected) {
      this.selected = selected;
      this.syncViewButtons(selected === "all" ? "mano" : "detalle");
      if (selected === "all") this.setView("mano");
      else this.focusNail(selected);
    }
  }

  focusNail(index) {
    const nail = this.nails[index];
    if (!nail) return;
    this.display.updateMatrixWorld(true);
    const target = nail.localToWorld(new THREE.Vector3(0, nail.userData.total * 0.5, 0));
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(nail.getWorldQuaternion(new THREE.Quaternion()));
    normal.y = Math.max(normal.y, 0.05);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(0.9 / (tan * Math.min(this.camera.aspect, 1)), 2.4);
    this.focus = { target, position: target.clone().addScaledVector(normal.normalize(), distance).add(new THREE.Vector3(0, 0.35, 0)) };
  }

  setView(view) {
    if (view === "detalle" && this.selected !== "all") {
      this.focusNail(this.selected);
      return;
    }
    this.focus = this.views()[view] || this.views().mano;
  }

  setTone(value) {
    this.skin.color.set(value);
  }

  syncViewButtons(view) {
    document.querySelectorAll("#stage-toolbar [data-view]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    });
  }

  bindPointer() {
    const canvas = this.renderer.domElement;
    this.tooltip = document.createElement("span");
    this.tooltip.className = "stage-tooltip";
    this.tooltip.hidden = true;
    this.stage.append(this.tooltip);
    let down = null;
    const pick = (event) => {
      const rect = canvas.getBoundingClientRect();
      this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const meshes = this.nails.filter(Boolean).map((nail) => nail.userData.mesh);
      const hit = this.raycaster.intersectObjects(meshes, false)[0];
      return hit ? hit.object.userData.nailIndex : null;
    };
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || this.userActive) return;
      const index = pick(event);
      canvas.style.cursor = index === null ? "" : "pointer";
      if (index === null) {
        this.tooltip.hidden = true;
        return;
      }
      const rect = this.stage.getBoundingClientRect();
      this.tooltip.textContent = this.selected === index ? `${NAIL_NAMES[index]} · ver la mano` : `${NAIL_NAMES[index]} · editar`;
      this.tooltip.style.transform = `translate(${event.clientX - rect.left + 14}px, ${event.clientY - rect.top - 12}px)`;
      this.tooltip.hidden = false;
    });
    canvas.addEventListener("pointerleave", () => {
      this.tooltip.hidden = true;
    });
    canvas.addEventListener("pointerdown", (event) => {
      down = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener("pointerup", (event) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) return;
      const index = pick(event);
      if (index !== null) window.FloriDesigner?.selectNail(index === this.selected ? "all" : index);
    });
  }

  frame() {
    if (!this.visible || document.hidden) return;
    const now = performance.now();
    const dt = Math.min(this.clock.getDelta(), 0.5);
    const t = this.clock.elapsedTime;
    const smoothing = (rate) => 1 - Math.pow(1 - rate, dt * 60);

    if (this.focus && !this.userActive) {
      const ease = reduceMotion ? 1 : smoothing(0.08);
      this.controls.target.lerp(this.focus.target, ease);
      this.camera.position.lerp(this.focus.position, ease);
      if (this.camera.position.distanceTo(this.focus.position) < 0.01) this.focus = null;
    }

    const idle = !this.userActive && now - this.lastInteraction > 2400;
    let sway = -0.18;
    if (!reduceMotion && (this.autoRotate || idle)) {
      sway = this.autoRotate ? Math.sin(t * 0.55) * 0.85 : -0.18 + Math.sin(t * 0.3) * 0.16;
    }
    this.display.rotation.y += (sway - this.display.rotation.y) * smoothing(0.04);

    this.nails.forEach((nail, index) => {
      if (!nail) return;
      let scale = nail.userData.baseScale;
      const started = this.pulse.get(index);
      if (started) {
        const p = (now - started) / 480;
        if (p >= 1) this.pulse.delete(index);
        else scale *= 1 + Math.sin(p * Math.PI) * 0.06;
      }
      if (this.selected === index && !reduceMotion) scale *= 1 + Math.sin(t * 3) * 0.012;
      nail.scale.setScalar(scale);
      const band = nail.userData.material.userData.catEye;
      if (band) band.offset.y = Math.sin((this.controls.getAzimuthalAngle() + this.display.rotation.y) * 2.2 + index * 0.5) * 0.3;
    });

    if (this.parts.arch?.userData.star && !reduceMotion) this.parts.arch.userData.star.rotation.y = Math.sin(t * 0.8) * 0.5;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  snapshot() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }
}

// ---------- Guardar imagen del diseño ----------

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

async function saveDesignImage(atelier) {
  const shot = new Image();
  shot.src = atelier.snapshot();
  await shot.decode();
  const width = 1200;
  const height = 1500;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const background = ctx.createRadialGradient(width / 2, height * 0.36, 80, width / 2, height * 0.5, height * 0.8);
  background.addColorStop(0, "#14494a");
  background.addColorStop(1, "#021a1c");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  const ratio = Math.min((width - 120) / shot.width, (height - 460) / shot.height);
  ctx.drawImage(shot, (width - shot.width * ratio) / 2, 150, shot.width * ratio, shot.height * ratio);
  ctx.strokeStyle = "rgba(169, 132, 76, 0.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, width - 80, height - 80);
  ctx.textAlign = "center";
  ctx.fillStyle = "#a9844c";
  ctx.font = "600 24px Manrope, sans-serif";
  ctx.fillText("F L O R I   N A I L S", width / 2, 110);
  ctx.fillStyle = "#f6f0e6";
  ctx.font = "italic 60px 'Bodoni Moda', Georgia, serif";
  ctx.fillText("Mi diseño de uñas", width / 2, height - 240);
  ctx.fillStyle = "rgba(246, 240, 230, 0.78)";
  ctx.font = "400 26px Manrope, sans-serif";
  const proposal = document.getElementById("design-proposal")?.textContent || "";
  wrapLines(ctx, proposal, width - 220).slice(0, 4).forEach((line, index) => {
    ctx.fillText(line, width / 2, height - 180 + index * 36);
  });
  const link = document.createElement("a");
  link.download = "flori-nails-mi-diseno.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function connectToolbar(atelier) {
  const toolbar = document.getElementById("stage-toolbar");
  if (!toolbar) return;
  toolbar.hidden = false;
  toolbar.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      atelier.syncViewButtons(button.dataset.view);
      atelier.setView(button.dataset.view);
    });
  });
  const rotate = document.getElementById("stage-rotate");
  rotate?.addEventListener("click", () => {
    atelier.autoRotate = !atelier.autoRotate;
    rotate.setAttribute("aria-pressed", String(atelier.autoRotate));
  });
  const tones = document.getElementById("hand-tones");
  if (tones) {
    tones.hidden = false;
    HAND_TONES.forEach((tone, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tone-swatch";
      button.style.setProperty("--tone", tone.value);
      button.title = tone.label;
      button.setAttribute("aria-label", `Piel ${tone.label.toLocaleLowerCase("es")}`);
      button.setAttribute("aria-pressed", String(index === 1));
      button.addEventListener("click", () => {
        tones.querySelectorAll(".tone-swatch").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
        atelier.setTone(tone.value);
      });
      tones.append(button);
    });
  }
  const save = document.getElementById("design-save");
  if (save) {
    save.hidden = false;
    save.addEventListener("click", () => saveDesignImage(atelier).catch((error) => console.error(error)));
  }
}

// ---------- Guía de formas con giro 3D en vivo ----------

// Un solo renderizador compartido dibuja cada forma en su propia tarjeta;
// solo la tarjeta activa se anima, así el coste es mínimo.
class ShapeSpinner {
  constructor(cards) {
    this.cards = cards;
    this.width = 300;
    this.height = 400;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(this.width, this.height, false);
    renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer = renderer;
    const scene = new THREE.Scene();
    scene.environment = createStudioEnvironment(renderer);
    const key = new THREE.DirectionalLight("#fff4e8", 1.6);
    key.position.set(-3, 6, 6);
    scene.add(key, new THREE.HemisphereLight("#fffaf2", "#c9b8a0", 0.5));
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(24, this.width / this.height, 0.1, 50);
    this.camera.position.set(0, 1.5, 9.4);
    this.camera.lookAt(0, 1.5, 0);
    this.active = null;
    this.entries = cards.map((card) => {
      const frame = card.querySelector(".shape-guide-photo");
      const canvas = document.createElement("canvas");
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = this.width * ratio;
      canvas.height = this.height * ratio;
      canvas.className = "shape-canvas";
      frame.replaceChildren(canvas);
      const nail = buildNail({ shape: card.dataset.shapeSelect, length: "larga", color: "#e6cfc3", finish: "perla", french: "", decorations: [] }, 3);
      nail.scale.setScalar(1.8);
      const entry = { card, canvas, ctx: canvas.getContext("2d"), nail, angle: -0.35, velocity: 0, spinUntil: 0 };
      card.addEventListener("pointerenter", () => this.activate(entry, 1.8));
      card.addEventListener("focus", () => this.activate(entry, 1.8));
      card.addEventListener("click", () => this.activate(entry, 3.2, 1600));
      card.addEventListener("pointerleave", () => this.release(entry));
      card.addEventListener("blur", () => this.release(entry));
      return entry;
    });
    this.entries.forEach((entry) => this.draw(entry));
  }

  draw(entry) {
    this.scene.add(entry.nail);
    entry.nail.rotation.set(-0.16, entry.angle, 0);
    this.renderer.render(this.scene, this.camera);
    this.scene.remove(entry.nail);
    entry.ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
    entry.ctx.drawImage(this.renderer.domElement, 0, 0, entry.canvas.width, entry.canvas.height);
  }

  activate(entry, speed, duration = 0) {
    entry.speed = speed;
    entry.spinUntil = duration ? performance.now() + duration : Infinity;
    entry.returning = false;
    this.loop(entry);
  }

  release(entry) {
    entry.spinUntil = 0;
    entry.returning = true;
  }

  loop(entry) {
    if (this.active && this.active !== entry) this.active.returning = true;
    this.active = entry;
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      let busy = false;
      this.entries.forEach((item) => {
        if (now < item.spinUntil) {
          item.angle += item.speed * dt;
          busy = true;
          this.draw(item);
        } else if (item.returning || item.spinUntil) {
          // Vuelve suavemente a la pose de frente.
          const rest = -0.35 + Math.round((item.angle + 0.35) / (Math.PI * 2)) * Math.PI * 2;
          item.angle += (rest - item.angle) * Math.min(1, dt * 6);
          if (Math.abs(rest - item.angle) < 0.002) {
            item.angle = -0.35;
            item.returning = false;
            item.spinUntil = 0;
          } else {
            busy = true;
          }
          this.draw(item);
        }
      });
      if (busy) requestAnimationFrame(tick);
      else this.running = false;
    };
    requestAnimationFrame(tick);
  }
}

function initShapeSpinner() {
  const cards = [...document.querySelectorAll("[data-shape-select]")];
  if (!cards.length) return;
  window.FloriShapes = new ShapeSpinner(cards);
}

function whenNear(element, callback, margin = "500px") {
  if (!element) return;
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    callback();
  }, { rootMargin: margin });
  observer.observe(element);
}

function start() {
  if (!webglAvailable()) return;
  const stage = document.getElementById("nail-stage");
  whenNear(stage, () => {
    new NailAtelier(stage).init()
      .then((atelier) => {
        connectToolbar(atelier);
        window.FloriAtelier = atelier;
      })
      .catch((error) => {
        console.error("No se pudo iniciar la mano 3D; se muestra una fotografía.", error);
        stage.classList.remove("is-3d");
        stage.querySelector(".nail-stage__canvas")?.remove();
      });
  });
  whenNear(document.getElementById("guia"), () => {
    try {
      initShapeSpinner();
    } catch (error) {
      console.error("No se pudo preparar la guía de formas 3D.", error);
    }
  }, "800px");
}

start();
