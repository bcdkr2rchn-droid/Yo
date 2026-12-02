// Flori Nails · esculpe la mano de exhibición de porcelana una sola vez y la
// guarda en assets/3d/mano.json para que la web cargue al instante.
//
// Uso (requiere three@0.170.0 instalado junto al script):
//   npm i three@0.170.0 && node tools/build-hand.mjs <carpeta-de-salida>
import * as THREE from "three";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || "assets/3d";
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- Anatomía estilizada (mano derecha, dorso al frente) ----------

function chain(base, spreadDeg, lengths, radii, curls) {
  const points = [base.clone()];
  let pitch = 0;
  const spread = THREE.MathUtils.degToRad(spreadDeg);
  lengths.forEach((length, index) => {
    pitch += THREE.MathUtils.degToRad(curls[index]);
    const direction = v3(Math.sin(spread) * Math.cos(pitch), Math.cos(spread) * Math.cos(pitch), -Math.sin(pitch)).normalize();
    points.push(points[index].clone().addScaledVector(direction, length));
  });
  return { points, radii, dorsal: v3(0, 0, 1) };
}

const FINGERS = [
  {
    points: [v3(-2.7, -2.6, 0.35), v3(-4.3, -0.75, 0.95), v3(-5.3, 0.9, 1.3), v3(-5.95, 2.35, 1.45)],
    radii: [1.12, 0.9, 0.8, 0.7],
    dorsal: v3(-0.6, 0.06, 0.8)
  },
  chain(v3(-2.35, 3.05, 0.08), -6, [3.55, 2.2, 1.75], [0.84, 0.77, 0.7, 0.64], [7, 11, 7]),
  chain(v3(-0.66, 3.4, 0.08), -1, [3.9, 2.4, 1.85], [0.86, 0.79, 0.72, 0.65], [6, 10, 7]),
  chain(v3(1.02, 3.2, 0.06), 4.5, [3.65, 2.3, 1.8], [0.82, 0.75, 0.68, 0.62], [7, 11, 8]),
  chain(v3(2.62, 2.6, 0.04), 11, [2.9, 1.8, 1.55], [0.72, 0.66, 0.6, 0.55], [8, 12, 9])
];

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

const WRIST_CUT = -9;
const FINGER_FLATTEN = 1.1;

function handDistance(x, y, z) {
  // Palma fina, algo más estrecha hacia la muñeca y suavemente abombada.
  const py = y + 0.2;
  const taper = 1 + Math.max(0, -py - 1) * 0.05;
  const dome = 0.22 * (1 - Math.min(1, (x * x) / 12));
  let d = sdRoundBox((x - 0.1) * taper, py, z * 1.05 - dome, 2.55, 3.15, 0.18, 0.98);
  // Muñeca elíptica que baja hasta el pedestal.
  const wrist = sdRoundCone(x, y, z * 1.4, v3(0.15, -3.4, 0), v3(0.2, -10.5, -0.1), 2.25, 1.85);
  d = smin(d, wrist, 2.2);

  let fingers = Infinity;
  FINGERS.forEach((finger, index) => {
    const { points, radii } = finger;
    for (let s = 0; s < points.length - 1; s += 1) {
      const flatten = index === 0 ? 1.06 : FINGER_FLATTEN;
      const segment = sdRoundCone(x, y, z * flatten, points[s], points[s + 1], radii[s], radii[s + 1]) / flatten;
      if (index === 0 && s === 0) d = smin(d, segment, 1.5);
      else fingers = smin(fingers, segment, 0.12);
    }
  });
  d = smin(d, fingers, 0.7);
  // Corte limpio de la muñeca para apoyarla en el pedestal.
  return Math.max(d, -(y - WRIST_CUT));
}

// ---------- Marching cubes ----------

const resolution = Number(process.argv[3] || 190);
const half = 12.4;
const center = v3(-0.7, 1.2, 0);
const cubes = new MarchingCubes(resolution, new THREE.MeshBasicMaterial(), false, false, 900000);
cubes.isolation = 0;
const { field, size, size2, halfsize } = cubes;
console.time("campo");
for (let zi = 0; zi < size; zi += 1) {
  const z = center.z + ((zi - halfsize) / halfsize) * half;
  for (let yi = 0; yi < size; yi += 1) {
    const y = center.y + ((yi - halfsize) / halfsize) * half;
    const offset = size2 * zi + size * yi;
    for (let xi = 0; xi < size; xi += 1) {
      if (z > 3.2 || z < -3.2) {
        field[offset + xi] = -4;
        continue;
      }
      const x = center.x + ((xi - halfsize) / halfsize) * half;
      field[offset + xi] = -handDistance(x, y, z);
    }
  }
}
console.timeEnd("campo");
console.time("malla");
cubes.update();
console.timeEnd("malla");
const triCount = cubes.count / 3;
console.log("triángulos", triCount);

// ---------- Unir vértices, suavizar (Taubin) y normales ----------

const raw = cubes.positionArray;
const map = new Map();
const positions = [];
const indices = new Uint32Array(cubes.count);
for (let i = 0; i < cubes.count; i += 1) {
  const x = raw[i * 3] * half + center.x;
  const y = raw[i * 3 + 1] * half + center.y;
  const z = raw[i * 3 + 2] * half + center.z;
  const key = `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`;
  let index = map.get(key);
  if (index === undefined) {
    index = positions.length / 3;
    positions.push(x, y, z);
    map.set(key, index);
  }
  indices[i] = index;
}
const vertexCount = positions.length / 3;
const pos = new Float32Array(positions);
// Quita triángulos degenerados.
const clean = [];
for (let t = 0; t < indices.length; t += 3) {
  const a = indices[t], b = indices[t + 1], c = indices[t + 2];
  if (a !== b && b !== c && a !== c) clean.push(a, b, c);
}
const tri = new Uint32Array(clean);
const neighbors = Array.from({ length: vertexCount }, () => new Set());
for (let t = 0; t < tri.length; t += 3) {
  const a = tri[t], b = tri[t + 1], c = tri[t + 2];
  neighbors[a].add(b).add(c);
  neighbors[b].add(a).add(c);
  neighbors[c].add(a).add(b);
}
const neighborList = neighbors.map((set) => Uint32Array.from(set));
function smoothPass(factor) {
  const next = new Float32Array(pos.length);
  for (let v = 0; v < vertexCount; v += 1) {
    const list = neighborList[v];
    if (!list.length) {
      next[v * 3] = pos[v * 3];
      next[v * 3 + 1] = pos[v * 3 + 1];
      next[v * 3 + 2] = pos[v * 3 + 2];
      continue;
    }
    let sx = 0, sy = 0, sz = 0;
    for (const n of list) {
      sx += pos[n * 3];
      sy += pos[n * 3 + 1];
      sz += pos[n * 3 + 2];
    }
    const inv = 1 / list.length;
    // El borde del corte de la muñeca no se mueve en altura.
    const keepY = pos[v * 3 + 1] < WRIST_CUT + 0.05;
    next[v * 3] = pos[v * 3] + factor * (sx * inv - pos[v * 3]);
    next[v * 3 + 1] = keepY ? pos[v * 3 + 1] : pos[v * 3 + 1] + factor * (sy * inv - pos[v * 3 + 1]);
    next[v * 3 + 2] = pos[v * 3 + 2] + factor * (sz * inv - pos[v * 3 + 2]);
  }
  pos.set(next);
}
console.time("suavizado");
for (let i = 0; i < 10; i += 1) {
  smoothPass(0.5);
  smoothPass(-0.53);
}
console.timeEnd("suavizado");

const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
geometry.setIndex(new THREE.BufferAttribute(tri, 1));
geometry.computeVertexNormals();
const normals = geometry.getAttribute("normal").array;

// ---------- Marcos de las uñas ----------

const frames = FINGERS.map((finger) => {
  const { points, radii } = finger;
  const start = points[2];
  const end = points[3];
  const direction = end.clone().sub(start).normalize();
  const dorsal = finger.dorsal.clone().addScaledVector(direction, -finger.dorsal.dot(direction)).normalize();
  const lateral = new THREE.Vector3().crossVectors(direction, dorsal).normalize();
  const length = start.distanceTo(end);
  // La cama de la uña termina justo en la yema: así el largo elegido sobresale como en una uña real.
  const scale = radii[3] * 1.82 * 1.14;
  const tipDistance = length + radii[3] * 0.92;
  const along = Math.max(length * 0.2, tipDistance - scale * 1.0);
  const t = Math.min(along / length, 1);
  const radius = THREE.MathUtils.lerp(radii[2], radii[3], t);
  // Altura real de la superficie: se busca el borde del campo a lo largo de la normal.
  const axisPoint = start.clone().addScaledVector(direction, along);
  let surface = radius;
  for (let s = 0; s < 400; s += 1) {
    const probe = axisPoint.clone().addScaledVector(dorsal, s * 0.005);
    if (handDistance(probe.x, probe.y, probe.z) > 0) {
      surface = s * 0.005;
      break;
    }
  }
  const position = axisPoint.addScaledVector(dorsal, surface - 0.035);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(lateral, direction, dorsal));
  return {
    position: position.toArray().map((n) => +n.toFixed(4)),
    quaternion: quaternion.toArray().map((n) => +n.toFixed(5)),
    scale: +scale.toFixed(4)
  };
});

// ---------- Piel: UV plana y variación de tono por vértice ----------
// Yemas y nudillos más rosados, pliegues en las articulaciones y pliegue de la
// uña más oscuro: la mano deja de verse como un objeto liso.

const uvs = new Float32Array(vertexCount * 2);
const colors = new Uint8Array(vertexCount * 4);
const segmentDistance = (p, a, b) => {
  const ab = b.clone().sub(a);
  const t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq()));
  return { d: p.distanceTo(a.clone().addScaledVector(ab, t)), t };
};
const frameData = FINGERS.map((finger, index) => {
  const f = frames[index];
  const q = new THREE.Quaternion().fromArray(f.quaternion);
  return { base: new THREE.Vector3().fromArray(f.position), inv: q.clone().invert(), scale: f.scale };
});
const point = new THREE.Vector3();
for (let v = 0; v < vertexCount; v += 1) {
  point.set(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  uvs[v * 2] = point.x / 6;
  uvs[v * 2 + 1] = point.y / 6;
  let red = 0;
  let dark = 0;
  FINGERS.forEach((finger) => {
    const { points, radii } = finger;
    // Yema: más irrigada.
    const tip = points[3];
    red = Math.max(red, Math.max(0, 1 - point.distanceTo(tip) / (radii[3] * 2.2)) * 0.9);
    // Pliegues de las articulaciones (anillos finos).
    for (let j = 1; j <= 2; j += 1) {
      const axis = points[j + 1].clone().sub(points[j - 1]).normalize();
      const along = point.clone().sub(points[j]).dot(axis);
      const radial = point.clone().sub(points[j]).addScaledVector(axis, -along).length();
      if (radial < radii[j] * 1.5) {
        dark = Math.max(dark, Math.exp(-((along / 0.09) ** 2)) * 0.55);
        red = Math.max(red, Math.exp(-((along / 0.45) ** 2)) * 0.45);
      }
    }
  });
  // Nudillos de la palma.
  for (let k = 1; k < FINGERS.length; k += 1) {
    const d = point.distanceTo(FINGERS[k].points[0]);
    red = Math.max(red, Math.max(0, 1 - d / 1.2) * 0.4);
  }
  // Pliegue y cutícula alrededor de cada uña.
  frameData.forEach(({ base, inv, scale }) => {
    const local = point.clone().sub(base).applyQuaternion(inv).divideScalar(scale);
    if (local.z < -0.35 || local.z > 0.4) return;
    const fold = Math.exp(-(((local.y + 0.02) / 0.07) ** 2)) * (Math.abs(local.x) < 0.5 ? 1 : 0);
    const side = Math.abs(local.y - 0.45) < 0.6 ? Math.exp(-(((Math.abs(local.x) - 0.47) / 0.06) ** 2)) : 0;
    dark = Math.max(dark, fold * 0.55, side * 0.35);
    red = Math.max(red, fold * 0.7, side * 0.5);
  });
  const r = 1 - dark * 0.22;
  const g = 1 - red * 0.13 - dark * 0.3;
  const b = 1 - red * 0.16 - dark * 0.3;
  colors[v * 4] = Math.round(r * 255);
  colors[v * 4 + 1] = Math.round(g * 255);
  colors[v * 4 + 2] = Math.round(b * 255);
  colors[v * 4 + 3] = 255;
}

// ---------- Guardar ----------

const normals16 = new Int16Array(normals.length);
for (let i = 0; i < normals.length; i += 1) normals16[i] = Math.round(normals[i] * 32767);
const useShort = vertexCount < 65536;
const indexArray = useShort ? Uint16Array.from(tri) : tri;
const buffers = [pos, normals16, indexArray, uvs, colors];
const total = buffers.reduce((sum, b) => sum + b.byteLength + ((4 - (b.byteLength % 4)) % 4), 0);
const out = new Uint8Array(total);
let offset = 0;
const layout = [];
buffers.forEach((b) => {
  layout.push(offset);
  out.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), offset);
  offset += b.byteLength + ((4 - (b.byteLength % 4)) % 4);
});
geometry.computeBoundingBox();
const meta = {
  version: 1,
  vertexCount,
  indexCount: tri.length,
  indexType: useShort ? "uint16" : "uint32",
  offsets: { position: layout[0], normal: layout[1], index: layout[2], uv: layout[3], color: layout[4] },
  bounds: { min: geometry.boundingBox.min.toArray(), max: geometry.boundingBox.max.toArray() },
  wristCut: WRIST_CUT,
  frames
};
mkdirSync(outDir, { recursive: true });
// La malla se guarda en base64 dentro del JSON (los artefactos solo sirven archivos de texto e imagen).
meta.data = Buffer.from(out.buffer, out.byteOffset, out.byteLength).toString("base64");
writeFileSync(join(outDir, "mano.json"), JSON.stringify(meta));
console.log(`vértices ${vertexCount} · triángulos ${tri.length / 3} · ${(out.byteLength / 1024).toFixed(0)} KB`);
