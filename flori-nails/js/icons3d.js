// Flori Nails · íconos 3D flotantes de cada apartado. Un solo renderizador
// dibuja cada pieza de joyería en su propio lienzo y solo anima las visibles.
import * as THREE from "three";
import {
  buildNail,
  createStudioEnvironment,
  createGoldArch,
  createNailBezel,
  getOrnamentGold,
  sharedMaterials,
  LENGTH_FACTORS
} from "./nails3d.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const SIZE = 220;

function webglAvailable() {
  try {
    return Boolean(window.WebGL2RenderingContext && document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

const lacquer = () => new THREE.MeshPhysicalMaterial({ color: "#0b3f42", roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2 });

function starGeometry(outer = 1, inner = 0.3, depth = 0.18) {
  const shape = new THREE.Shape();
  for (let k = 0; k < 8; k += 1) {
    const a = (k * Math.PI) / 4 + Math.PI / 2;
    const r = k % 2 === 0 ? outer : inner;
    if (k === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 4 });
  geometry.center();
  return geometry;
}

function nailPiece(design, withBezel = false) {
  const group = new THREE.Group();
  const nail = buildNail(design, 51);
  const total = LENGTH_FACTORS[design.length];
  const content = new THREE.Group();
  content.add(nail);
  if (withBezel) content.add(createNailBezel(design.shape, design.length));
  content.position.y = -total / 2;
  group.add(content);
  return group;
}

// Piezas planas se balancean de frente; las redondas giran completas.
const SPIN = new Set(["gem", "bottle", "pearl"]);

const ICONS = {
  // Colección: brillante de talla redonda.
  gem: () => {
    const profile = [
      new THREE.Vector2(0, -0.86),
      new THREE.Vector2(1, -0.05),
      new THREE.Vector2(1, 0.05),
      new THREE.Vector2(0.62, 0.36),
      new THREE.Vector2(0, 0.38)
    ];
    const geometry = new THREE.LatheGeometry(profile, 12).toNonIndexed();
    geometry.computeVertexNormals();
    const gem = new THREE.Mesh(geometry, sharedMaterials().gem);
    gem.rotation.x = 0.35;
    const group = new THREE.Group();
    group.add(gem);
    group.scale.setScalar(0.95);
    return group;
  },
  // Trabajos: uña de nácar dentro del arco de oro.
  frame: () => {
    const group = new THREE.Group();
    const arch = createGoldArch({ halfWidth: 0.78, legHeight: 0.95, tube: 0.05 });
    arch.position.y = -1.25;
    const nail = nailPiece({ shape: "almendra", length: "larga", color: "#efe5e8", finish: "perla", french: "", decorations: [] });
    nail.scale.setScalar(0.92);
    nail.position.set(0, -0.05, 0.15);
    group.add(arch, nail);
    return group;
  },
  // Servicios: frasco de esmalte con tapa dorada.
  bottle: () => {
    const group = new THREE.Group();
    const bodyProfile = [];
    for (let i = 0; i <= 16; i += 1) {
      const t = i / 16;
      const y = -0.9 + t * 1.25;
      const r = 0.62 - Math.pow(Math.max(0, t - 0.78) / 0.22, 2) * 0.36 + (t < 0.06 ? -0.06 * (1 - t / 0.06) : 0);
      bodyProfile.push(new THREE.Vector2(Math.max(0.05, r), y));
    }
    const glass = new THREE.Mesh(
      new THREE.LatheGeometry(bodyProfile, 48),
      new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0, transmission: 1, thickness: 0.4, ior: 1.5, clearcoat: 1, envMapIntensity: 1.6, transparent: true, opacity: 0.35 })
    );
    const liquid = new THREE.Mesh(
      new THREE.LatheGeometry(bodyProfile.map((v) => new THREE.Vector2(v.x * 0.9, Math.min(v.y, 0.2) * 0.96)), 48),
      new THREE.MeshPhysicalMaterial({ color: "#0b4a4d", roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.3 })
    );
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.14, 32), getOrnamentGold());
    neck.position.y = 0.42;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.78, 48), getOrnamentGold());
    cap.position.y = 0.88;
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), getOrnamentGold());
    top.scale.y = 0.3;
    top.position.y = 1.27;
    group.add(liquid, glass, neck, cap, top);
    group.position.y = -0.18;
    group.rotation.z = -0.22;
    return group;
  },
  // El ritual: pincel de nail art.
  brush: () => {
    const group = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.075, 1.7, 32), lacquer());
    handle.position.y = 0.55;
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.5, 32), getOrnamentGold());
    ferrule.position.y = -0.55;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 12, 40), getOrnamentGold());
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.32;
    const bristles = new THREE.Mesh(
      new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.62), new THREE.Vector2(0.05, -0.45), new THREE.Vector2(0.1, -0.15), new THREE.Vector2(0.11, 0)], 24),
      new THREE.MeshPhysicalMaterial({ color: "#5a3a26", roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color("#c9935c") })
    );
    bristles.position.y = -0.8;
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), new THREE.MeshPhysicalMaterial({ color: "#d4a35a", metalness: 1, roughness: 0.15 }));
    drop.position.y = -1.48;
    drop.scale.y = 1.3;
    group.add(handle, ferrule, ring, bristles, drop);
    group.rotation.z = -0.75;
    group.scale.setScalar(1.12);
    return group;
  },
  // Atelier: abanico de tres uñas, como el emblema de la marca.
  fan: () => {
    const group = new THREE.Group();
    [-0.5, 0, 0.5].forEach((angle, index) => {
      const nail = nailPiece({ shape: "almendra", length: "larga", color: "#0b4044", finish: "brillante", french: "", decorations: ["destellos"] });
      nail.scale.setScalar(index === 1 ? 0.78 : 0.68);
      const arm = new THREE.Group();
      nail.position.y = 1.05;
      arm.add(nail);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 12), getOrnamentGold());
      stem.position.y = 0.36;
      arm.add(stem);
      arm.rotation.z = -angle;
      group.add(arm);
    });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 32, 24), getOrnamentGold());
    group.add(knob);
    group.position.y = -0.8;
    group.scale.setScalar(1.18);
    return group;
  },
  // Formas: uña engastada en oro.
  nail: () => {
    const piece = nailPiece({ shape: "almendra", length: "larga", color: "#e9d6d2", finish: "perla", french: "", decorations: [] }, true);
    piece.scale.setScalar(1.12);
    return piece;
  },
  // A domicilio: casita lacada con puerta dorada.
  house: () => {
    const group = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-0.8, -0.75);
    shape.lineTo(0.8, -0.75);
    shape.lineTo(0.8, 0.2);
    shape.lineTo(0, 0.92);
    shape.lineTo(-0.8, 0.2);
    shape.closePath();
    const door = new THREE.Path();
    door.moveTo(-0.2, -0.75);
    door.lineTo(-0.2, -0.15);
    door.absarc(0, -0.15, 0.2, Math.PI, 0, true);
    door.lineTo(0.2, -0.75);
    shape.holes.push(door);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 4 }), lacquer());
    body.position.z = -0.18;
    const roofPoints = [new THREE.Vector3(-0.95, 0.18, 0.24), new THREE.Vector3(0, 1.03, 0.24), new THREE.Vector3(0.95, 0.18, 0.24)];
    const roof = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(roofPoints, false, "catmullrom", 0), 40, 0.06, 12), getOrnamentGold());
    const star = new THREE.Mesh(starGeometry(1, 0.32, 0.12), getOrnamentGold());
    star.scale.setScalar(0.16);
    star.position.set(0, 0.42, 0.28);
    group.add(body, roof, star);
    group.rotation.x = 0.1;
    return group;
  },
  // Sobre Flori: perla sobre un anillo de oro.
  pearl: () => {
    const group = new THREE.Group();
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 32), sharedMaterials().pearl);
    pearl.position.y = 0.32;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.08, 20, 80), getOrnamentGold());
    ring.rotation.x = Math.PI / 2 - 0.35;
    ring.position.y = -0.35;
    const prongs = new THREE.Group();
    for (let k = 0; k < 4; k += 1) {
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.5, 10), getOrnamentGold());
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      prong.position.set(Math.cos(a) * 0.36, -0.05, Math.sin(a) * 0.36);
      prong.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      prongs.add(prong);
    }
    group.add(ring, prongs, pearl);
    group.position.y = -0.05;
    return group;
  },
  // Preguntas: estrella de la marca en oro pulido.
  star: () => {
    const star = new THREE.Mesh(starGeometry(1, 0.28, 0.2), getOrnamentGold());
    star.scale.setScalar(0.95);
    const group = new THREE.Group();
    group.add(star);
    return group;
  }
};

function start() {
  const slots = [...document.querySelectorAll(".section-icon[data-icon]")];
  if (!slots.length || !webglAvailable()) return;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.environment = createStudioEnvironment(renderer);
  scene.environmentIntensity = 1;
  const key = new THREE.DirectionalLight("#fff3e2", 1.6);
  key.position.set(-3, 4, 5);
  const rim = new THREE.DirectionalLight("#f3d39a", 1.4);
  rim.position.set(4, 2, -4);
  scene.add(key, rim, new THREE.HemisphereLight("#fff6ea", "#0a3d3f", 0.5));
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 6.4);

  const entries = slots.map((slot, index) => {
    const factory = ICONS[slot.dataset.icon];
    if (!factory) return null;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    slot.append(canvas);
    const object = factory();
    object.visible = false;
    const pivot = new THREE.Group();
    pivot.add(object);
    scene.add(pivot);
    const entry = { slot, ctx: canvas.getContext("2d"), pivot, phase: index * 1.3, visible: false, boost: 0, angle: 0, spin: SPIN.has(slot.dataset.icon) };
    const host = slot.closest("section, header, footer") || slot;
    host.addEventListener("pointerenter", () => {
      entry.boost = 1;
    });
    host.addEventListener("pointerleave", () => {
      entry.boost = 0;
    });
    return entry;
  }).filter(Boolean);

  const draw = (entry, t) => {
    entry.pivot.children[0].visible = true;
    const yaw = entry.spin ? entry.angle : Math.sin(entry.angle) * 0.65;
    entry.pivot.rotation.set(Math.sin(t * 0.7 + entry.phase) * 0.12, yaw, Math.sin(t * 0.5 + entry.phase) * 0.06);
    entry.pivot.position.y = reduceMotion ? 0 : Math.sin(t * 1.1 + entry.phase) * 0.08;
    renderer.render(scene, camera);
    entry.pivot.children[0].visible = false;
    entry.ctx.clearRect(0, 0, SIZE, SIZE);
    entry.ctx.drawImage(renderer.domElement, 0, 0);
  };

  const observer = new IntersectionObserver((items) => {
    items.forEach((item) => {
      const entry = entries.find((e) => e.slot === item.target);
      if (entry) entry.visible = item.isIntersecting;
    });
  }, { rootMargin: "80px" });
  entries.forEach((entry) => {
    observer.observe(entry.slot);
    entry.angle = entry.spin ? -0.4 : -0.5;
    draw(entry, 0);
  });
  if (reduceMotion) return;

  const clock = new THREE.Clock();
  let last = 0;
  const loop = () => {
    requestAnimationFrame(loop);
    const t = clock.getElapsedTime();
    if (document.hidden || t - last < 1 / 30) return;
    const dt = t - last;
    last = t;
    entries.forEach((entry) => {
      if (!entry.visible) return;
      entry.angle += dt * (0.45 + entry.boost * 1.6);
      draw(entry, t);
    });
  };
  requestAnimationFrame(loop);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
