// Flori Nails · diseñador 3D. Esculpe una mano con superficies implícitas
// (marching cubes) y coloca encima uñas 3D que siguen el diseño elegido.
import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { RoomEnvironment } from "three/addons/RoomEnvironment.js";
import { MarchingCubes } from "three/addons/MarchingCubes.js";
import { buildNail, disposeNail, getSparkleTexture, FINISH_PROFILE } from "./nails3d.js";

const NAIL_NAMES = ["Pulgar", "Índice", "Medio", "Anular", "Meñique"];
const SKIN_TONES = [
  { id: "porcelana", label: "Porcelana", value: "#ecc3a8" },
  { id: "miel", label: "Miel", value: "#dcab8d" },
  { id: "canela", label: "Canela", value: "#c78d68" },
  { id: "cacao", label: "Cacao", value: "#966146" },
  { id: "ebano", label: "Ébano", value: "#65402c" }
];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Anatomía (centímetros aproximados) ----------

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

function buildChain(base, spreadDeg, lengths, radii, curls, roll = 0) {
  const points = [base.clone()];
  let pitch = 0;
  const spread = THREE.MathUtils.degToRad(spreadDeg);
  lengths.forEach((length, index) => {
    pitch += THREE.MathUtils.degToRad(curls[index]);
    const direction = v3(Math.sin(spread) * Math.cos(pitch), Math.cos(spread) * Math.cos(pitch), -Math.sin(pitch) + roll);
    direction.normalize();
    points.push(points[index].clone().addScaledVector(direction, length));
  });
  return { points, radii };
}

const FINGERS = [
  // Pulgar: sale del lateral de la palma, hacia arriba, afuera y adelante.
  {
    points: [v3(-2.7, -3.6, 0.2), v3(-4.9, -1.2, 1.0), v3(-6.1, 0.9, 1.45), v3(-6.85, 2.75, 1.6)],
    radii: [1.3, 1.02, 0.9, 0.8],
    dorsal: v3(-0.55, 0.1, 0.85)
  },
  { ...buildChain(v3(-2.35, 2.0, 0.15), -6, [4.3, 2.6, 2.15], [0.9, 0.8, 0.72, 0.65], [6, 9, 4]), dorsal: v3(0, 0, 1) },
  { ...buildChain(v3(-0.55, 2.35, 0.15), 0, [4.7, 2.9, 2.3], [0.92, 0.82, 0.74, 0.67], [5, 8, 4]), dorsal: v3(0, 0, 1) },
  { ...buildChain(v3(1.2, 2.15, 0.15), 6, [4.4, 2.75, 2.2], [0.88, 0.78, 0.7, 0.63], [6, 9, 5]), dorsal: v3(0, 0, 1) },
  { ...buildChain(v3(2.85, 1.55, 0.1), 14, [3.4, 2.1, 1.9], [0.76, 0.67, 0.6, 0.55], [7, 10, 6]), dorsal: v3(0, 0, 1) }
];

const KNUCKLES = FINGERS.slice(1).flatMap((finger) => {
  const [base, first, second] = finger.points;
  const lift = (point, radius, amount) => [point.x, point.y, point.z + radius * amount, radius * 0.62];
  return [lift(base.clone().lerp(first, 0.08), finger.radii[0], 0.42), lift(first, finger.radii[1], 0.28), lift(second, finger.radii[2], 0.22)];
});

// ---------- Funciones de distancia ----------

function sdRoundCone(px, py, pz, a, b, r1, r2) {
  const bax = b.x - a.x, bay = b.y - a.y, baz = b.z - a.z;
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pax = px - a.x, pay = py - a.y, paz = pz - a.z;
  const y = pax * bax + pay * bay + paz * baz;
  const z = y - l2;
  const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y;
  const x2 = xx * xx + xy * xy + xz * xz;
  const y2 = y * y * l2;
  const z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

function sdRoundBox(px, py, pz, hx, hy, hz, r) {
  const qx = Math.abs(px) - hx, qy = Math.abs(py) - hy, qz = Math.abs(pz) - hz;
  const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0);
  return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - r;
}

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function handDistance(x, y, z) {
  // Palma: algo más estrecha hacia la muñeca y abombada en el dorso.
  const py = y + 1.2;
  const taper = 1 + Math.max(0, -py) * 0.035;
  const dorsal = 0.32 * (1 - Math.min(1, (x * x) / 16));
  let d = sdRoundBox((x - 0.25) * taper, py, z - dorsal * 0.6, 2.75, 2.95, 0.05, 1.45);
  const wrist = sdRoundCone(x, y, z * 1.3, v3(0.2, -4.6, 0), v3(0.25, -8.6, -0.1), 2.55, 2.3);
  d = smin(d, wrist, 1.6);

  let fingers = Infinity;
  FINGERS.forEach((finger, index) => {
    const { points, radii } = finger;
    for (let s = 0; s < points.length - 1; s += 1) {
      const segment = sdRoundCone(x, y, z, points[s], points[s + 1], radii[s], radii[s + 1]);
      fingers = index === 0 && s === 0 ? fingers : Math.min(fingers, segment);
      if (index === 0 && s === 0) d = smin(d, segment, 1.4);
    }
  });
  d = smin(d, fingers, 0.9);
  // Nudillos: relieve suave sobre cada articulación del dorso.
  for (let k = 0; k < KNUCKLES.length; k += 1) {
    const [kx, ky, kz, kr] = KNUCKLES[k];
    const dx = x - kx, dy = y - ky, dz = z - kz;
    d = smin(d, Math.sqrt(dx * dx + dy * dy + dz * dz) - kr, 0.7);
  }
  return d;
}

// ---------- Escena ----------

function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(window.WebGL2RenderingContext && canvas.getContext("webgl2"));
  } catch {
    return false;
  }
}

async function sculptHand(material, onProgress) {
  const resolution = window.innerWidth < 700 ? 96 : 124;
  const half = 13;
  const center = v3(-1.4, 0.8, 0);
  const cubes = new MarchingCubes(resolution, material, false, false, 90000);
  cubes.isolation = 0;
  const { field, size, size2, halfsize } = cubes;
  for (let zi = 0; zi < size; zi += 1) {
    const z = center.z + ((zi - halfsize) / halfsize) * half;
    for (let yi = 0; yi < size; yi += 1) {
      const y = center.y + ((yi - halfsize) / halfsize) * half;
      const offset = size2 * zi + size * yi;
      for (let xi = 0; xi < size; xi += 1) {
        const x = center.x + ((xi - halfsize) / halfsize) * half;
        // Atajo: fuera del volumen de la mano basta con un valor negativo.
        if (z > 4 || z < -5) {
          field[offset + xi] = -3;
          continue;
        }
        field[offset + xi] = -handDistance(x, y, z);
      }
    }
    if (zi % 8 === 0) {
      onProgress?.(zi / size);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  cubes.update();
  const count = cubes.count;
  const geometry = new THREE.BufferGeometry();
  const positions = cubes.positionArray.slice(0, count * 3);
  const normals = cubes.normalArray.slice(0, count * 3);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = positions[i] * half + center.x;
    positions[i + 1] = positions[i + 1] * half + center.y;
    positions[i + 2] = positions[i + 2] * half + center.z;
    const nx = normals[i], ny = normals[i + 1], nz = normals[i + 2];
    const length = Math.hypot(nx, ny, nz) || 1;
    normals[i] = nx / length;
    normals[i + 1] = ny / length;
    normals[i + 2] = nz / length;
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

function nailFrame(finger) {
  const { points, radii } = finger;
  const start = points[2];
  const end = points[3];
  const direction = end.clone().sub(start).normalize();
  const dorsal = finger.dorsal.clone().addScaledVector(direction, -finger.dorsal.dot(direction)).normalize();
  const lateral = new THREE.Vector3().crossVectors(direction, dorsal).normalize();
  const length = start.distanceTo(end);
  const t = 0.26;
  const radius = THREE.MathUtils.lerp(radii[2], radii[3], t);
  const position = start.clone().addScaledVector(direction, length * t).addScaledVector(dorsal, radius * 1.0);
  const basis = new THREE.Matrix4().makeBasis(lateral, direction, dorsal);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(basis);
  return { position, quaternion, scale: radius * 1.95, dorsal };
}

class NailAtelier {
  constructor(stage) {
    this.stage = stage;
    this.nails = [];
    this.sparkles = [];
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
    this.loader = document.createElement("div");
    this.loader.className = "stage-loader";
    this.loader.innerHTML = '<span class="stage-loader__gem" aria-hidden="true"></span><span class="stage-loader__text">Esculpiendo tu mano en 3D…</span>';
    stage.append(this.loader);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "nail-stage__canvas";
    renderer.domElement.setAttribute("aria-label", "Mano en 3D con tu diseño de uñas. Arrastra para girarla y toca una uña para editarla.");
    renderer.domElement.setAttribute("role", "img");
    stage.append(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
    scene.environmentIntensity = 0.55;
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
    camera.position.set(2, 5, 40);
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 9;
    controls.maxDistance = 46;
    controls.minPolarAngle = 0.9;
    controls.maxPolarAngle = 2.05;
    controls.minAzimuthAngle = -1.1;
    controls.maxAzimuthAngle = 1.1;
    controls.rotateSpeed = 0.7;
    controls.zoomSpeed = 0.7;
    controls.target.set(-1, 3.6, 0);
    controls.addEventListener("start", () => {
      this.userActive = true;
      this.focus = null;
      this.stage.classList.add("is-grabbing");
    });
    controls.addEventListener("end", () => {
      this.userActive = false;
      this.lastInteraction = performance.now();
      this.stage.classList.remove("is-grabbing");
    });
    this.controls = controls;

    // Luces de estudio: principal cálida, contraluz dorado y relleno petróleo.
    scene.add(new THREE.HemisphereLight("#fff4e6", "#0b3a3c", 0.32));
    const key = new THREE.DirectionalLight("#fff1df", 1.9);
    key.position.set(-15, 12, 13);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 16;
    key.shadow.camera.bottom = -12;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 5;
    scene.add(key);
    const rim = new THREE.DirectionalLight("#f3cf8f", 2.6);
    rim.position.set(12, 8, -14);
    scene.add(rim);
    const fill = new THREE.PointLight("#8fd0c4", 40, 60, 2);
    fill.position.set(10, -4, 12);
    scene.add(fill);

    this.handGroup = new THREE.Group();
    this.handGroup.rotation.set(0.06, -0.2, 0.02);
    scene.add(this.handGroup);

    this.skin = new THREE.MeshPhysicalMaterial({
      color: SKIN_TONES[1].value,
      emissive: new THREE.Color("#3a120a"),
      emissiveIntensity: 0.05,
      roughness: 0.5,
      sheen: 0.45,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color("#ffd9c4"),
      clearcoat: 0.12,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.35
    });

    this.resize();
    new ResizeObserver(() => this.resize()).observe(stage);

    const geometry = await sculptHand(this.skin, (progress) => {
      this.loader.style.setProperty("--progress", progress.toFixed(2));
    });
    const hand = new THREE.Mesh(geometry, this.skin);
    hand.castShadow = true;
    hand.receiveShadow = true;
    this.handGroup.add(hand);

    this.frames = FINGERS.map(nailFrame);
    this.setupSparkles();
    this.bindPointer();
    this.loader.classList.add("is-done");
    setTimeout(() => this.loader.remove(), 900);
    stage.classList.add("is-3d");

    const snapshot = window.FloriDesigner?.getState?.();
    if (snapshot) this.applyDesign(snapshot);
    document.addEventListener("flori:design", (event) => this.applyDesign(event.detail));

    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
    }, { rootMargin: "120px" }).observe(stage);

    this.introStart = performance.now();
    renderer.setAnimationLoop(() => this.frame());
    return this;
  }

  resize() {
    const { clientWidth, clientHeight } = this.stage;
    if (!clientWidth || !clientHeight) return;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.fov = clientWidth / clientHeight < 0.95 ? 36 : 30;
    this.camera.updateProjectionMatrix();
  }

  applyDesign({ nails, selected }) {
    if (!this.frames) return;
    nails.forEach((design, index) => {
      const key = JSON.stringify(design);
      const current = this.nails[index];
      if (current && current.userData.key === key) return;
      if (current) {
        this.handGroup.remove(current);
        disposeNail(current);
      }
      const frame = this.frames[index];
      const nail = buildNail(design, index + 1);
      nail.position.copy(frame.position);
      nail.quaternion.copy(frame.quaternion);
      nail.scale.setScalar(frame.scale);
      nail.userData.key = key;
      nail.userData.index = index;
      nail.userData.design = design;
      nail.userData.mesh.userData.nailIndex = index;
      this.handGroup.add(nail);
      this.nails[index] = nail;
      if (current) this.pulse.set(index, performance.now());
    });
    if (selected !== this.selected) {
      this.selected = selected;
      if (selected === "all") this.setView("mano");
      else this.focusNail(selected);
    }
  }

  nailWorldPosition(index) {
    const nail = this.nails[index];
    if (!nail) return null;
    const total = nail.userData.total;
    return nail.localToWorld(new THREE.Vector3(0, total * 0.45, 0.1));
  }

  focusNail(index) {
    const target = this.nailWorldPosition(index);
    if (!target) return;
    const normal = this.frames[index].dorsal.clone().applyQuaternion(this.handGroup.quaternion);
    const cameraPosition = target.clone().addScaledVector(normal, 14).add(v3(0, 2.2, 0));
    this.focus = { target, position: cameraPosition };
  }

  setView(view) {
    const views = {
      mano: { target: v3(-1, 3.6, 0), position: v3(2, 5, 40) },
      cerca: { target: v3(-0.6, 9.6, 0.2), position: v3(0.5, 12.5, 21) },
      perfil: { target: v3(-0.8, 3.2, 0), position: v3(27, 7, 21) }
    };
    this.focus = views[view] || views.mano;
  }

  setSkin(value) {
    this.skin.color.set(value);
  }

  setupSparkles() {
    const material = new THREE.SpriteMaterial({
      map: getSparkleTexture(),
      color: "#fff4dc",
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true
    });
    for (let i = 0; i < 6; i += 1) {
      const sprite = new THREE.Sprite(material.clone());
      sprite.visible = false;
      sprite.userData.life = 0;
      this.scene.add(sprite);
      this.sparkles.push(sprite);
    }
    this.nextSparkle = 0;
  }

  spawnSparkle(now) {
    const shiny = this.nails.filter((nail) => {
      const design = nail?.userData.design;
      if (!design) return false;
      return (design.decorations || []).some((item) => ["cristales", "perlas", "destellos"].includes(item))
        || ["cromado", "glitter", "perla", "cat-eye", "brillante"].includes(design.finish);
    });
    if (!shiny.length) return;
    const sprite = this.sparkles.find((item) => !item.visible);
    if (!sprite) return;
    const nail = shiny[Math.floor(Math.random() * shiny.length)];
    const total = nail.userData.total;
    const point = nail.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 0.45, total * (0.2 + Math.random() * 0.6), 0.12));
    sprite.position.copy(point);
    sprite.userData.born = now;
    sprite.userData.size = 0.7 + Math.random() * 0.9;
    sprite.visible = true;
  }

  bindPointer() {
    const canvas = this.renderer.domElement;
    this.tooltip = document.createElement("span");
    this.tooltip.className = "stage-tooltip";
    this.tooltip.hidden = true;
    this.stage.append(this.tooltip);
    let downAt = null;
    const pick = (event) => {
      const rect = canvas.getBoundingClientRect();
      this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const meshes = this.nails.filter(Boolean).map((nail) => nail.userData.mesh);
      const hit = this.raycaster.intersectObjects(meshes, false)[0];
      return hit ? hit.object.userData.nailIndex : null;
    };
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      const index = pick(event);
      canvas.style.cursor = index === null ? "grab" : "pointer";
      if (index === null) {
        this.tooltip.hidden = true;
        return;
      }
      const rect = this.stage.getBoundingClientRect();
      this.tooltip.textContent = `${NAIL_NAMES[index]} · toca para editar`;
      this.tooltip.style.transform = `translate(${event.clientX - rect.left + 14}px, ${event.clientY - rect.top - 10}px)`;
      this.tooltip.hidden = false;
    });
    canvas.addEventListener("pointerleave", () => {
      this.tooltip.hidden = true;
    });
    canvas.addEventListener("pointerdown", (event) => {
      downAt = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener("pointerup", (event) => {
      if (!downAt || Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 6) return;
      const index = pick(event);
      if (index !== null) window.FloriDesigner?.selectNail(index);
    });
  }

  frame() {
    if (!this.visible || document.hidden) return;
    const now = performance.now();
    const t = this.clock.getElapsedTime();
    const controls = this.controls;

    if (this.focus && !this.userActive) {
      const ease = reduceMotion ? 1 : 0.075;
      controls.target.lerp(this.focus.target, ease);
      this.camera.position.lerp(this.focus.position, ease);
      if (this.camera.position.distanceTo(this.focus.position) < 0.05) this.focus = null;
    }

    const idle = !this.userActive && now - this.lastInteraction > 2500;
    if (this.autoRotate && !this.userActive) {
      this.handGroup.rotation.y += reduceMotion ? 0 : 0.006;
    } else if (idle && !reduceMotion) {
      const sway = -0.2 + Math.sin(t * 0.38) * 0.13;
      this.handGroup.rotation.y += (sway - this.handGroup.rotation.y) * 0.02;
      this.handGroup.position.y = Math.sin(t * 0.9) * 0.12;
    }

    // Intro: la mano aparece girando suavemente.
    const intro = Math.min(1, (now - this.introStart) / 1600);
    if (intro < 1 && !reduceMotion) {
      const e = 1 - Math.pow(1 - intro, 3);
      this.handGroup.scale.setScalar(0.92 + 0.08 * e);
    } else {
      this.handGroup.scale.setScalar(1);
    }

    // Cat eye: la línea de luz se desliza al girar la mano, como el imán real.
    const azimuth = controls.getAzimuthalAngle() + this.handGroup.rotation.y;
    this.nails.forEach((nail, index) => {
      if (!nail) return;
      const band = nail.userData.material.userData.catEye;
      if (band) band.offset.y = Math.sin(azimuth * 1.6 + index * 0.4) * 0.28 + Math.sin(t * 0.8) * 0.04;
      const started = this.pulse.get(index);
      let scale = this.frames[index].scale;
      if (started) {
        const p = (now - started) / 520;
        if (p >= 1) this.pulse.delete(index);
        else scale *= 1 + Math.sin(p * Math.PI) * 0.07;
      }
      if (this.selected === index && !reduceMotion) scale *= 1 + Math.sin(t * 3.2) * 0.012;
      nail.scale.setScalar(scale);
    });

    if (!reduceMotion && now > this.nextSparkle) {
      this.spawnSparkle(now);
      this.nextSparkle = now + 260 + Math.random() * 520;
    }
    this.sparkles.forEach((sprite) => {
      if (!sprite.visible) return;
      const p = (now - sprite.userData.born) / 750;
      if (p >= 1) {
        sprite.visible = false;
        return;
      }
      const s = Math.sin(p * Math.PI) * sprite.userData.size;
      sprite.scale.set(s, s, s);
      sprite.material.rotation = p * 1.4;
      sprite.material.opacity = Math.sin(p * Math.PI);
    });

    controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  snapshot() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }
}

// ---------- Controles del escenario ----------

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
  const background = ctx.createRadialGradient(width / 2, height * 0.42, 60, width / 2, height * 0.5, height * 0.75);
  background.addColorStop(0, "#14494a");
  background.addColorStop(1, "#031f21");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(221, 200, 155, 0.75)";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, width - 72, height - 72);
  ctx.strokeStyle = "rgba(221, 200, 155, 0.35)";
  ctx.strokeRect(50, 50, width - 100, height - 100);
  const ratio = Math.min((width - 160) / shot.width, (height - 420) / shot.height);
  const w = shot.width * ratio;
  const h = shot.height * ratio;
  ctx.drawImage(shot, (width - w) / 2, 120, w, h);
  ctx.fillStyle = "#ddc89b";
  ctx.textAlign = "center";
  ctx.font = "500 26px Manrope, sans-serif";
  ctx.fillText("F L O R I   N A I L S", width / 2, 96);
  ctx.fillStyle = "#f7f3e9";
  ctx.font = "italic 64px 'Bodoni Moda', Georgia, serif";
  ctx.fillText("Mi diseño de uñas", width / 2, height - 250);
  ctx.fillStyle = "rgba(247, 243, 233, 0.82)";
  ctx.font = "400 24px Manrope, sans-serif";
  const proposal = document.getElementById("design-proposal")?.textContent || "";
  wrapLines(ctx, proposal, width - 240).slice(0, 4).forEach((line, index) => {
    ctx.fillText(line, width / 2, height - 190 + index * 34);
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
      toolbar.querySelectorAll("[data-view]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      atelier.setView(button.dataset.view);
    });
  });
  const rotate = document.getElementById("stage-rotate");
  rotate?.addEventListener("click", () => {
    atelier.autoRotate = !atelier.autoRotate;
    rotate.setAttribute("aria-pressed", String(atelier.autoRotate));
  });
  const tones = document.getElementById("skin-tones");
  if (tones) {
    tones.hidden = false;
    SKIN_TONES.forEach((tone, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "skin-tone";
      button.style.setProperty("--tone", tone.value);
      button.setAttribute("aria-label", `Tono de piel ${tone.label}`);
      button.title = tone.label;
      button.setAttribute("aria-pressed", String(index === 1));
      button.addEventListener("click", () => {
        tones.querySelectorAll(".skin-tone").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
        atelier.setSkin(tone.value);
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

async function start() {
  const stage = document.getElementById("nail-stage");
  if (!stage || !webglAvailable()) return;
  const launch = async () => {
    try {
      const atelier = await new NailAtelier(stage).init();
      connectToolbar(atelier);
      window.FloriAtelier = atelier;
    } catch (error) {
      console.error("No se pudo iniciar la vista 3D; se mantiene la ilustración.", error);
      stage.classList.remove("is-3d");
      stage.querySelectorAll(".nail-stage__canvas, .stage-loader").forEach((node) => node.remove());
    }
  };
  // Esculpe la mano cuando el diseñador se acerca a la pantalla.
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    launch();
  }, { rootMargin: "600px" });
  observer.observe(stage);
}

start();
export { FINISH_PROFILE };
