// Flori Nails · portada: uñas 3D de lujo flotando alrededor de la foto principal.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/RoomEnvironment.js";
import { buildNail, getSparkleTexture } from "./nails3d.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const FLOATING_NAILS = [
  {
    design: { shape: "almendra", length: "larga", color: "#073b3e", finish: "brillante", french: "", decorations: ["trazos"] },
    position: [-4.7, -1.0, 1.2], rotation: [0.25, 0.2, -0.45], scale: 2.6
  },
  {
    design: { shape: "ovalada", length: "mediana", color: "#e5dbe0", finish: "perla", french: "micro-frances", decorations: ["perlas"] },
    position: [-3.3, 3.2, -0.4], rotation: [0.2, -0.4, 0.35], scale: 1.6
  },
  {
    design: { shape: "coffin", length: "larga", color: "#c5a36d", finish: "cromado", french: "", decorations: [] },
    position: [4.5, -3.0, 1.6], rotation: [0.3, -0.2, 0.6], scale: 2.3
  },
  {
    design: { shape: "stiletto", length: "xl", color: "#182b49", finish: "cat-eye", french: "", decorations: ["destellos"] },
    position: [4.7, 3.4, -1.2], rotation: [0.15, 0.4, -0.3], scale: 1.5
  },
  {
    design: { shape: "squoval", length: "corta", color: "#cba397", finish: "brillante", french: "frances-clasico", decorations: ["cristales"] },
    position: [-0.4, -4.6, 2.2], rotation: [0.5, 0.2, 1.15], scale: 1.45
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
  const host = document.querySelector(".hero-art");
  if (!host || !webglAvailable()) return;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.domElement.className = "hero-3d";
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight("#fff3e2", "#0a3537", 0.4));
  const key = new THREE.DirectionalLight("#fff0da", 2.0);
  key.position.set(-6, 8, 10);
  scene.add(key);
  const rim = new THREE.DirectionalLight("#f0c983", 2.4);
  rim.position.set(8, 3, -6);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 24);

  const group = new THREE.Group();
  scene.add(group);
  const nails = FLOATING_NAILS.map((item, index) => {
    const nail = buildNail(item.design, index + 11);
    const holder = new THREE.Group();
    nail.position.y = -nail.userData.total / 2;
    holder.add(nail);
    holder.position.set(...item.position);
    holder.rotation.set(...item.rotation);
    holder.scale.setScalar(item.scale);
    holder.userData = { ...item, phase: index * 1.3, band: nail.userData.material.userData.catEye };
    group.add(holder);
    return holder;
  });

  // Polvo de oro flotante.
  const dustCount = window.innerWidth < 700 ? 70 : 150;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 16;
    dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 14;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 6;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
    map: getSparkleTexture(),
    color: "#f2d9a4",
    size: 0.32,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  scene.add(dust);

  const pointer = new THREE.Vector2();
  const smoothPointer = new THREE.Vector2();
  window.addEventListener("pointermove", (event) => {
    pointer.set(event.clientX / window.innerWidth - 0.5, event.clientY / window.innerHeight - 0.5);
  }, { passive: true });

  let scrollFactor = 0;
  window.addEventListener("scroll", () => {
    scrollFactor = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
  }, { passive: true });

  const resize = () => {
    const { clientWidth, clientHeight } = renderer.domElement;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    // En pantallas estrechas las uñas se agrupan más cerca de la foto.
    group.scale.setScalar(Math.min(1, camera.aspect * 0.95));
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
    const intro = reduceMotion ? 1 : Math.min(1, (performance.now() - introStart) / 1800);
    const ease = 1 - Math.pow(1 - intro, 3);
    smoothPointer.lerp(pointer, 0.05);
    nails.forEach((holder, index) => {
      const { position, rotation, phase } = holder.userData;
      const drift = reduceMotion ? 0 : 1;
      holder.position.set(
        position[0] + Math.sin(t * 0.5 + phase) * 0.18 * drift + smoothPointer.x * (1 + index * 0.25),
        position[1] + Math.sin(t * 0.7 + phase) * 0.32 * drift - smoothPointer.y * (0.8 + index * 0.2) - (1 - ease) * 3 + scrollFactor * (index % 2 ? 2 : -1.5),
        position[2]
      );
      holder.rotation.set(
        rotation[0] + Math.sin(t * 0.4 + phase) * 0.18 * drift + smoothPointer.y * 0.5,
        rotation[1] + Math.sin(t * 0.45 + phase) * 0.75 * drift + smoothPointer.x * 0.8 + (1 - ease) * 2,
        rotation[2] + Math.sin(t * 0.3 + phase) * 0.08 * drift
      );
      if (holder.userData.band) holder.userData.band.offset.y = Math.sin(holder.rotation.y * 1.4) * 0.3;
      holder.visible = ease > 0.02;
    });
    dust.rotation.y = t * 0.03;
    dust.position.y = (reduceMotion ? 0 : Math.sin(t * 0.2) * 0.3) + scrollFactor * 1.5;
    dust.material.opacity = 0.75 * ease;
    renderer.render(scene, camera);
  });
}

if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 1200 });
else setTimeout(start, 300);
