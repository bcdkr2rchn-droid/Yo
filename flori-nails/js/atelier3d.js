// Flori Nails · Atelier 3D. Presenta el set de cinco uñas como una pieza de
// joyería sobre fondo marfil, con luz de estudio y sombras suaves.
import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { buildNail, disposeNail, createStudioEnvironment } from "./nails3d.js";

const NAIL_NAMES = ["Pulgar", "Índice", "Medio", "Anular", "Meñique"];
// Anchura relativa de cada uña del set (pulgar → meñique).
const NAIL_WIDTHS = [1.16, 0.98, 1.04, 0.95, 0.8];
const BASE_SCALE = 1.55;
const SPACING = 1.42;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglAvailable() {
  try {
    return Boolean(window.WebGL2RenderingContext && document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

function slotFor(index) {
  const offset = index - 2;
  return {
    position: new THREE.Vector3(offset * SPACING, 0.34 - Math.pow(Math.abs(offset), 1.5) * 0.1, -offset * offset * 0.2),
    rotation: new THREE.Euler(-0.12, -offset * 0.16, -offset * 0.09)
  };
}

class NailAtelier {
  constructor(stage) {
    this.stage = stage;
    this.nails = [];
    this.lift = [0, 0, 0, 0, 0];
    this.hovered = null;
    this.selected = "all";
    this.focus = null;
    this.autoRotate = false;
    this.userActive = false;
    this.lastInteraction = 0;
    this.visible = true;
    this.clock = new THREE.Clock();
    this.pointer = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
  }

  init() {
    const stage = this.stage;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.VSMShadowMap;
    renderer.domElement.className = "nail-stage__canvas";
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "Tu set de uñas en 3D. Arrastra para girarlo y toca una uña para editarla.");
    stage.append(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.environment = createStudioEnvironment(renderer);
    scene.environmentIntensity = 0.9;
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    camera.position.set(0, 2.4, 11.5);
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 16;
    controls.minPolarAngle = 0.95;
    controls.maxPolarAngle = 1.62;
    controls.minAzimuthAngle = -0.8;
    controls.maxAzimuthAngle = 0.8;
    controls.rotateSpeed = 0.6;
    controls.zoomSpeed = 0.6;
    controls.target.set(0, 1.25, 0);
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

    const key = new THREE.DirectionalLight("#fff4e8", 2.2);
    key.position.set(-4, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -6;
    key.shadow.camera.right = 6;
    key.shadow.camera.top = 6;
    key.shadow.camera.bottom = -6;
    key.shadow.radius = 12;
    key.shadow.blurSamples = 20;
    key.shadow.bias = -0.0006;
    scene.add(key);
    scene.add(new THREE.HemisphereLight("#fffaf2", "#c9b8a0", 0.6));

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.ShadowMaterial({ color: "#3b2a1a", opacity: 0.22 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);

    this.set = new THREE.Group();
    scene.add(this.set);

    this.resize();
    camera.position.set(0, 2.05, this.framing || 16);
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

  resize() {
    const { clientWidth, clientHeight } = this.stage;
    if (!clientWidth || !clientHeight) return;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    // La cámara se aleja lo justo para que el set completo quepa con aire.
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.framing = Math.max(4.3 / (tan * this.camera.aspect), 2.3 / tan) + 0.8;
    this.controls.maxDistance = this.framing + 5;
    this.camera.updateProjectionMatrix();
    if (this.selected === "all") this.setView("set");
  }

  applyDesign({ nails, selected }) {
    nails.forEach((design, index) => {
      const key = JSON.stringify(design);
      const current = this.nails[index];
      if (current?.userData.key === key) return;
      const holder = current || new THREE.Group();
      if (current) {
        const old = holder.userData.nail;
        holder.remove(old);
        disposeNail(old);
      } else {
        const slot = slotFor(index);
        holder.position.copy(slot.position);
        holder.rotation.copy(slot.rotation);
        holder.userData.slot = slot;
        this.set.add(holder);
        this.nails[index] = holder;
      }
      const nail = buildNail(design, index + 1);
      nail.scale.set(BASE_SCALE * NAIL_WIDTHS[index], BASE_SCALE, BASE_SCALE * NAIL_WIDTHS[index]);
      nail.userData.mesh.userData.nailIndex = index;
      nail.traverse((child) => {
        if (child.isMesh) child.castShadow = true;
      });
      holder.add(nail);
      holder.userData.nail = nail;
      holder.userData.key = key;
      holder.userData.design = design;
      holder.userData.changedAt = current ? performance.now() : 0;
    });
    if (selected !== this.selected) {
      this.selected = selected;
      const view = selected === "all" ? "set" : "detalle";
      this.syncViewButtons(view);
      this.setView(view);
    }
  }

  setView(view) {
    if (view === "detalle") {
      const index = this.selected === "all" ? 2 : this.selected;
      const holder = this.nails[index];
      if (!holder) return;
      const target = new THREE.Vector3(holder.userData.slot.position.x, 1.45, holder.userData.slot.position.z);
      const distance = Math.max(6.4, 1.95 / (Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * Math.min(this.camera.aspect, 1)));
      this.focus = { target, position: target.clone().add(new THREE.Vector3(0.1 * distance, 0.15 * distance, distance)) };
    } else {
      this.focus = { target: new THREE.Vector3(0, 1.35, 0), position: new THREE.Vector3(0, 2.05, this.framing || 16) };
    }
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
      const meshes = this.nails.filter(Boolean).map((holder) => holder.userData.nail.userData.mesh);
      const hit = this.raycaster.intersectObjects(meshes, false)[0];
      return hit ? hit.object.userData.nailIndex : null;
    };
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || this.userActive) return;
      const index = pick(event);
      this.hovered = index;
      canvas.style.cursor = index === null ? "" : "pointer";
      if (index === null) {
        this.tooltip.hidden = true;
        return;
      }
      const rect = this.stage.getBoundingClientRect();
      this.tooltip.textContent = this.selected === index ? `${NAIL_NAMES[index]} · ver set` : `${NAIL_NAMES[index]} · editar`;
      this.tooltip.style.transform = `translate(${event.clientX - rect.left + 14}px, ${event.clientY - rect.top - 12}px)`;
      this.tooltip.hidden = false;
    });
    canvas.addEventListener("pointerleave", () => {
      this.hovered = null;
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
    // Suavizado basado en tiempo: igual de fluido en cualquier dispositivo.
    const smoothing = (rate) => 1 - Math.pow(1 - rate, dt * 60);

    if (this.focus && !this.userActive) {
      const ease = reduceMotion ? 1 : smoothing(0.08);
      this.controls.target.lerp(this.focus.target, ease);
      this.camera.position.lerp(this.focus.position, ease);
      if (this.camera.position.distanceTo(this.focus.position) < 0.01) this.focus = null;
    }

    const idle = !this.userActive && now - this.lastInteraction > 2200;
    let sway = 0;
    if (!reduceMotion && (this.autoRotate || idle)) {
      sway = this.autoRotate ? Math.sin(t * 0.6) * 0.75 : Math.sin(t * 0.32) * 0.12;
    }
    this.set.rotation.y += (sway - this.set.rotation.y) * smoothing(0.04);

    this.nails.forEach((holder, index) => {
      if (!holder) return;
      const { slot, nail, changedAt } = holder.userData;
      const isSelected = this.selected === index;
      const targetLift = isSelected ? 0.42 : this.hovered === index ? 0.14 : 0;
      this.lift[index] += (targetLift - this.lift[index]) * (reduceMotion ? 1 : smoothing(0.1));
      const bob = reduceMotion ? 0 : Math.sin(t * 1.1 + index * 0.9) * 0.025;
      holder.position.set(slot.position.x, slot.position.y + this.lift[index] + bob, slot.position.z + this.lift[index] * 0.6);
      holder.rotation.set(slot.rotation.x + this.lift[index] * 0.25, slot.rotation.y, slot.rotation.z);
      let pop = 1;
      if (changedAt) {
        const p = (now - changedAt) / 480;
        if (p < 1) pop = 1 + Math.sin(p * Math.PI) * 0.05;
        else holder.userData.changedAt = 0;
      }
      holder.scale.setScalar(pop);
      // Cat eye: la línea de luz se desliza con el ángulo de visión.
      const band = nail.userData.material.userData.catEye;
      if (band) {
        const azimuth = this.controls.getAzimuthalAngle() + this.set.rotation.y + slot.rotation.y;
        band.offset.y = Math.sin(azimuth * 2.2) * 0.3 + Math.sin(t * 0.7 + index) * 0.03;
      }
    });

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
  background.addColorStop(0, "#fbf6ee");
  background.addColorStop(1, "#ddd0bd");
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
  ctx.fillStyle = "#0f2a2b";
  ctx.font = "italic 60px 'Bodoni Moda', Georgia, serif";
  ctx.fillText("Mi diseño de uñas", width / 2, height - 240);
  ctx.fillStyle = "#55625f";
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
  const save = document.getElementById("design-save");
  if (save) {
    save.hidden = false;
    save.addEventListener("click", () => saveDesignImage(atelier).catch((error) => console.error(error)));
  }
}

// ---------- Guía de formas renderizada ----------

async function renderShapeGuide() {
  const frames = [...document.querySelectorAll("[data-shape-select] .shape-guide-photo")];
  if (!frames.length) return;
  const width = 360;
  const height = 480;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.environment = createStudioEnvironment(renderer);
  const key = new THREE.DirectionalLight("#fff4e8", 1.6);
  key.position.set(-3, 6, 6);
  scene.add(key, new THREE.HemisphereLight("#fffaf2", "#c9b8a0", 0.5));
  const camera = new THREE.PerspectiveCamera(24, width / height, 0.1, 50);
  camera.position.set(0, 1.6, 9.2);
  camera.lookAt(0, 1.55, 0);
  for (const frame of frames) {
    const shape = frame.closest("[data-shape-select]").dataset.shapeSelect;
    const nail = buildNail({ shape, length: "larga", color: "#e6cfc3", finish: "perla", french: "", decorations: [] }, 3);
    nail.scale.setScalar(1.8);
    nail.rotation.set(-0.18, -0.35, 0);
    scene.add(nail);
    renderer.render(scene, camera);
    const image = new Image();
    image.alt = "";
    image.src = renderer.domElement.toDataURL("image/png");
    frame.replaceChildren(image);
    scene.remove(nail);
    disposeNail(nail);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  renderer.dispose();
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
    try {
      const atelier = new NailAtelier(stage).init();
      connectToolbar(atelier);
      window.FloriAtelier = atelier;
    } catch (error) {
      console.error("No se pudo iniciar la vista 3D; se mantiene la ilustración.", error);
      stage.classList.remove("is-3d");
      stage.querySelector(".nail-stage__canvas")?.remove();
    }
  });
  whenNear(document.getElementById("guia"), () => {
    renderShapeGuide().catch((error) => console.error("No se pudo renderizar la guía de formas.", error));
  }, "800px");
}

start();
