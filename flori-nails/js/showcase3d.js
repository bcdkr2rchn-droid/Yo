// Flori Nails · "La colección". Una uña joya flota dentro de un arco de oro sobre
// terciopelo petróleo, con luz dorada y gota de ámbar. Se gira arrastrando y se
// recorren los diseños de autor.
import * as THREE from "three";
import { buildNail, disposeNail, buildVitrine, createNailBezel, LENGTH_FACTORS } from "./nails3d.js";

const COLLECTION = [
  {
    name: "Nácar joya",
    detail: "Ovalada · nácar iridiscente engastado en oro",
    design: { shape: "ovalada", length: "larga", color: "#efe5e8", finish: "perla", french: "", decorations: [] },
    bezel: true
  },
  {
    name: "Petróleo y oro",
    detail: "Almendra larga · gel brillante · trazos de oro",
    design: { shape: "almendra", length: "larga", color: "#0b4044", finish: "brillante", french: "", decorations: ["trazos"] }
  },
  {
    name: "Oro espejo",
    detail: "Coffin larga · cromado champagne",
    design: { shape: "coffin", length: "larga", color: "#c9a56a", finish: "cromado", french: "", decorations: [] }
  },
  {
    name: "Noche cat eye",
    detail: "Stiletto XL · cat eye azul noche",
    design: { shape: "stiletto", length: "xl", color: "#182b49", finish: "cat-eye", french: "", decorations: ["destellos"] }
  },
  {
    name: "Francés joya",
    detail: "Cuadrada suave · francés clásico con gemas",
    design: { shape: "squoval", length: "larga", color: "#e6c5b8", finish: "brillante", french: "frances-clasico", decorations: ["cristales"] }
  },
  {
    name: "Vino terciopelo",
    detail: "Bailarina larga · acabado terciopelo",
    design: { shape: "bailarina", length: "larga", color: "#783b51", finish: "terciopelo", french: "", decorations: [] }
  }
];

const NAIL_HEIGHT = 2.7;
const NAIL_CENTER = 2.75;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglAvailable() {
  try {
    return Boolean(window.WebGL2RenderingContext && document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

class Collection {
  constructor(stage) {
    this.stage = stage;
    this.index = 0;
    this.spin = 0;
    this.dragSpin = 0;
    this.dragging = false;
    this.pending = null;
    this.lastInteraction = performance.now();
    this.visible = false;
    this.clock = new THREE.Clock();
  }

  init() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.6 : 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "collection-stage__canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    this.stage.append(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.parts = buildVitrine(this.scene, renderer, { archSize: { halfWidth: 2.05, legHeight: 3.2 } });
    this.parts.drop.position.set(0, 0.62, 0.1);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

    this.holder = new THREE.Group();
    this.holder.position.set(0, NAIL_CENTER, 0.1);
    this.scene.add(this.holder);
    this.setPiece(COLLECTION[0]);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.stage);
    this.bindPointer();
    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
    }).observe(this.stage);
    this.stage.classList.add("is-3d");
    renderer.setAnimationLoop(() => this.frame());
    return this;
  }

  resize() {
    const { clientWidth, clientHeight } = this.stage;
    if (!clientWidth || !clientHeight) return;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(3.1 / (tan * this.camera.aspect), 3.35 / tan);
    this.camera.position.set(0, 3.6, distance);
    this.camera.lookAt(0, 2.55, 0);
    this.camera.updateProjectionMatrix();
  }

  setPiece(item) {
    if (this.piece) {
      this.holder.remove(this.piece);
      this.piece.traverse((child) => {
        if (child.userData?.isNail) disposeNail(child);
      });
    }
    const piece = new THREE.Group();
    const nail = buildNail(item.design, 41);
    nail.userData.isNail = true;
    const total = LENGTH_FACTORS[item.design.length] || 1.38;
    const scale = NAIL_HEIGHT / total;
    const content = new THREE.Group();
    content.add(nail);
    if (item.bezel) content.add(createNailBezel(item.design.shape, item.design.length));
    content.scale.setScalar(scale);
    content.position.y = -NAIL_HEIGHT / 2;
    content.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    piece.add(content);
    piece.userData.band = nail.userData.material.userData.catEye;
    this.piece = piece;
    this.holder.add(piece);
  }

  go(delta) {
    const next = (this.index + delta + COLLECTION.length) % COLLECTION.length;
    this.show(next);
  }

  show(index) {
    this.index = index;
    this.lastInteraction = performance.now();
    this.pending = { item: COLLECTION[index], start: performance.now(), swapped: false };
    if (reduceMotion) {
      this.setPiece(COLLECTION[index]);
      this.pending = null;
    }
    this.onChange?.(index);
  }

  bindPointer() {
    const canvas = this.renderer.domElement;
    let lastX = 0;
    canvas.addEventListener("pointerdown", (event) => {
      this.dragging = true;
      lastX = event.clientX;
      canvas.setPointerCapture(event.pointerId);
      this.stage.classList.add("is-grabbing");
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!this.dragging) return;
      this.dragSpin += ((event.clientX - lastX) / this.stage.clientWidth) * 5;
      lastX = event.clientX;
      this.lastInteraction = performance.now();
    });
    const release = () => {
      this.dragging = false;
      this.stage.classList.remove("is-grabbing");
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
  }

  frame() {
    if (!this.visible || document.hidden) return;
    const now = performance.now();
    const dt = Math.min(this.clock.getDelta(), 0.5);
    const t = this.clock.elapsedTime;
    const smoothing = (rate) => 1 - Math.pow(1 - rate, dt * 60);

    if (!this.dragging && !reduceMotion && now - this.lastInteraction > 6500) this.go(1);

    let transition = 0;
    let dip = 0;
    if (this.pending) {
      const p = Math.min(1, (now - this.pending.start) / 1100);
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      transition = eased * Math.PI * 2;
      dip = Math.sin(p * Math.PI);
      if (!this.pending.swapped && p >= 0.25) {
        this.setPiece(this.pending.item);
        this.pending.swapped = true;
      }
      if (p >= 1) this.pending = null;
    }
    // El giro por arrastre vuelve despacio a la pose de frente.
    if (!this.dragging) this.dragSpin += (Math.round(this.dragSpin / (Math.PI * 2)) * Math.PI * 2 - this.dragSpin) * smoothing(0.03);
    const sway = reduceMotion ? 0 : Math.sin(t * 0.45) * 0.42;
    this.holder.rotation.set(-0.06, sway + transition + this.dragSpin, reduceMotion ? 0 : Math.sin(t * 0.6) * 0.03);
    this.holder.position.y = NAIL_CENTER + (reduceMotion ? 0 : Math.sin(t * 0.9) * 0.07) + dip * 0.15;
    this.holder.scale.setScalar(1 - dip * 0.1);
    if (this.piece?.userData.band) this.piece.userData.band.offset.y = Math.sin(this.holder.rotation.y * 1.8) * 0.3;
    if (this.parts.drop && !reduceMotion) {
      this.parts.drop.position.y = 0.62 + Math.sin(t * 1.3) * 0.04;
      this.parts.drop.rotation.y = t * 0.4;
    }
    if (this.parts.arch?.userData.star && !reduceMotion) this.parts.arch.userData.star.rotation.y = Math.sin(t * 0.8) * 0.5;
    this.renderer.render(this.scene, this.camera);
  }
}

function start() {
  const stage = document.getElementById("showcase-stage");
  if (!stage) return;
  const name = document.getElementById("showcase-name");
  const detail = document.getElementById("showcase-detail");
  const counter = document.getElementById("showcase-index");
  const dots = document.getElementById("showcase-dots");
  const caption = name?.closest(".collection-caption");

  const render = (index) => {
    const item = COLLECTION[index];
    if (!item || !name) return;
    caption?.classList.remove("is-changing");
    void caption?.offsetWidth;
    caption?.classList.add("is-changing");
    counter.textContent = `${String(index + 1).padStart(2, "0")} / ${String(COLLECTION.length).padStart(2, "0")}`;
    name.textContent = item.name;
    detail.textContent = item.detail;
    dots?.querySelectorAll("button").forEach((dot, i) => dot.setAttribute("aria-current", String(i === index)));
  };

  if (dots) {
    COLLECTION.forEach((item, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", `Ver ${item.name}`);
      dot.addEventListener("click", () => collection?.show(index));
      dots.append(dot);
    });
  }
  render(0);

  if (!webglAvailable()) return;
  let collection = null;
  const launcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    launcher.disconnect();
    try {
      collection = new Collection(stage).init();
      collection.onChange = render;
      document.getElementById("showcase-controls")?.removeAttribute("hidden");
    } catch (error) {
      console.error("No se pudo iniciar la colección 3D; se muestra la imagen.", error);
    }
  }, { rootMargin: "400px" });
  launcher.observe(stage);

  document.getElementById("showcase-prev")?.addEventListener("click", () => collection?.go(-1));
  document.getElementById("showcase-next")?.addEventListener("click", () => collection?.go(1));
  document.getElementById("showcase-try")?.addEventListener("click", () => {
    const item = COLLECTION[collection ? collection.index : 0];
    window.FloriDesigner?.applyDesign({ ...item.design, colors: [item.design.color] });
    document.getElementById("disena")?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
