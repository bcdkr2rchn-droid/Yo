// Flori Nails · motor de uñas 3D compartido por la portada y el diseñador.
// Cada uña es una pieza sólida con curvatura real, pintada en un lienzo
// (color, francés y nail art) y con materiales físicos según el acabado.
import * as THREE from "three";

export const LENGTH_FACTORS = {
  "muy-corta": 1.02,
  corta: 1.14,
  mediana: 1.38,
  larga: 1.68,
  xl: 2.02,
  "muy-larga": 2.36
};

const BASE_HALF_WIDTH = 0.42;
const BED = 1;
const THICKNESS = 0.05;
const CROSS_RADIUS = 0.56;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function shadeHex(hex, factor) {
  const value = /^#[\da-f]{6}$/i.test(hex) ? hex.slice(1) : "c56c55";
  const channels = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(value.slice(offset, offset + 2), 16);
    return clamp(Math.round(factor >= 1 ? channel + (255 - channel) * (factor - 1) : channel * factor), 0, 255);
  });
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

// Media anchura de la uña a la distancia y (0 = cutícula, total = punta).
export function halfWidth(shape, y, total) {
  const bedRound = 0.24;
  let width = BASE_HALF_WIDTH * (1 + 0.05 * Math.min(y, BED));
  if (y < bedRound) {
    const t = 1 - y / bedRound;
    width *= Math.sqrt(Math.max(0, 1 - t * t)) * 0.86 + 0.14 * (1 - t);
  }
  const free = Math.max(0.12, total - BED);
  const roundedEnd = (radius) => {
    const start = total - radius;
    if (y <= start) return 1;
    const t = (y - start) / radius;
    return Math.sqrt(Math.max(0, 1 - t * t));
  };
  switch (shape) {
    case "cuadrada":
      return width * (0.18 + 0.82 * roundedEnd(0.05));
    case "squoval":
      return width * (0.32 + 0.68 * roundedEnd(Math.min(0.24, free * 0.7)));
    case "ovalada": {
      const cap = Math.min(BASE_HALF_WIDTH * 1.25, total * 0.42);
      return width * roundedEnd(cap);
    }
    case "stiletto": {
      const start = Math.min(BED * 0.55, total - 0.35);
      if (y <= start) return width;
      const t = clamp((y - start) / (total - start), 0, 1);
      return width * (1 - t) * (1 + 0.55 * t);
    }
    case "coffin":
    case "bailarina": {
      const start = Math.min(BED * (shape === "coffin" ? 0.82 : 0.9), total - 0.2);
      if (y <= start) return width;
      const t = clamp((y - start) / (total - start), 0, 1);
      const taper = shape === "coffin" ? 1 - 0.42 * t : 1 - 0.5 * Math.pow(t, 1.35);
      return width * taper * (0.35 + 0.65 * roundedEnd(0.035));
    }
    default: {
      // almendra
      const start = Math.min(BED * 0.72, total - 0.3);
      if (y <= start) return width;
      const t = clamp((y - start) / (total - start), 0, 1);
      return width * Math.pow(Math.max(0, 1 - t * t), 0.62);
    }
  }
}

// Altura de la superficie superior en (x, y): curva en C y caída suave de la punta libre.
export function surfaceZ(x, y, total) {
  const cross = CROSS_RADIUS - Math.sqrt(Math.max(CROSS_RADIUS * CROSS_RADIUS - x * x, 0));
  const overhang = Math.max(0, y - BED);
  const apex = 0.035 * Math.sin(Math.PI * clamp(y / total, 0, 1));
  return THICKNESS + apex - cross - 0.07 * overhang * overhang;
}

const geometryCache = new Map();

export function nailGeometry(shape, length) {
  const total = BED * (LENGTH_FACTORS[length] || LENGTH_FACTORS.mediana);
  const key = `${shape}|${total}`;
  if (geometryCache.has(key)) return geometryCache.get(key);

  const across = 28;
  const along = 72;
  const positions = [];
  const uvs = [];
  const indices = [];
  const top = [];
  const bottom = [];

  for (let j = 0; j <= along; j += 1) {
    const y = (j / along) * total;
    const w = halfWidth(shape, y, total);
    for (let i = 0; i <= across; i += 1) {
      const u = (i / across) * 2 - 1;
      const x = u * w;
      const zTop = surfaceZ(x, y, total);
      top.push(positions.length / 3);
      positions.push(x, y, zTop);
      uvs.push(x + 0.5, y / total);
      bottom.push(positions.length / 3);
      const edge = Math.abs(u) > 0.96 ? 0.45 : 1;
      positions.push(x * 0.985, y, zTop - THICKNESS * edge);
      uvs.push(x + 0.5, y / total);
    }
  }
  const row = across + 1;
  for (let j = 0; j < along; j += 1) {
    for (let i = 0; i < across; i += 1) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(top[a], top[b], top[d], top[a], top[d], top[c]);
      indices.push(bottom[a], bottom[d], bottom[b], bottom[a], bottom[c], bottom[d]);
    }
  }
  // Canto: une el borde superior con el inferior.
  const rim = [];
  for (let i = 0; i <= across; i += 1) rim.push(i);
  for (let j = 1; j <= along; j += 1) rim.push(j * row + across);
  for (let i = across - 1; i >= 0; i -= 1) rim.push(along * row + i);
  for (let j = along - 1; j >= 1; j -= 1) rim.push(j * row);
  for (let k = 0; k < rim.length; k += 1) {
    const p = rim[k];
    const q = rim[(k + 1) % rim.length];
    indices.push(top[p], bottom[p], bottom[q], top[p], bottom[q], top[q]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.userData.total = total;
  geometryCache.set(key, geometry);
  return geometry;
}

// ---------- Texturas pintadas ----------

const PX = 384;

function outlinePath(ctx, shape, total, scaleY, inset = 0) {
  const steps = 90;
  ctx.beginPath();
  for (let s = 0; s <= steps; s += 1) {
    const y = (s / steps) * total;
    const w = Math.max(0, halfWidth(shape, y, total) - inset);
    const px = (0.5 + w) * PX;
    if (s === 0) ctx.moveTo(px, y * scaleY);
    else ctx.lineTo(px, y * scaleY);
  }
  for (let s = steps; s >= 0; s -= 1) {
    const y = (s / steps) * total;
    const w = Math.max(0, halfWidth(shape, y, total) - inset);
    ctx.lineTo((0.5 - w) * PX, y * scaleY);
  }
  ctx.closePath();
}

function seeded(seed) {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function star(ctx, x, y, size) {
  ctx.beginPath();
  for (let k = 0; k < 8; k += 1) {
    const angle = (k * Math.PI) / 4;
    const r = k % 2 === 0 ? size : size * 0.28;
    ctx.lineTo(x + Math.sin(angle) * r, y - Math.cos(angle) * r);
  }
  ctx.closePath();
  ctx.fill();
}

export const FINISH_PROFILE = {
  brillante: { roughness: 0.16, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.02 },
  mate: { roughness: 0.74, metalness: 0.0, clearcoat: 0, clearcoatRoughness: 1 },
  perla: { roughness: 0.26, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 1, sheen: 0.55 },
  cromado: { roughness: 0.07, metalness: 1, clearcoat: 0.7, clearcoatRoughness: 0.02 },
  "cat-eye": { roughness: 0.18, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.02 },
  glitter: { roughness: 0.3, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.03 },
  terciopelo: { roughness: 0.92, metalness: 0.0, clearcoat: 0, clearcoatRoughness: 1, sheen: 1 }
};

const GOLD = "#d8b46e";
const IVORY = "#fbf5ea";

// Dibuja color, francés y nail art. Devuelve el lienzo de color y el de
// rugosidad/metalizado (G = rugosidad, B = metalizado) para el oro pintado.
export function paintNail(design, seed = 1) {
  const shape = design.shape;
  const total = BED * (LENGTH_FACTORS[design.length] || LENGTH_FACTORS.mediana);
  const height = Math.round(PX * total);
  const scaleY = height / total;
  const color = document.createElement("canvas");
  color.width = PX;
  color.height = height;
  const orm = document.createElement("canvas");
  orm.width = PX;
  orm.height = height;
  const c = color.getContext("2d");
  const o = orm.getContext("2d");
  const profile = FINISH_PROFILE[design.finish] || FINISH_PROFILE.brillante;
  const base = design.finish === "cromado" ? shadeHex(design.color, 1.28) : design.color;
  const rand = seeded(seed * 9973 + total * 131);

  const gradient = c.createLinearGradient(0, 0, PX, height);
  gradient.addColorStop(0, shadeHex(base, 1.08));
  gradient.addColorStop(0.55, base);
  gradient.addColorStop(1, shadeHex(base, 0.9));
  c.fillStyle = gradient;
  c.fillRect(0, 0, PX, height);
  o.fillStyle = `rgb(255, ${Math.round(profile.roughness * 255)}, ${Math.round(profile.metalness * 255)})`;
  o.fillRect(0, 0, PX, height);

  const goldOnOrm = (draw) => {
    o.save();
    o.fillStyle = "rgb(255, 60, 255)";
    o.strokeStyle = "rgb(255, 60, 255)";
    draw(o);
    o.restore();
  };

  if (design.finish === "glitter") {
    for (let k = 0; k < 1800; k += 1) {
      const x = rand() * PX;
      const y = rand() * height;
      const r = 0.9 + rand() * 2.4;
      c.fillStyle = rand() > 0.55 ? "#fff6df" : rand() > 0.5 ? GOLD : shadeHex(base, 1.5);
      c.globalAlpha = 0.55 + rand() * 0.45;
      c.fillRect(x, y, r, r);
    }
    c.globalAlpha = 1;
  }
  if (design.finish === "terciopelo") {
    for (let k = 0; k < 2200; k += 1) {
      c.fillStyle = rand() > 0.5 ? shadeHex(base, 1.12) : shadeHex(base, 0.88);
      c.globalAlpha = 0.25;
      c.fillRect(rand() * PX, rand() * height, 1, 1);
    }
    c.globalAlpha = 1;
  }

  // Francés
  if (design.french) {
    const tipColor = design.french === "frances-color" ? shadeHex(design.color, 0.62) : IVORY;
    const thin = design.french === "micro-frances";
    c.save();
    outlinePath(c, shape, total, scaleY);
    c.clip();
    c.fillStyle = tipColor;
    if (design.french === "frances-inverso") {
      c.beginPath();
      c.ellipse(PX / 2, 0, BASE_HALF_WIDTH * PX * 0.95, 0.3 * scaleY, 0, 0, Math.PI);
      c.fill();
    } else {
      const depth = thin ? 0.07 : Math.min(0.34, (total - BED) * 0.7 + 0.16);
      const startY = (total - depth) * scaleY;
      c.beginPath();
      c.moveTo(0, startY + depth * scaleY * 0.5);
      c.quadraticCurveTo(PX / 2, startY - depth * scaleY * 0.55, PX, startY + depth * scaleY * 0.5);
      c.lineTo(PX, height);
      c.lineTo(0, height);
      c.closePath();
      c.fill();
      if (design.french === "frances-doble") {
        c.strokeStyle = GOLD;
        c.lineWidth = 3;
        const lineY = startY - 0.1 * scaleY;
        c.beginPath();
        c.moveTo(0, lineY + 0.1 * scaleY);
        c.quadraticCurveTo(PX / 2, lineY - 0.12 * scaleY, PX, lineY + 0.1 * scaleY);
        c.stroke();
        goldOnOrm((ctx) => {
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, lineY + 0.1 * scaleY);
          ctx.quadraticCurveTo(PX / 2, lineY - 0.12 * scaleY, PX, lineY + 0.1 * scaleY);
          ctx.stroke();
        });
      }
    }
    c.restore();
  }

  const decorations = design.decorations || [];
  const mid = total * 0.55 * scaleY;
  if (decorations.includes("trazos")) {
    const draw = (ctx, stroke) => {
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      if (stroke) ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(PX * 0.28, mid + 0.32 * scaleY);
      ctx.bezierCurveTo(PX * 0.42, mid, PX * 0.6, mid - 0.05 * scaleY, PX * 0.74, mid - 0.34 * scaleY);
      ctx.moveTo(PX * 0.36, mid + 0.42 * scaleY);
      ctx.bezierCurveTo(PX * 0.5, mid + 0.16 * scaleY, PX * 0.62, mid + 0.06 * scaleY, PX * 0.7, mid - 0.12 * scaleY);
      ctx.stroke();
    };
    draw(c, GOLD);
    goldOnOrm((ctx) => draw(ctx));
  }
  if (decorations.includes("botanico")) {
    const draw = (ctx, fill) => {
      if (fill) {
        ctx.fillStyle = fill;
        ctx.strokeStyle = fill;
      }
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(PX * 0.5, mid + 0.42 * scaleY);
      ctx.quadraticCurveTo(PX * 0.46, mid, PX * 0.54, mid - 0.4 * scaleY);
      ctx.stroke();
      [[-1, 0.22], [1, 0.08], [-1, -0.08], [1, -0.22]].forEach(([side, offset]) => {
        ctx.beginPath();
        const x = PX * 0.5;
        const y = mid + offset * scaleY;
        ctx.ellipse(x + side * PX * 0.07, y - 0.03 * scaleY, PX * 0.07, PX * 0.025, side * -0.6, 0, Math.PI * 2);
        ctx.fill();
      });
    };
    draw(c, GOLD);
    goldOnOrm((ctx) => draw(ctx));
  }
  if (decorations.includes("puntos")) {
    c.fillStyle = IVORY;
    [[0.38, 0.38], [0.5, 0.3], [0.62, 0.38], [0.5, 0.46]].forEach(([x, y]) => {
      c.beginPath();
      c.arc(PX * x, total * y * scaleY, PX * 0.026, 0, Math.PI * 2);
      c.fill();
    });
  }
  if (decorations.includes("destellos")) {
    const draw = (ctx, fill) => {
      if (fill) ctx.fillStyle = fill;
      star(ctx, PX * 0.56, total * 0.36 * scaleY, PX * 0.11);
      star(ctx, PX * 0.38, total * 0.52 * scaleY, PX * 0.055);
      star(ctx, PX * 0.62, total * 0.6 * scaleY, PX * 0.04);
    };
    draw(c, GOLD);
    goldOnOrm((ctx) => draw(ctx));
  }

  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 12;
  map.flipY = false;
  const ormMap = new THREE.CanvasTexture(orm);
  ormMap.flipY = false;
  return { map, ormMap, total };
}

let glitterNormal = null;
function getGlitterNormal() {
  if (glitterNormal) return glitterNormal;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgb(128,128,255)";
  ctx.fillRect(0, 0, 256, 256);
  const rand = seeded(42);
  for (let k = 0; k < 2600; k += 1) {
    ctx.fillStyle = `rgb(${Math.round(rand() * 255)},${Math.round(rand() * 255)},${Math.round(200 + rand() * 55)})`;
    const s = 1 + rand() * 2;
    ctx.fillRect(rand() * 256, rand() * 256, s, s);
  }
  glitterNormal = new THREE.CanvasTexture(canvas);
  glitterNormal.wrapS = glitterNormal.wrapT = THREE.RepeatWrapping;
  glitterNormal.repeat.set(2, 3);
  return glitterNormal;
}

let catEyeBand = null;
function getCatEyeBand() {
  if (catEyeBand) return catEyeBand;
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, "#000");
  gradient.addColorStop(0.4, "#000");
  gradient.addColorStop(0.5, "#fff");
  gradient.addColorStop(0.6, "#000");
  gradient.addColorStop(1, "#000");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 8, 256);
  catEyeBand = new THREE.CanvasTexture(canvas);
  catEyeBand.wrapS = catEyeBand.wrapT = THREE.ClampToEdgeWrapping;
  return catEyeBand;
}

export function nailMaterial(design, seed) {
  const profile = FINISH_PROFILE[design.finish] || FINISH_PROFILE.brillante;
  const { map, ormMap } = paintNail(design, seed);
  const material = new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap: ormMap,
    metalnessMap: ormMap,
    roughness: 1,
    metalness: 1,
    clearcoat: profile.clearcoat,
    clearcoatRoughness: profile.clearcoatRoughness,
    envMapIntensity: design.finish === "cromado" ? 1.5 : 0.8
  });
  if (profile.iridescence) {
    material.iridescence = profile.iridescence;
    material.iridescenceIOR = 1.45;
    material.iridescenceThicknessRange = [160, 520];
  }
  if (profile.sheen) {
    material.sheen = profile.sheen;
    material.sheenRoughness = design.finish === "terciopelo" ? 0.32 : 0.5;
    material.sheenColor = new THREE.Color(design.finish === "terciopelo" ? shadeHex(design.color, 1.45) : "#fff4ea");
  }
  if (design.finish === "glitter") {
    material.normalMap = getGlitterNormal();
    material.normalScale = new THREE.Vector2(0.55, 0.55);
  }
  if (design.finish === "cat-eye") {
    const band = getCatEyeBand().clone();
    band.needsUpdate = true;
    band.center.set(0.5, 0.5);
    band.rotation = 0.5;
    material.emissiveMap = band;
    material.emissive = new THREE.Color(shadeHex(design.color, 1.75));
    material.emissiveIntensity = 0.95;
    material.userData.catEye = band;
  }
  return material;
}

// ---------- Piezas 3D sobre la uña ----------

let pearlMaterial = null;
let gemMaterial = null;
let goldMaterial = null;

export function sharedMaterials() {
  if (!pearlMaterial) {
    pearlMaterial = new THREE.MeshPhysicalMaterial({
      color: "#f7efe6",
      roughness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      iridescence: 1,
      iridescenceIOR: 1.6,
      iridescenceThicknessRange: [220, 640],
      sheen: 0.6,
      sheenColor: new THREE.Color("#ffe9f2")
    });
    gemMaterial = new THREE.MeshPhysicalMaterial({
      color: "#f6f7ff",
      metalness: 0.2,
      roughness: 0.02,
      flatShading: true,
      iridescence: 0.6,
      iridescenceIOR: 2.2,
      clearcoat: 1,
      envMapIntensity: 3.2
    });
    goldMaterial = new THREE.MeshPhysicalMaterial({
      color: "#e2bd78",
      metalness: 1,
      roughness: 0.22,
      envMapIntensity: 1.8
    });
  }
  return { pearl: pearlMaterial, gem: gemMaterial, gold: goldMaterial };
}

const pearlGeometry = new THREE.SphereGeometry(1, 28, 20);
const gemGeometry = (() => {
  const profile = [
    new THREE.Vector2(0, -0.62),
    new THREE.Vector2(0.98, 0),
    new THREE.Vector2(0.62, 0.36),
    new THREE.Vector2(0, 0.4)
  ];
  const geometry = new THREE.LatheGeometry(profile, 8);
  geometry.computeVertexNormals();
  return geometry;
})();

export function nailOrnaments(design, total) {
  const group = new THREE.Group();
  const decorations = design.decorations || [];
  const materials = sharedMaterials();
  const place = (mesh, x, yFraction, lift) => {
    const y = total * yFraction;
    mesh.position.set(x, y, surfaceZ(x, y, total) + lift);
    group.add(mesh);
  };
  if (decorations.includes("perlas")) {
    [[-0.2, 0.2, 0.034], [-0.105, 0.17, 0.045], [0, 0.16, 0.056], [0.105, 0.17, 0.045], [0.2, 0.2, 0.034]].forEach(([x, y, r]) => {
      const pearl = new THREE.Mesh(pearlGeometry, materials.pearl);
      pearl.scale.setScalar(r);
      pearl.castShadow = true;
      place(pearl, x, y, r * 0.55);
    });
  }
  if (decorations.includes("cristales")) {
    const gem = new THREE.Mesh(gemGeometry, materials.gem);
    gem.scale.set(0.1, 0.1, 0.1);
    gem.rotation.x = Math.PI / 2;
    gem.castShadow = true;
    place(gem, 0, 0.2, 0.03);
    [-1, 1].forEach((side) => {
      const small = new THREE.Mesh(gemGeometry, materials.gem);
      small.scale.setScalar(0.05);
      small.rotation.x = Math.PI / 2;
      place(small, side * 0.14, 0.215, 0.015);
    });
  }
  if (decorations.includes("relieve")) {
    const points = [];
    for (let k = 0; k <= 24; k += 1) {
      const t = k / 24;
      const x = (t - 0.5) * 0.5;
      const y = total * (0.62 + 0.06 * Math.sin(t * Math.PI * 2));
      points.push(new THREE.Vector3(x, y, surfaceZ(x, y, total) + 0.012));
    }
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.022, 10, false),
      materials.gold
    );
    group.add(tube);
  }
  return group;
}

// Uña completa: pieza + nail art 3D, con origen en la cutícula y la punta hacia +Y.
export function buildNail(design, seed = 1) {
  const geometry = nailGeometry(design.shape, design.length);
  const total = geometry.userData.total;
  const material = nailMaterial(design, seed);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh, nailOrnaments(design, total));
  group.userData = { mesh, material, total };
  return group;
}

export function disposeNail(group) {
  const material = group.userData?.material;
  if (material) {
    material.map?.dispose();
    material.roughnessMap?.dispose();
    material.emissiveMap?.dispose();
    material.dispose();
  }
  group.traverse((child) => {
    if (child.isMesh && child.geometry?.type === "TubeGeometry") child.geometry.dispose();
  });
}

// Destello estelar dorado para los brillos.
let sparkleTexture = null;
export function getSparkleTexture() {
  if (sparkleTexture) return sparkleTexture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, "rgba(255,250,235,1)");
  glow.addColorStop(0.18, "rgba(255,236,190,0.55)");
  glow.addColorStop(1, "rgba(255,230,170,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "rgba(255,252,240,0.95)";
  ctx.beginPath();
  ctx.moveTo(64, 2);
  ctx.lineTo(68, 60);
  ctx.lineTo(126, 64);
  ctx.lineTo(68, 68);
  ctx.lineTo(64, 126);
  ctx.lineTo(60, 68);
  ctx.lineTo(2, 64);
  ctx.lineTo(60, 60);
  ctx.closePath();
  ctx.fill();
  sparkleTexture = new THREE.CanvasTexture(canvas);
  sparkleTexture.colorSpace = THREE.SRGBColorSpace;
  return sparkleTexture;
}

// Estudio fotográfico: fondo cálido y paneles de luz que dibujan reflejos
// largos y limpios sobre el gel, como en una foto de producto.
export function createStudioEnvironment(renderer) {
  const scene = new THREE.Scene();
  const dome = new THREE.SphereGeometry(30, 48, 24);
  const colors = [];
  const top = new THREE.Color("#8a7d70");
  const bottom = new THREE.Color("#3b332c");
  const position = dome.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) {
    const t = THREE.MathUtils.clamp((position.getY(i) / 30 + 1) / 2, 0, 1);
    const c = bottom.clone().lerp(top, Math.pow(t, 1.6));
    colors.push(c.r, c.g, c.b);
  }
  dome.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panel = (w, h, color, intensity, position, lookAt) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(...position);
    mesh.lookAt(...lookAt);
    scene.add(mesh);
  };
  panel(14, 9, "#fff6ec", 3.2, [0, 13, 3], [0, 0, 0]);
  panel(2.2, 14, "#ffffff", 5, [-11, 3, 5], [0, 2, 0]);
  panel(2.2, 14, "#fff3e2", 4, [11, 3, 4], [0, 2, 0]);
  panel(20, 9, "#fff8ee", 2.1, [0, 2, 15], [0, 1.5, 0]);
  panel(16, 2, "#ffffff", 2.6, [0, -3, 9], [0, 1, 0]);
  panel(8, 4, "#ffd7a1", 2.6, [3, 5, -12], [0, 2, 0]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.025).texture;
  pmrem.dispose();
  scene.traverse((child) => {
    child.geometry?.dispose();
    child.material?.dispose();
  });
  return texture;
}

// =========================================================
// Vitrina de joyería: arco de oro, terciopelo y luz dorada
// =========================================================

let brushedGold = null;
export function getBrushedGold() {
  if (!brushedGold) {
    brushedGold = new THREE.MeshPhysicalMaterial({
      color: "#d9b77a",
      metalness: 1,
      roughness: 0.32,
      clearcoat: 0.4,
      clearcoatRoughness: 0.25,
      envMapIntensity: 1.4
    });
  }
  return brushedGold;
}

function starShape(outer, inner) {
  const shape = new THREE.Shape();
  for (let k = 0; k < 8; k += 1) {
    const angle = (k * Math.PI) / 4 + Math.PI / 2;
    const r = k % 2 === 0 ? outer : inner;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (k === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

// Arco fino de oro con estrella en la clave y puntos, como en las piezas de la marca.
export function createGoldArch({ halfWidth = 2.1, legHeight = 3.1, tube = 0.032 } = {}) {
  const group = new THREE.Group();
  const gold = getBrushedGold();
  const w = halfWidth;
  const L = legHeight;
  const outline = [];
  for (let i = 0; i <= 24; i += 1) outline.push(new THREE.Vector3(-w, (i / 24) * L, 0));
  for (let i = 1; i <= 72; i += 1) {
    const a = Math.PI - (i / 72) * Math.PI;
    outline.push(new THREE.Vector3(Math.cos(a) * w, L + Math.sin(a) * w, 0));
  }
  for (let i = 1; i <= 24; i += 1) outline.push(new THREE.Vector3(w, L - (i / 24) * L, 0));
  const arch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, false, "centripetal"), 360, tube, 14), gold);
  arch.castShadow = true;
  group.add(arch);

  // Líneas interiores finas que bajan por los costados.
  [-1, 1].forEach((side) => {
    const points = [];
    const r = w * 0.86;
    for (let i = 0; i <= 12; i += 1) points.push(new THREE.Vector3(side * r, L * 0.5 + (i / 12) * L * 0.5, 0.02));
    for (let i = 1; i <= 24; i += 1) {
      const a = (side < 0 ? Math.PI : 0) + side * -1 * (i / 24) * (Math.PI * 0.3);
      points.push(new THREE.Vector3(Math.cos(a) * r, L + Math.sin(a) * r, 0.02));
    }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 80, tube * 0.28, 8), gold));
  });

  // Puntos dorados en la parte alta del arco.
  const dot = new THREE.SphereGeometry(tube * 0.7, 12, 10);
  [0.62, 0.7, 0.78, 0.86, 1.14, 1.22, 1.3, 1.38].forEach((t) => {
    const a = t * (Math.PI / 2);
    const mesh = new THREE.Mesh(dot, gold);
    mesh.position.set(Math.cos(a) * w * 0.92, L + Math.sin(a) * w * 0.92, 0.02);
    group.add(mesh);
  });

  const star = new THREE.Mesh(
    new THREE.ExtrudeGeometry(starShape(0.12, 0.035), { depth: 0.025, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 }),
    gold
  );
  star.position.set(0, L + w * 0.9, 0);
  group.add(star);
  group.userData.star = star;
  return group;
}

// Terciopelo petróleo con fibra fina y brillo de pelo (sheen).
export function createVelvetFloor() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 512, 512);
  const rand = seeded(77);
  for (let k = 0; k < 26000; k += 1) {
    const v = 110 + Math.round(rand() * 40);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * 512, rand() * 512, 1 + rand() * 1.5, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.colorSpace = THREE.SRGBColorSpace;
  // El terciopelo se desvanece hacia los bordes para fundirse con el fondo.
  const fade = document.createElement("canvas");
  fade.width = fade.height = 256;
  const fctx = fade.getContext("2d");
  const radial = fctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  radial.addColorStop(0, "#fff");
  radial.addColorStop(0.16, "#fff");
  radial.addColorStop(0.32, "#555");
  radial.addColorStop(0.5, "#000");
  fctx.fillStyle = radial;
  fctx.fillRect(0, 0, 256, 256);
  const alphaMap = new THREE.CanvasTexture(fade);
  const material = new THREE.MeshPhysicalMaterial({
    color: "#185657",
    map: texture,
    alphaMap,
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    sheen: 1,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color("#4f9e95"),
    envMapIntensity: 0.25
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), material);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return floor;
}

// Charco de luz dorada con destellos curvos sobre el terciopelo.
export function createLightPool(size = 7) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
  glow.addColorStop(0, "rgba(255, 214, 150, 0.55)");
  glow.addColorStop(0.35, "rgba(240, 190, 120, 0.22)");
  glow.addColorStop(1, "rgba(240, 190, 120, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 512);
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(255, 220, 160, 0.22)";
  ctx.lineWidth = 3;
  const rand = seeded(19);
  for (let k = 0; k < 9; k += 1) {
    ctx.beginPath();
    const y = 220 + rand() * 80;
    ctx.moveTo(60 + rand() * 60, y + rand() * 30);
    ctx.bezierCurveTo(180, y - 60 * rand(), 330, y + 60 * rand(), 450 - rand() * 60, y - 20 + rand() * 40);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size * 0.62),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.01;
  return pool;
}

// Gota de ámbar que brilla bajo la pieza.
export function createAmberDrop() {
  const profile = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24;
    const y = t * 0.36;
    const r = Math.sin(Math.PI * Math.pow(t, 0.62)) * 0.085 * (1 - t * 0.35);
    profile.push(new THREE.Vector2(Math.max(r, 0.0001), y));
  }
  const drop = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 32),
    new THREE.MeshPhysicalMaterial({
      color: "#d98a1f",
      emissive: "#ff9a2e",
      emissiveIntensity: 0.55,
      roughness: 0.08,
      clearcoat: 1,
      envMapIntensity: 1.5
    })
  );
  const light = new THREE.PointLight("#ffb05a", 3, 3, 2);
  light.position.y = 0.1;
  drop.add(light);
  return drop;
}

// Bisel de oro que rodea la uña, como el engaste de una joya.
export function createNailBezel(shape, length) {
  const total = BED * (LENGTH_FACTORS[length] || LENGTH_FACTORS.mediana);
  const points = [];
  const steps = 70;
  for (let s = 0; s <= steps; s += 1) {
    const y = 0.015 + (s / steps) * (total - 0.03);
    const x = halfWidth(shape, y, total) + 0.012;
    points.push(new THREE.Vector3(x, y, surfaceZ(x - 0.012, y, total) - 0.01));
  }
  for (let s = steps; s >= 0; s -= 1) {
    const y = 0.015 + (s / steps) * (total - 0.03);
    const x = -(halfWidth(shape, y, total) + 0.012);
    points.push(new THREE.Vector3(x, y, surfaceZ(x + 0.012, y, total) - 0.01));
  }
  const curve = new THREE.CatmullRomCurve3(points, true, "centripetal");
  const bezel = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.028, 10, true), getBrushedGold());
  bezel.castShadow = true;
  return bezel;
}

// Escena completa de vitrina: piso, luz, arco opcional y gota de ámbar.
export function buildVitrine(scene, renderer, { arch = true, drop = true, archSize = {} } = {}) {
  scene.environment = createStudioEnvironment(renderer);
  scene.environmentIntensity = 0.8;
  const floor = createVelvetFloor();
  scene.add(floor);
  const pool = createLightPool(arch ? 7 : 11);
  scene.add(pool);
  const spot = new THREE.SpotLight("#ffe3b8", 70, 26, 0.42, 0.7, 1.4);
  spot.position.set(0.6, 9, 4.5);
  spot.target.position.set(0, 0.8, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0004;
  spot.shadow.radius = 8;
  scene.add(spot, spot.target);
  const rim = new THREE.DirectionalLight("#f3d39a", 1.6);
  rim.position.set(-5, 6, -7);
  scene.add(rim, new THREE.HemisphereLight("#fff3e2", "#0a3d3f", 0.45));
  const parts = { floor, pool, spot };
  if (arch) {
    parts.arch = createGoldArch(archSize);
    parts.arch.position.z = -0.6;
    scene.add(parts.arch);
  }
  if (drop) {
    parts.drop = createAmberDrop();
    scene.add(parts.drop);
  }
  return parts;
}
