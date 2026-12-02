// Flori Nails · portada: tres uñas 3D con luz de estudio flotando junto a la foto.
import * as THREE from "three";
import { buildNail, createStudioEnvironment } from "./nails3d.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const FLOATING_NAILS = [
  {
    design: { shape: "almendra", length: "larga", color: "#0b4044", finish: "brillante", french: "", decorations: ["trazos"] },
    position: [-3.7, -1.5, 2], rotation: [0.12, 0.35, -0.42], scale: 2.2
  },
  {
    design: { shape: "coffin", length: "larga", color: "#c9a56a", finish: "cromado", french: "", decorations: [] },
    position: [3.6, -3.4, 1.5], rotation: [0.2, -0.3, 0.55], scale: 1.9
  },
  {
    design: { shape: "ovalada", length: "mediana", color: "#efe2e4", finish: "perla", french: "micro-frances", decorations: ["perlas"] },
    position: [3.4, 3.4, 0.6], rotation: [0.15, -0.25, 0.32], scale: 1.5
  }
];

function webglAvailable() {
  try {
    return Boolean(window.WebGL2RenderingContext && document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

function start() {
  const host = document.querySelector(".hero__art");
  if (!host || !webglAvailable()) return;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.className = "hero-3d";
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.environment = createStudioEnvironment(renderer);
  scene.environmentIntensity = 0.85;
  const key = new THREE.DirectionalLight("#fff2e0", 1.8);
  key.position.set(-6, 8, 10);
  scene.add(key, new THREE.HemisphereLight("#fff3e2", "#0a3537", 0.35));
  const rim = new THREE.DirectionalLight("#f0c983", 1.6);
  rim.position.set(8, 3, -6);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 24);

  const group = new THREE.Group();
  scene.add(group);
  const nails = FLOATING_NAILS.map((item, index) => {
    const nail = buildNail(item.design, index + 21);
    const holder = new THREE.Group();
    nail.position.y = -nail.userData.total / 2;
    holder.add(nail);
    holder.position.set(...item.position);
    holder.rotation.set(...item.rotation);
    holder.scale.setScalar(item.scale);
    holder.userData = { ...item, phase: index * 1.7 };
    group.add(holder);
    return holder;
  });

  const pointer = new THREE.Vector2();
  const smooth = new THREE.Vector2();
  window.addEventListener("pointermove", (event) => {
    pointer.set(event.clientX / window.innerWidth - 0.5, event.clientY / window.innerHeight - 0.5);
  }, { passive: true });

  const resize = () => {
    const { clientWidth, clientHeight } = renderer.domElement;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    // En pantallas estrechas las uñas se acercan a la foto y se reducen.
    const compact = window.innerWidth < 700;
    group.scale.setScalar(compact ? 0.78 : 1);
  };
  new ResizeObserver(resize).observe(renderer.domElement);
  resize();

  let visible = true;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  }).observe(host);

  const clock = new THREE.Clock();
  const introStart = performance.now();
  renderer.setAnimationLoop(() => {
    if (!visible || document.hidden) return;
    const t = clock.getElapsedTime();
    const intro = reduceMotion ? 1 : Math.min(1, (performance.now() - introStart - 500) / 1600);
    const ease = Math.max(0, 1 - Math.pow(1 - Math.max(intro, 0), 3));
    smooth.lerp(pointer, 0.04);
    const motion = reduceMotion ? 0 : 1;
    nails.forEach((holder, index) => {
      const { position, rotation, phase } = holder.userData;
      holder.position.set(
        position[0] * (window.innerWidth < 700 ? 0.92 : 1) + smooth.x * (0.6 + index * 0.3),
        position[1] + Math.sin(t * 0.6 + phase) * 0.22 * motion - smooth.y * (0.5 + index * 0.2) - (1 - ease) * 2.5,
        position[2]
      );
      holder.rotation.set(
        rotation[0] + Math.sin(t * 0.4 + phase) * 0.12 * motion + smooth.y * 0.35,
        rotation[1] + Math.sin(t * 0.35 + phase) * 0.45 * motion + smooth.x * 0.6,
        rotation[2]
      );
      holder.scale.setScalar(holder.userData.scale * (0.85 + 0.15 * ease));
      holder.visible = ease > 0.01;
    });
    renderer.render(scene, camera);
  });
}

if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 1500 });
else setTimeout(start, 400);
