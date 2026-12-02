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

  const across = 44;
  const along = 110;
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
      // Borde redondeado, como el canto real de una uña esculpida.
      const side = Math.min(1, Math.max(0, (Math.abs(u) - 0.84) / 0.16));
      const tip = Math.min(1, Math.max(0, (y - (total - 0.05)) / 0.05));
      const roll = Math.max(side * side * (3 - 2 * side), tip * tip * (3 - 2 * tip));
      const zTop = surfaceZ(x, y, total) - THICKNESS * 0.55 * roll;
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

// ---------- Texturas realistas ----------
// Cada uña se pinta en varias capas, como en el salón: uña natural, esmalte en gel
// con su profundidad, francés, nail art y top coat. Además del color se generan
// mapas de rugosidad/metal y de relieve (normales) para que la luz se comporte
// como en una uña real.

const PX = 512;

function seeded(seed) {
  let value = Math.floor(seed) % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function outlinePath(ctx, shape, total, scaleY, inset = 0) {
  const steps = 120;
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

// Curva de la cutícula: para cada x, la primera altura donde la uña ya es tan ancha.
function cuticleY(shape, total, x) {
  for (let y = 0; y < 0.3; y += 0.004) {
    if (halfWidth(shape, y, total) >= Math.abs(x)) return y;
  }
  return 0.3;
}

function normalColor(nx, ny, nz = 1) {
  const length = Math.hypot(nx, ny, nz) || 1;
  return `rgb(${Math.round((nx / length * 0.5 + 0.5) * 255)},${Math.round((ny / length * 0.5 + 0.5) * 255)},${Math.round((nz / length * 0.5 + 0.5) * 255)})`;
}

function hexagon(ctx, x, y, r, angle) {
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = angle + (k * Math.PI) / 3;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

// Pincelada afilada en las puntas, como un trazo real de pincel liner.
function brushStroke(ctx, points, width, fresh = true) {
  const left = [];
  const right = [];
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const q = points[Math.min(i + 1, points.length - 1)];
    const o = points[Math.max(i - 1, 0)];
    let dx = q[0] - o[0];
    let dy = q[1] - o[1];
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    const t = i / (points.length - 1);
    const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.7) * (0.85 + 0.15 * Math.sin(t * 9));
    left.push([p[0] - dy * w, p[1] + dx * w]);
    right.push([p[0] + dy * w, p[1] - dx * w]);
  }
  if (fresh) ctx.beginPath();
  left.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  right.reverse().forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
}

function bezierPoints(p0, p1, p2, p3, count = 40) {
  const points = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const u = 1 - t;
    points.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
    ]);
  }
  return points;
}

export const FINISH_PROFILE = {
  brillante: { roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035 },
  mate: { roughness: 0.62, metalness: 0, clearcoat: 0, clearcoatRoughness: 1 },
  perla: { roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 1, sheen: 0.6 },
  cromado: { roughness: 0.06, metalness: 1, clearcoat: 0.6, clearcoatRoughness: 0.03 },
  "cat-eye": { roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 },
  glitter: { roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.035 },
  terciopelo: { roughness: 0.55, metalness: 0.15, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 1 }
};

const GOLD_LEAF = ["#f3d79a", "#d9b46a", "#b88a3e", "#f8e6bb", "#caa055"];
const IVORY = "#f7f1e8";
const NATURAL_NAIL = "#efc4b6";

let orangePeel = null;
// "Piel de naranja": la ondulación microscópica del top coat que hace que los
// reflejos se vean reales y no perfectos de computadora.
function getOrangePeel() {
  if (orangePeel) return orangePeel;
  const size = 256;
  const rand = seeded(91);
  const grid = 16;
  const values = Array.from({ length: (grid + 1) * (grid + 1) }, () => rand());
  const sample = (x, y, cells) => {
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const ix = Math.floor(fx) % cells;
    const iy = Math.floor(fy) % cells;
    const tx = fx - Math.floor(fx);
    const ty = fy - Math.floor(fy);
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const v = (a, b) => values[(b % cells) * (grid + 1) + (a % cells)];
    return v(ix, iy) * (1 - sx) * (1 - sy) + v(ix + 1, iy) * sx * (1 - sy) + v(ix, iy + 1) * (1 - sx) * sy + v(ix + 1, iy + 1) * sx * sy;
  };
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      height[y * size + x] = sample(x, y, 16) * 0.5 + sample(x, y, 8) * 0.35 + sample(x, y, 4) * 0.15;
    }
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const h = (xx, yy) => height[((yy + size) % size) * size + ((xx + size) % size)];
      const nx = (h(x - 2, y) - h(x + 2, y)) * 3;
      const ny = (h(x, y - 2) - h(x, y + 2)) * 3;
      const length = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      image.data[i] = (nx / length * 0.5 + 0.5) * 255;
      image.data[i + 1] = (ny / length * 0.5 + 0.5) * 255;
      image.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  orangePeel = new THREE.CanvasTexture(canvas);
  orangePeel.wrapS = orangePeel.wrapT = THREE.RepeatWrapping;
  orangePeel.repeat.set(1.5, 2);
  return orangePeel;
}

export function paintNail(design, seed = 1) {
  const shape = design.shape;
  const total = BED * (LENGTH_FACTORS[design.length] || LENGTH_FACTORS.mediana);
  const height = Math.round(PX * total);
  const scaleY = height / total;
  const make = () => {
    const canvas = document.createElement("canvas");
    canvas.width = PX;
    canvas.height = height;
    return canvas;
  };
  const colorCanvas = make();
  const ormCanvas = make();
  const normalCanvas = make();
  const c = colorCanvas.getContext("2d");
  const o = ormCanvas.getContext("2d");
  const n = normalCanvas.getContext("2d");
  const profile = FINISH_PROFILE[design.finish] || FINISH_PROFILE.brillante;
  const rand = seeded(seed * 9973 + total * 131 + design.color.length * 17);
  const finish = design.finish;
  let base = design.color;
  if (finish === "cromado") base = shadeHex(design.color, 1.22);
  if (finish === "cat-eye") base = shadeHex(design.color, 0.55);
  const cx = PX / 2;

  // 1. Uña natural (asoma en la cutícula) y su borde libre más claro.
  c.fillStyle = NATURAL_NAIL;
  c.fillRect(0, 0, PX, height);
  const freeEdge = c.createLinearGradient(0, BED * scaleY * 0.92, 0, BED * scaleY * 1.04);
  freeEdge.addColorStop(0, "rgba(250, 236, 226, 0)");
  freeEdge.addColorStop(1, "rgba(250, 238, 230, 1)");
  c.fillStyle = freeEdge;
  c.fillRect(0, BED * scaleY * 0.92, PX, height);
  o.fillStyle = "rgb(255, 120, 0)";
  o.fillRect(0, 0, PX, height);
  n.fillStyle = normalColor(0, 0, 1);
  n.fillRect(0, 0, PX, height);

  // 2. Esmalte en gel, separado de la cutícula por una línea muy fina.
  const polish = make();
  const p = polish.getContext("2d");
  p.save();
  outlinePath(p, shape, total, scaleY, 0.006);
  p.clip();
  p.fillStyle = base;
  p.fillRect(0, 0, PX, height);
  // Profundidad del gel: centro (ápice) más luminoso, costados más intensos.
  const apex = p.createRadialGradient(cx, height * 0.42, PX * 0.05, cx, height * 0.5, PX * 0.62);
  apex.addColorStop(0, shadeHex(base, finish === "cat-eye" ? 1.05 : 1.07));
  apex.addColorStop(0.55, base);
  apex.addColorStop(1, shadeHex(base, 0.82));
  p.globalAlpha = 0.75;
  p.fillStyle = apex;
  p.fillRect(0, 0, PX, height);
  p.globalAlpha = 1;
  // Gel acumulado contra las paredes laterales.
  p.filter = "blur(6px)";
  p.lineWidth = 14;
  p.strokeStyle = shadeHex(base, 0.72);
  p.globalAlpha = 0.45;
  outlinePath(p, shape, total, scaleY, 0.006);
  p.stroke();
  p.filter = "none";
  p.globalAlpha = 1;
  p.restore();
  // Línea de cutícula suave.
  p.globalCompositeOperation = "destination-out";
  p.filter = "blur(1.2px)";
  p.beginPath();
  p.moveTo(0, 0);
  const gap = 0.028;
  for (let i = 0; i <= 60; i += 1) {
    const x = (i / 60 - 0.5) * 1.0;
    p.lineTo((0.5 + x) * PX, (cuticleY(shape, total, x * 0.95) + gap) * scaleY);
  }
  p.lineTo(PX, 0);
  p.closePath();
  p.fill();
  p.filter = "none";
  p.globalCompositeOperation = "source-over";
  c.drawImage(polish, 0, 0);

  const flakeNormals = (count, minR, maxR, tilt, colorFor, ormFor) => {
    for (let k = 0; k < count; k += 1) {
      const x = rand() * PX;
      const y = rand() * height;
      const r = minR + rand() * (maxR - minR);
      const angle = rand() * Math.PI;
      const color = colorFor(rand);
      if (color) {
        c.fillStyle = color;
        hexagon(c, x, y, r, angle);
        c.fill();
      }
      n.fillStyle = normalColor((rand() - 0.5) * tilt, (rand() - 0.5) * tilt, 1);
      hexagon(n, x, y, r, angle);
      n.fill();
      if (ormFor) {
        o.fillStyle = ormFor;
        hexagon(o, x, y, r, angle);
        o.fill();
      }
    }
  };

  // 3. Acabados.
  c.save();
  n.save();
  o.save();
  outlinePath(c, shape, total, scaleY, 0.006);
  c.clip();
  outlinePath(n, shape, total, scaleY, 0.006);
  n.clip();
  outlinePath(o, shape, total, scaleY, 0.006);
  o.clip();
  o.fillStyle = `rgb(255, ${Math.round(profile.roughness * 255)}, ${Math.round(profile.metalness * 255)})`;
  o.fillRect(0, (gap + 0.01) * scaleY, PX, height);

  let emissiveCanvas = null;
  if (finish === "glitter") {
    const area = PX * height;
    const tints = ["#f4f4f8", "#e9d39d", "#ffffff", shadeHex(design.color, 1.5), shadeHex(design.color, 1.2)];
    flakeNormals(Math.round(area / 55), 1.4, 3.8, 1.6, (r) => {
      const pick = r();
      if (pick < 0.12) return `hsl(${Math.round(r() * 360)}, 80%, 82%)`;
      return tints[Math.floor(r() * tints.length)];
    }, "rgb(255, 40, 255)");
    flakeNormals(Math.round(area / 900), 4, 7, 1.4, () => "#f7f2ea", "rgb(255, 30, 255)");
  } else if (finish === "terciopelo") {
    // Terciopelo magnético: micro brillo denso que parece ante.
    flakeNormals(Math.round((PX * height) / 26), 0.7, 1.5, 1.2, (r) => (r() > 0.5 ? shadeHex(base, 1.35) : null), "rgb(255, 70, 200)");
  } else if (finish === "cat-eye") {
    // Pigmento magnético fino en toda la uña + franja que se mueve con la luz.
    flakeNormals(Math.round((PX * height) / 40), 0.6, 1.3, 1.4, (r) => (r() > 0.6 ? shadeHex(design.color, 1.15) : null), "rgb(255, 60, 160)");
    emissiveCanvas = document.createElement("canvas");
    emissiveCanvas.width = 256;
    emissiveCanvas.height = 512;
    const e = emissiveCanvas.getContext("2d");
    const image = e.createImageData(256, 512);
    for (let y = 0; y < 512; y += 1) {
      const band = Math.exp(-(((y - 256) / 34) ** 2)) + 0.25 * Math.exp(-(((y - 256) / 90) ** 2));
      for (let x = 0; x < 256; x += 1) {
        const grain = rand();
        const value = Math.min(1, band * (grain > 0.82 ? 1.25 : 0.32 + grain * 0.45));
        const i = (y * 256 + x) * 4;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = value * 255;
        image.data[i + 3] = 255;
      }
    }
    e.putImageData(image, 0, 0);
  } else if (finish === "perla") {
    const sheen = c.createLinearGradient(0, 0, PX, height);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.35)");
    sheen.addColorStop(0.5, "rgba(255, 240, 246, 0)");
    sheen.addColorStop(1, "rgba(230, 240, 255, 0.25)");
    c.fillStyle = sheen;
    c.fillRect(0, 0, PX, height);
    flakeNormals(Math.round((PX * height) / 60), 0.6, 1.2, 0.5, () => null, null);
  } else if (finish === "cromado") {
    // Ligera ondulación del polvo cromado pulido.
    for (let k = 0; k < 40; k += 1) {
      n.fillStyle = normalColor((rand() - 0.5) * 0.18, (rand() - 0.5) * 0.18, 1);
      n.filter = "blur(18px)";
      n.beginPath();
      n.arc(rand() * PX, rand() * height, 30 + rand() * 50, 0, Math.PI * 2);
      n.fill();
    }
    n.filter = "none";
  } else if (finish === "mate") {
    flakeNormals(Math.round((PX * height) / 30), 0.5, 1.1, 0.35, () => null, null);
  }

  // 4. Francés con línea de sonrisa suave.
  if (design.french) {
    const tipColor = design.french === "frances-color" ? shadeHex(design.color, 0.6) : IVORY;
    const thin = design.french === "micro-frances";
    c.save();
    c.filter = "blur(0.9px)";
    c.fillStyle = tipColor;
    c.globalAlpha = design.french === "frances-color" ? 1 : 0.97;
    if (design.french === "frances-inverso") {
      c.beginPath();
      for (let i = 0; i <= 60; i += 1) {
        const x = (i / 60 - 0.5) * 1.0;
        const y = cuticleY(shape, total, x * 0.95) + gap + 0.07 + 0.04 * (1 - (2 * x) ** 2);
        if (i === 0) c.moveTo((0.5 + x) * PX, y * scaleY);
        else c.lineTo((0.5 + x) * PX, y * scaleY);
      }
      c.lineTo(PX, 0);
      c.lineTo(0, 0);
      c.closePath();
      c.fill();
    } else {
      const depth = thin ? 0.06 : Math.min(0.36, (total - BED) * 0.75 + 0.15);
      const smile = thin ? 0.05 : 0.17;
      const startY = (total - depth) * scaleY;
      c.beginPath();
      c.moveTo(0, startY + smile * scaleY);
      c.bezierCurveTo(PX * 0.28, startY - smile * 0.15 * scaleY, PX * 0.72, startY - smile * 0.15 * scaleY, PX, startY + smile * scaleY);
      c.lineTo(PX, height);
      c.lineTo(0, height);
      c.closePath();
      c.fill();
      if (design.french === "frances-doble") {
        c.globalAlpha = 1;
        c.filter = "none";
        const line = bezierPoints([PX * 0.04, startY + smile * 0.7 * scaleY - 18], [PX * 0.3, startY - 22], [PX * 0.7, startY - 22], [PX * 0.96, startY + smile * 0.7 * scaleY - 18]);
        c.fillStyle = GOLD_LEAF[1];
        brushStroke(c, line, 3.2);
        c.fill();
        o.fillStyle = "rgb(255, 50, 255)";
        brushStroke(o, line, 3.2);
        o.fill();
      }
    }
    c.restore();
  }

  // 5. Nail art pintado.
  const decorations = design.decorations || [];
  const mid = total * 0.55 * scaleY;
  const goldLeaf = (pathFn) => {
    // Hoja de oro: color irregular, metal y relieve arrugado dentro del trazo.
    c.save();
    pathFn(c);
    c.clip();
    for (let k = 0; k < 220; k += 1) {
      c.fillStyle = GOLD_LEAF[Math.floor(rand() * GOLD_LEAF.length)];
      c.beginPath();
      c.moveTo(rand() * PX, rand() * height);
      c.lineTo(rand() * PX, rand() * height);
      c.lineTo(rand() * PX, rand() * height);
      c.fill();
    }
    c.restore();
    o.save();
    pathFn(o);
    o.clip();
    o.fillStyle = "rgb(255, 55, 255)";
    o.fillRect(0, 0, PX, height);
    o.restore();
    n.save();
    pathFn(n);
    n.clip();
    for (let k = 0; k < 260; k += 1) {
      n.fillStyle = normalColor((rand() - 0.5) * 1.4, (rand() - 0.5) * 1.4, 1);
      n.beginPath();
      n.moveTo(rand() * PX, rand() * height);
      n.lineTo(rand() * PX, rand() * height);
      n.lineTo(rand() * PX, rand() * height);
      n.fill();
    }
    n.restore();
  };
  if (decorations.includes("trazos")) {
    const strokes = [
      [[PX * 0.26, mid + 0.34 * scaleY], [PX * 0.4, mid + 0.02 * scaleY], [PX * 0.58, mid - 0.05 * scaleY], [PX * 0.76, mid - 0.38 * scaleY], 4.2],
      [[PX * 0.36, mid + 0.44 * scaleY], [PX * 0.5, mid + 0.18 * scaleY], [PX * 0.62, mid + 0.06 * scaleY], [PX * 0.72, mid - 0.14 * scaleY], 2.6]
    ];
    goldLeaf((ctx) => {
      ctx.beginPath();
      strokes.forEach(([a, b, d, e, w]) => brushStroke(ctx, bezierPoints(a, b, d, e), w, false));
    });
  }
  if (decorations.includes("botanico")) {
    // Rama pintada a mano: tallo dorado y hojas de gel marfil con luz y sombra.
    const stem = bezierPoints([cx - 8, mid + 0.44 * scaleY], [cx - 26, mid + 0.1 * scaleY], [cx + 10, mid - 0.18 * scaleY], [cx + 22, mid - 0.44 * scaleY]);
    goldLeaf((ctx) => brushStroke(ctx, stem, 2.4));
    [[0.2, -1], [0.36, 1], [0.52, -1], [0.68, 1], [0.84, -1]].forEach(([t, side], index) => {
      const point = stem[Math.round(t * (stem.length - 1))];
      const size = PX * (0.085 - index * 0.006);
      const angle = side * -0.9 - 0.25;
      c.save();
      c.translate(point[0], point[1]);
      c.rotate(angle);
      const leaf = c.createLinearGradient(0, -size * 0.3, 0, size * 0.3);
      leaf.addColorStop(0, "#ffffff");
      leaf.addColorStop(0.6, IVORY);
      leaf.addColorStop(1, "#e2d6c6");
      c.fillStyle = leaf;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(size * 0.5, -size * 0.34, size, 0);
      c.quadraticCurveTo(size * 0.5, size * 0.3, 0, 0);
      c.fill();
      c.restore();
    });
  }
  c.restore();
  n.restore();
  o.restore();

  const texture = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 12;
    t.flipY = false;
    return t;
  };
  return {
    map: texture(colorCanvas, true),
    ormMap: texture(ormCanvas, false),
    normalMap: texture(normalCanvas, false),
    emissiveCanvas,
    total
  };
}

export function nailMaterial(design, seed) {
  const profile = FINISH_PROFILE[design.finish] || FINISH_PROFILE.brillante;
  const { map, ormMap, normalMap, emissiveCanvas } = paintNail(design, seed);
  const material = new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap: ormMap,
    metalnessMap: ormMap,
    normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 1,
    metalness: 1,
    clearcoat: profile.clearcoat,
    clearcoatRoughness: profile.clearcoatRoughness,
    envMapIntensity: design.finish === "cromado" ? 1.5 : 1
  });
  material.userData.own = [map, ormMap, normalMap];
  if (profile.clearcoat > 0.5) {
    material.clearcoatNormalMap = getOrangePeel();
    material.clearcoatNormalScale = new THREE.Vector2(0.014, 0.014);
  }
  if (profile.iridescence) {
    material.iridescence = 0.7;
    material.iridescenceIOR = 1.4;
    material.iridescenceThicknessRange = [380, 660];
  }
  if (profile.sheen) {
    material.sheen = profile.sheen;
    material.sheenRoughness = design.finish === "terciopelo" ? 0.3 : 0.5;
    material.sheenColor = new THREE.Color(design.finish === "terciopelo" ? shadeHex(design.color, 1.5) : "#fff4ea");
  }
  if (emissiveCanvas) {
    const band = new THREE.CanvasTexture(emissiveCanvas);
    band.colorSpace = THREE.SRGBColorSpace;
    band.wrapS = band.wrapT = THREE.ClampToEdgeWrapping;
    band.center.set(0.5, 0.5);
    band.rotation = 0.5;
    material.emissiveMap = band;
    material.emissive = new THREE.Color(shadeHex(design.color, 1.9));
    material.emissiveIntensity = 1.15;
    material.userData.catEye = band;
    material.userData.own.push(band);
  }
  return material;
}

// ---------- Piezas 3D sobre la uña ----------
// Charms y strass reales: perlas, cristales que refractan la luz, estrellas de
// metal pulido, puntos de gel en relieve e hilo de oro.

let shared = null;
export function sharedMaterials() {
  if (!shared) {
    shared = {
      pearl: new THREE.MeshPhysicalMaterial({
        color: "#f6eee6",
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        iridescence: 0.85,
        iridescenceIOR: 1.6,
        iridescenceThicknessRange: [240, 620],
        sheen: 0.7,
        sheenRoughness: 0.4,
        sheenColor: new THREE.Color("#ffe8f0"),
        envMapIntensity: 1.2
      }),
      gem: new THREE.MeshPhysicalMaterial({
        color: "#eef2ff",
        metalness: 0.55,
        roughness: 0,
        ior: 2.4,
        iridescence: 0.5,
        iridescenceIOR: 2.0,
        iridescenceThicknessRange: [200, 500],
        clearcoat: 1,
        clearcoatRoughness: 0,
        envMapIntensity: 3.2,
        flatShading: true
      }),
      gemBack: new THREE.MeshPhysicalMaterial({ color: "#d9dde6", metalness: 1, roughness: 0.08, envMapIntensity: 2 }),
      gold: new THREE.MeshPhysicalMaterial({ color: "#e4c07e", metalness: 1, roughness: 0.14, envMapIntensity: 1.7 }),
      gelDot: new THREE.MeshPhysicalMaterial({ color: "#f8f3ec", roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1 })
    };
  }
  return shared;
}
export function getOrnamentGold() {
  return sharedMaterials().gold;
}

const pearlGeometry = new THREE.SphereGeometry(1, 32, 24);
const dotGeometry = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
// Strass de base plana con corona tallada (16 facetas).
const gemGeometry = (() => {
  const profile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1, 0),
    new THREE.Vector2(1, 0.12),
    new THREE.Vector2(0.86, 0.3),
    new THREE.Vector2(0.55, 0.47),
    new THREE.Vector2(0, 0.52)
  ];
  const geometry = new THREE.LatheGeometry(profile, 16).toNonIndexed();
  geometry.computeVertexNormals();
  return geometry;
})();
const gemFoilGeometry = new THREE.CircleGeometry(0.98, 16);
const studGeometry = (() => {
  const shape = new THREE.Shape();
  for (let k = 0; k < 8; k += 1) {
    const angle = (k * Math.PI) / 4 + Math.PI / 2;
    const r = k % 2 === 0 ? 1 : 0.34;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (k === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 3 });
  geometry.computeVertexNormals();
  return geometry;
})();

// Orienta una pieza según la curvatura de la uña en ese punto.
function surfaceNormal(x, y, total) {
  const e = 0.004;
  const dzdx = (surfaceZ(x + e, y, total) - surfaceZ(x - e, y, total)) / (2 * e);
  const dzdy = (surfaceZ(x, y + e, total) - surfaceZ(x, y - e, total)) / (2 * e);
  return new THREE.Vector3(-dzdx, -dzdy, 1).normalize();
}

export function nailOrnaments(design, total) {
  const group = new THREE.Group();
  const decorations = design.decorations || [];
  const materials = sharedMaterials();
  const up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3(0, 0, 1);
  const place = (object, x, yFraction, lift, axis = forward) => {
    const y = total * yFraction;
    const normal = surfaceNormal(x, y, total);
    object.position.set(x, y, surfaceZ(x, y, total)).addScaledVector(normal, lift);
    object.quaternion.multiply(new THREE.Quaternion().setFromUnitVectors(axis, normal));
    object.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    group.add(object);
  };
  if (decorations.includes("perlas")) {
    [[-0.2, 0.2, 0.034], [-0.105, 0.17, 0.045], [0, 0.16, 0.056], [0.105, 0.17, 0.045], [0.2, 0.2, 0.034]].forEach(([x, y, r]) => {
      const pearl = new THREE.Mesh(pearlGeometry, materials.pearl);
      pearl.scale.setScalar(r);
      place(pearl, x, y, r * 0.6);
    });
  }
  if (decorations.includes("puntos")) {
    [[-0.1, 0.36, 0.03], [0, 0.31, 0.036], [0.1, 0.36, 0.03], [0, 0.42, 0.026]].forEach(([x, y, r]) => {
      const dot = new THREE.Mesh(dotGeometry, materials.gelDot);
      dot.scale.set(r, r * 0.55, r);
      place(dot, x, y, -0.002, up);
    });
  }
  if (decorations.includes("cristales")) {
    const crystal = (size) => {
      const piece = new THREE.Group();
      const stone = new THREE.Mesh(gemGeometry, materials.gem);
      const foil = new THREE.Mesh(gemFoilGeometry, materials.gemBack);
      foil.rotation.x = Math.PI / 2;
      foil.position.y = 0.01;
      piece.add(foil, stone);
      piece.scale.setScalar(size);
      return piece;
    };
    place(crystal(0.085), 0, 0.2, 0.002, up);
    place(crystal(0.05), -0.13, 0.215, 0.001, up);
    place(crystal(0.05), 0.13, 0.215, 0.001, up);
    place(crystal(0.032), -0.21, 0.25, 0.001, up);
    place(crystal(0.032), 0.21, 0.25, 0.001, up);
  }
  if (decorations.includes("destellos")) {
    [[0.07, 0.36, 0.075, 0.2], [-0.1, 0.52, 0.045, -0.3], [0.1, 0.62, 0.034, 0.5]].forEach(([x, y, size, spin]) => {
      const stud = new THREE.Mesh(studGeometry, materials.gold);
      stud.scale.set(size, size, size * 0.8);
      stud.rotation.z = spin;
      place(stud, x, y, 0.004);
    });
  }
  if (decorations.includes("relieve")) {
    const points = [];
    for (let k = 0; k <= 32; k += 1) {
      const t = k / 32;
      const x = (t - 0.5) * 0.5;
      const y = total * (0.62 + 0.06 * Math.sin(t * Math.PI * 2));
      points.push(new THREE.Vector3(x, y, surfaceZ(x, y, total) + 0.012));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, 0.02, 12, false), materials.gold);
    tube.castShadow = true;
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
    (material.userData.own || []).forEach((texture) => texture.dispose());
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
