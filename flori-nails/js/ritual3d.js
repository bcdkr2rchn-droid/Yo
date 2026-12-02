// Flori Nails · "El ritual". Una uña 3D se transforma paso a paso al desplazarse:
// uña natural → estructura → color → arte → brillo final.
import * as THREE from "three";
import { buildNail, disposeNail, buildVitrine } from "./nails3d.js";

const STEPS = [
  { shape: "ovalada", length: "corta", color: "#efc9bc", finish: "brillante", french: "frances-inverso", decorations: [] },
  { shape: "almendra", length: "larga", color: "#f1ddd3", finish: "brillante", french: "", decorations: [] },
  { shape: "almendra", length: "larga", color: "#0b4044", finish: "brillante", french: "", decorations: [] },
  { shape: "almendra", length: "larga", color: "#0b4044", finish: "brillante", french: "", decorations: ["trazos", "cristales"] },
  { shape: "almendra", length: "larga", color: "#0b4044", finish: "brillante", french: "", decorations: ["trazos", "cristales"] }
];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglAvailable() {
  try {
    return Boolean(window.WebGL2RenderingContext && document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

class Ritual {
  constructor(stage) {
    this.stage = stage;
    this.step = 0;
    this.pending = null;
    this.visible = false;
    this.clock = new THREE.Clock();
  }

  init() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.6 : 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "ritual__canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    this.stage.append(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;
    this.parts = buildVitrine(scene, renderer, { archSize: { halfWidth: 2.05, legHeight: 3.2 } });
    this.parts.drop.position.set(0, 0.55, 0.1);
    this.key = this.parts.spot;

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    this.holder = new THREE.Group();
    this.holder.position.set(0, 2.75, 0.1);
    scene.add(this.holder);
    this.setNail(STEPS[0]);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.stage);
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
    this.baseDistance = distance;
    this.camera.position.set(0, 3.6, distance);
    this.camera.lookAt(0, 2.55, 0);
    this.camera.updateProjectionMatrix();
  }

  setNail(design) {
    if (this.nail) {
      this.holder.remove(this.nail);
      disposeNail(this.nail);
    }
    const nail = buildNail(design, 7);
    nail.scale.setScalar(1.55);
    nail.position.y = -nail.userData.total * 0.775;
    nail.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    this.nail = nail;
    this.holder.add(nail);
  }

  goTo(step) {
    if (step === this.step && !this.pending) return;
    this.step = step;
    this.pending = { design: STEPS[step], start: performance.now(), swapped: false };
    if (reduceMotion) {
      this.setNail(STEPS[step]);
      this.pending = null;
    }
  }

  frame() {
    if (!this.visible || document.hidden) return;
    const t = this.clock.getElapsedTime();
    let spin = 0;
    let scale = 1;
    if (this.pending) {
      const p = Math.min(1, (performance.now() - this.pending.start) / 900);
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      spin = eased * Math.PI * 2;
      scale = 1 - Math.sin(p * Math.PI) * 0.12;
      if (!this.pending.swapped && p >= 0.25) {
        this.setNail(this.pending.design);
        this.pending.swapped = true;
      }
      if (p >= 1) this.pending = null;
    }
    const sway = reduceMotion ? 0 : Math.sin(t * 0.5) * 0.35;
    this.holder.rotation.set(-0.06 + (reduceMotion ? 0 : Math.sin(t * 0.4) * 0.04), sway + spin, -0.05);
    this.holder.scale.setScalar(scale);
    this.holder.position.y = 2.75 + (reduceMotion ? 0 : Math.sin(t * 0.9) * 0.06);
    // Paso final: la luz recorre la uña para mostrar el brillo espejo.
    const finale = this.step === 4 && !reduceMotion;
    this.key.position.x = finale ? Math.sin(t * 1.3) * 5 : 0.6;
    this.key.intensity = finale ? 95 : 70;
    if (!reduceMotion) this.parts.drop.position.y = 0.55 + Math.sin(t * 1.3) * 0.04;
    const targetZ = this.baseDistance * (finale ? 0.9 : 1);
    this.camera.position.z += (targetZ - this.camera.position.z) * 0.05;
    this.renderer.render(this.scene, this.camera);
  }
}

function start() {
  const stage = document.getElementById("ritual-stage");
  const steps = [...document.querySelectorAll(".ritual-step")];
  if (!stage || !steps.length) return;
  const counter = document.getElementById("ritual-current");
  let ritual = null;

  const activate = (index) => {
    steps.forEach((step, i) => step.classList.toggle("is-active", i === index));
    if (counter) counter.textContent = String(index + 1).padStart(2, "0");
    ritual?.goTo(index);
  };
  activate(0);
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) activate(Number(entry.target.dataset.step));
    });
  }, { rootMargin: window.matchMedia("(max-width: 980px)").matches ? "-62% 0px -30% 0px" : "-45% 0px -45% 0px" });
  steps.forEach((step) => observer.observe(step));

  if (!webglAvailable()) return;
  const launcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    launcher.disconnect();
    try {
      ritual = new Ritual(stage).init();
      const active = steps.findIndex((step) => step.classList.contains("is-active"));
      if (active > 0) ritual.goTo(active);
    } catch (error) {
      console.error("No se pudo iniciar el ritual 3D.", error);
    }
  }, { rootMargin: "600px" });
  launcher.observe(stage);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
