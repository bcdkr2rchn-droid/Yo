// (lusion) Copia de conceptos/estudio/piezas.js. Cambio: monogramaCN acepta bisel, segBisel, curvas, biselGrueso y
// biselOffset (bisel ancho y redondeado que se sale del contorno: el cristal queda "inflado").
// ============================================================
// piezas.js — geometrías del estudio (three r160, sin add-ons). Nada de esto dibuja: solo devuelve geometrías.
//   monogramaCN()   el CN del logo extruido con bisel: la C y la N salen por separado (cada una con sus caras y
//                   sus cantos en grupos distintos) más los detalles finos (línea y estrella) en una sola geometría.
//                   Se dibuja el CN con trazos vectoriales en un lienzo, se traza el contorno (marching squares)
//                   y se extruye. También devuelve puntos de choque para la física.
//   cajaRedonda()   cubo de aristas redondeadas partido en dos: caras planas (vidrio) y aristas (canto de oro)
//   arcoJuguete()   medio anillo grueso que se para sobre sus dos pies; caras (vidrio) y cantos (oro)
//   geoHoja()       hoja brillante (copiada de casaviva3/hojas.js)
//   lineaOrbita()   anillo de tubo fino cuyo índice corre a lo largo del anillo: setDrawRange lo "dibuja"
// Medidas del CN tomadas de casaviva3/formas.js (perfil de la C) y nucleo/formas.js (trazos de la N),
// en píxeles de base/marca/monograma.png (693 × 587).
// ============================================================
import { THREE } from './nucleo.js';

// ---------- normales suavizadas por ángulo (de casaviva3/geo.js) ----------
export function suaviza(geo, grados = 50) {
  const pos = geo.attributes.position, n = pos.count, caras = n / 3;
  const limite = Math.cos(grados * Math.PI / 180);
  const nc = new Float32Array(caras * 3), area = new Float32Array(caras);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let f = 0; f < caras; f++) {
    a.fromBufferAttribute(pos, f * 3); b.fromBufferAttribute(pos, f * 3 + 1); c.fromBufferAttribute(pos, f * 3 + 2);
    b.sub(a); c.sub(a); b.cross(c);
    const l = b.length(); area[f] = l;
    if (l > 0) b.multiplyScalar(1 / l);
    nc[f * 3] = b.x; nc[f * 3 + 1] = b.y; nc[f * 3 + 2] = b.z;
  }
  const clave = (i) => Math.round(pos.getX(i) * 4000) + '_' + Math.round(pos.getY(i) * 4000) + '_' + Math.round(pos.getZ(i) * 4000);
  const claves = new Array(n), vecinas = new Map();
  for (let i = 0; i < n; i++) {
    const k = claves[i] = clave(i);
    let l = vecinas.get(k); if (!l) vecinas.set(k, l = []);
    l.push((i / 3) | 0);
  }
  const normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const f = (i / 3) | 0, fx = nc[f * 3], fy = nc[f * 3 + 1], fz = nc[f * 3 + 2];
    let x = 0, y = 0, z = 0;
    for (const o of vecinas.get(claves[i])) {
      const ox = nc[o * 3], oy = nc[o * 3 + 1], oz = nc[o * 3 + 2];
      if (fx * ox + fy * oy + fz * oz >= limite) { const w = area[o]; x += ox * w; y += oy * w; z += oz * w; }
    }
    const l = Math.hypot(x, y, z);
    if (l > 0) { normal[i * 3] = x / l; normal[i * 3 + 1] = y / l; normal[i * 3 + 2] = z / l; }
    else { normal[i * 3] = fx; normal[i * 3 + 1] = fy; normal[i * 3 + 2] = fz; }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return geo;
}

// Parte una geometría no indexada por grupos de ExtrudeGeometry: 0 = caras, 1 = cantos y bisel.
function partePorGrupos(g) {
  const sal = [];
  for (const mi of [0, 1]) {
    const grupos = g.groups.filter((x) => x.materialIndex === mi);
    const n = grupos.reduce((s, x) => s + x.count, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let o = 0;
    for (const gr of grupos) {
      pos.set(g.attributes.position.array.subarray(gr.start * 3, (gr.start + gr.count) * 3), o * 3);
      nor.set(g.attributes.normal.array.subarray(gr.start * 3, (gr.start + gr.count) * 3), o * 3);
      o += gr.count;
    }
    const r = new THREE.BufferGeometry();
    r.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    r.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    r.computeBoundingSphere(); r.computeBoundingBox();
    sal.push(r);
  }
  return sal;
}

// Extruye formas con bisel redondeado y devuelve { caras, cantos } con normales suaves en los cantos.
function extruyeEnDos(formas, grosor, { bisel = 0.012, segBisel = 3, curvas = 12, biselGrueso, biselOffset } = {}) {
  const bg = biselGrueso ?? bisel, bo = biselOffset ?? -bisel;
  const hondo = Math.max(0.002, grosor - 2 * bg);
  let g = new THREE.ExtrudeGeometry(formas, {
    depth: hondo, steps: 1, curveSegments: curvas,
    bevelEnabled: bisel > 0, bevelThickness: bg, bevelSize: bisel, bevelOffset: bo, bevelSegments: segBisel,
  });
  g.translate(0, 0, -hondo / 2);
  if (g.index) g = g.toNonIndexed();
  suaviza(g, 46);
  const [caras, cantos] = partePorGrupos(g);
  g.dispose();
  return { caras, cantos };
}

// ============================================================
// Monograma CN
// ============================================================
const MW = 693, MH = 587;
// la C: [ángulo en grados, radio de la línea media, grosor del trazo] alrededor de (218, 231)
const C_CENTRO = [218, 231];
const C_PERFIL = [
  [300, 186, 12], [290, 186, 7], [280, 188, 7], [270, 191, 7], [260, 195, 11], [250, 197, 17], [240, 196, 27], [230, 193, 38],
  [220, 188, 46], [210, 184, 52], [200, 178, 55], [190, 174, 55], [180, 170, 54], [170, 168, 50], [160, 166, 47], [150, 166, 42],
  [140, 168, 32], [130, 173, 27], [120, 175, 24], [110, 181, 16], [100, 187, 10], [90, 191, 8], [80, 193, 6], [70, 195, 9],
  [60, 194, 18], [50, 191, 30], [40, 182, 36],
];
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
// La C como cinta en píxeles: n + 1 muestras { x, y, g } del remate de abajo (300°) al de arriba (40°)
function cintaC(n = 220, minimo = 12) {
  const sal = [], m = C_PERFIL.length, q = (j) => C_PERFIL[Math.max(0, Math.min(m - 1, j))];
  for (let k = 0; k <= n; k++) {
    const f = (k / n) * (m - 1), i = Math.min(m - 2, Math.floor(f)), t = f - i;
    const ang = cr(q(i - 1)[0], q(i)[0], q(i + 1)[0], q(i + 2)[0], t), r = cr(q(i - 1)[1], q(i)[1], q(i + 1)[1], q(i + 2)[1], t);
    let g = Math.max(minimo, cr(q(i - 1)[2], q(i)[2], q(i + 1)[2], q(i + 2)[2], t) * 1.08);
    // remates afilados como pincelada, pero con cuerpo para el bisel
    const u = k / n; g *= Math.min(1, 0.55 + (u / 0.05) * 0.45) * Math.min(1, 0.6 + ((1 - u) / 0.04) * 0.4);
    const rad = ang * Math.PI / 180;
    sal.push({ x: C_CENTRO[0] + r * Math.cos(rad), y: C_CENTRO[1] - r * Math.sin(rad), g });
  }
  return sal;
}

// Dibuja C o N en un lienzo y devuelve el campo (alfa 0..1) para trazar su contorno.
function campoLetra(cual, escala) {
  const W = Math.ceil(MW * escala) + 8, H = Math.ceil(MH * escala) + 8;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.setTransform(escala, 0, 0, escala, 4, 4);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  if (cual === 'C') {
    const c = cintaC();
    const izq = [], der = [];
    c.forEach((p, k) => {
      const a = c[Math.max(0, k - 1)], b = c[Math.min(c.length - 1, k + 1)];
      let tx = b.x - a.x, ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      izq.push([p.x - ty * p.g / 2, p.y + tx * p.g / 2]); der.push([p.x + ty * p.g / 2, p.y - tx * p.g / 2]);
    });
    g.beginPath(); izq.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (let i = der.length - 1; i >= 0; i--) g.lineTo(der[i][0], der[i][1]);
    g.closePath(); g.fill();
  } else {
    const poli = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    // astas finas (algo más gruesas que en el logo para que el bisel tenga cuerpo)
    poli([[252, 202], [272, 202], [272, 520], [252, 520]]);
    poli([[503, 202], [523, 202], [523, 503], [503, 503]]);
    // diagonal gruesa: de lo alto del asta izquierda al pie del asta derecha
    poli([[255, 200], [320, 200], [523, 503], [466, 503]]);
    // remates (serifas) y ensanches de las astas, como en el logo
    poli([[214, 198], [306, 198], [306, 211], [214, 211]]);
    poli([[474, 199], [552, 199], [552, 212], [474, 212]]);
    poli([[224, 512], [302, 512], [302, 526], [224, 526]]);
    g.beginPath(); g.moveTo(232, 520); g.quadraticCurveTo(258, 505, 262, 452); g.quadraticCurveTo(266, 505, 292, 520); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(489, 206); g.quadraticCurveTo(509, 214, 513, 258); g.quadraticCurveTo(517, 214, 537, 206); g.closePath(); g.fill();
  }
  // suaviza un poco el borde para que el contorno salga curvo y no en escalones
  const blur = document.createElement('canvas'); blur.width = W; blur.height = H;
  const gb = blur.getContext('2d', { willReadFrequently: true });
  gb.filter = 'blur(' + (1.1 * escala).toFixed(2) + 'px)';
  gb.drawImage(cv, 0, 0);
  const d = gb.getImageData(0, 0, W, H).data, campo = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) campo[i] = d[i * 4 + 3] / 255;
  return { campo, W, H, escala };
}

// Marching squares: devuelve lazos cerrados [[x, y], ...] en píxeles del campo.
export function contornos(campo, W, H, umbral = 0.5) {
  const v = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : campo[y * W + x];
  const S = W + 2;
  const idH = (x, y) => ((y + 1) * S + (x + 1)) * 2;
  const idV = (x, y) => ((y + 1) * S + (x + 1)) * 2 + 1;
  const adj = new Map();
  const une = (a, b) => {
    let la = adj.get(a); if (!la) adj.set(a, la = []); la.push(b);
    let lb = adj.get(b); if (!lb) adj.set(b, lb = []); lb.push(a);
  };
  const pos = (id) => {
    const k = id >> 1, x = (k % S) - 1, y = Math.floor(k / S) - 1;
    if ((id & 1) === 0) { const a = v(x, y), b = v(x + 1, y); return [x + (umbral - a) / (b - a), y]; }
    const a = v(x, y), b = v(x, y + 1); return [x, y + (umbral - a) / (b - a)];
  };
  for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) {
    const tl = v(x, y), tr = v(x + 1, y), br = v(x + 1, y + 1), bl = v(x, y + 1);
    const c = (tl > umbral ? 8 : 0) | (tr > umbral ? 4 : 0) | (br > umbral ? 2 : 0) | (bl > umbral ? 1 : 0);
    if (c === 0 || c === 15) continue;
    const T = idH(x, y), B = idH(x, y + 1), L = idV(x, y), R = idV(x + 1, y);
    const centro = (tl + tr + br + bl) / 4 > umbral;
    switch (c) {
      case 1: une(L, B); break; case 2: une(B, R); break; case 3: une(L, R); break; case 4: une(T, R); break;
      case 5: if (centro) { une(L, T); une(B, R); } else { une(T, R); une(L, B); } break;
      case 6: une(T, B); break; case 7: une(T, L); break; case 8: une(T, L); break; case 9: une(T, B); break;
      case 10: if (centro) { une(T, R); une(L, B); } else { une(T, L); une(B, R); } break;
      case 11: une(T, R); break; case 12: une(L, R); break; case 13: une(B, R); break; case 14: une(L, B); break;
    }
  }
  const visto = new Set(), lazos = [];
  for (const inicio of adj.keys()) {
    if (visto.has(inicio)) continue;
    const lazo = []; let prev = -1, cur = inicio, guarda = 0;
    while (guarda++ < 1e6) {
      visto.add(cur); lazo.push(pos(cur));
      const [a, b] = adj.get(cur);
      const sig = a !== prev ? a : b;
      prev = cur; cur = sig;
      if (cur === inicio || cur === undefined) break;
    }
    if (lazo.length > 8) lazos.push(lazo);
  }
  return lazos;
}

// Douglas-Peucker para un lazo cerrado
function simplifica(p, tol) {
  const n = p.length;
  if (n < 8) return p;
  const marca = new Uint8Array(n); marca[0] = marca[n - 1] = 1;
  // parte el lazo en dos por el punto más lejano del primero
  let lejos = 0, dl = 0;
  for (let i = 1; i < n; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > dl) { dl = d; lejos = i; } }
  marca[lejos] = 1;
  const pila = [[0, lejos], [lejos, n - 1]];
  while (pila.length) {
    const [a, b] = pila.pop();
    const ax = p[a][0], ay = p[a][1], bx = p[b][0], by = p[b][1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1e-9;
    let m = -1, dm = tol;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / l; if (d > dm) { dm = d; m = i; } }
    if (m >= 0) { marca[m] = 1; pila.push([a, m], [m, b]); }
  }
  return p.filter((_, i) => marca[i]);
}
const areaLazo = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return s / 2; };
const dentro = (pt, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { if (((p[i][1] > pt[1]) !== (p[j][1] > pt[1])) && (pt[0] < (p[j][0] - p[i][0]) * (pt[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])) r = !r; } return r; };

// Formas THREE a partir de los lazos (px del campo → mundo: ancho del monograma = ancho)
function formasDesde(lazos, campo, ancho) {
  const k = ancho / (MW * campo.escala);
  const cx = 4 + MW * campo.escala / 2, cy = 4 + 293.5 * campo.escala;
  const L = lazos.map((l) => simplifica(l, 0.35)).filter((l) => Math.abs(areaLazo(l)) > 20 * campo.escala * campo.escala);
  const prof = L.map((l, i) => L.reduce((s, o, j) => s + (j !== i && Math.abs(areaLazo(o)) > Math.abs(areaLazo(l)) && dentro(l[0], o) ? 1 : 0), 0));
  const aMundo = (l) => l.map(([x, y]) => new THREE.Vector2((x - cx) * k, -(y - cy) * k));
  const formas = [];
  L.forEach((l, i) => { if (prof[i] % 2 === 0) formas.push({ lazo: l, forma: new THREE.Shape(aMundo(l)) }); });
  L.forEach((l, i) => {
    if (prof[i] % 2 === 1) {
      let mejor = null, am = Infinity;
      formas.forEach((f) => { const a = Math.abs(areaLazo(f.lazo)); if (dentro(l[0], f.lazo) && a < am) { am = a; mejor = f; } });
      if (mejor) mejor.forma.holes.push(new THREE.Path(aMundo(l)));
    }
  });
  return formas.map((f) => f.forma);
}

// Estrella de cuatro puntas del logo (de casaviva3/geo.js)
function formaEstrella(radio = 1, dentroR = 0.2) {
  const f = new THREE.Shape();
  f.moveTo(0, radio);
  for (let k = 0; k < 4; k++) {
    const a0 = Math.PI / 2 - k * Math.PI / 2, a1 = a0 - Math.PI / 2, am = a0 - Math.PI / 4;
    f.quadraticCurveTo(Math.cos(am) * dentroR * radio, Math.sin(am) * dentroR * radio, Math.cos(a1) * radio, Math.sin(a1) * radio);
  }
  return f;
}

// El CN completo. ancho: ancho del monograma en metros de la escena. Devuelve geometrías y datos de choque.
export function monogramaCN({ ancho = 2.3, grosor = 0.16, escala = 1.25, bisel = 0.014, segBisel = 3, curvas = 12, biselGrueso, biselOffset } = {}) {
  const k = ancho / MW;
  const aMundo = (x, y) => [(x - MW / 2) * k, -(y - 293.5) * k];
  const res = {};
  for (const cual of ['C', 'N']) {
    const campo = campoLetra(cual, escala);
    const formas = formasDesde(contornos(campo.campo, campo.W, campo.H, 0.5), campo, ancho);
    res[cual] = extruyeEnDos(formas, grosor, { bisel, segBisel, curvas, biselGrueso, biselOffset });
    // puntos de choque: muestreo del campo cada ~14 px del logo
    const pts = [];
    const paso = Math.round(14 * escala);
    for (let y = 0; y < campo.H; y += paso) for (let x = 0; x < campo.W; x += paso) {
      if (campo.campo[y * campo.W + x] > 0.5) pts.push(aMundo((x - 4) / escala, (y - 4) / escala));
    }
    res[cual].choque = pts;
  }
  // detalles finos en oro: la línea vertical y la estrella del logo
  const [lx, ly0] = aMundo(422, 26), [, ly1] = aMundo(422, 324), [ex, ey] = aMundo(422, 142);
  const varilla = new THREE.CylinderGeometry(0.0065, 0.0065, ly0 - ly1, 10, 1);
  varilla.translate(lx, (ly0 + ly1) / 2, 0);
  const est = new THREE.ExtrudeGeometry(formaEstrella(0.042 * ancho, 0.16), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 2, curveSegments: 10 });
  est.translate(ex, ey, -0.006);
  const partes = [varilla.toNonIndexed(), est.index ? est.toNonIndexed() : est];
  const n = partes.reduce((s, p) => s + p.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  partes.forEach((p) => { if (!p.attributes.normal) p.computeVertexNormals(); pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); o += p.attributes.position.count; });
  const det = new THREE.BufferGeometry();
  det.setAttribute('position', new THREE.BufferAttribute(pos, 3)); det.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  suaviza(det, 40); det.computeBoundingSphere();
  res.detalles = det;
  // base del CN (el pie de la N) respecto al origen del monograma
  res.pie = -(526 - 293.5) * k;
  res.alto = (526 - 26) * k;
  return res;
}

// ============================================================
// Cubo de aristas redondeadas (lado 1) en dos geometrías: caras planas y aristas/esquinas
// ============================================================
export function cajaRedonda(r = 0.09, m = 4) {
  const n = 2 * m + 1;
  const base = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const p = base.attributes.position, nor = base.attributes.normal;
  // reparte las m primeras divisiones en la banda del redondeo
  const remapa = (c) => {
    const i = Math.round((c + 0.5) * n);
    if (i <= m) return -0.5 + r * (i / m);
    if (i >= n - m) return 0.5 - r * ((n - i) / m);
    return c;
  };
  const plano = new Uint8Array(p.count);
  const v = new THREE.Vector3(), dentro = new THREE.Vector3(), dir = new THREE.Vector3(), lim = 0.5 - r;
  for (let i = 0; i < p.count; i++) {
    v.set(remapa(p.getX(i)), remapa(p.getY(i)), remapa(p.getZ(i)));
    dentro.set(Math.max(-lim, Math.min(lim, v.x)), Math.max(-lim, Math.min(lim, v.y)), Math.max(-lim, Math.min(lim, v.z)));
    dir.subVectors(v, dentro);
    const l = dir.length();
    if (l > 1e-6) { dir.multiplyScalar(1 / l); v.copy(dentro).addScaledVector(dir, r); nor.setXYZ(i, dir.x, dir.y, dir.z); }
    // vértice en una cara plana: su normal ya es la de la cara
    p.setXYZ(i, v.x, v.y, v.z);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    plano[i] = Math.max(nx, ny, nz) > 0.9995 ? 1 : 0;
  }
  const idx = base.index.array, caras = [], cantos = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    (plano[a] && plano[b] && plano[c] ? caras : cantos).push(a, b, c);
  }
  const hace = (lista) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', p); g.setAttribute('normal', nor);
    g.setIndex(lista); g.computeBoundingSphere();
    return g;
  };
  return { caras: hace(caras), cantos: hace(cantos) };
}

// ============================================================
// Arco de juguete: medio anillo (radio exterior 1, interior 0.56, grosor 0.42), centrado en su masa
// (pies en y = -0.5). Caras (vidrio) y cantos (oro).
// ============================================================
export function arcoJuguete({ interior = 0.56, grosor = 0.42 } = {}) {
  const f = new THREE.Shape();
  f.moveTo(1, 0); f.absarc(0, 0, 1, 0, Math.PI, false);
  f.lineTo(-interior, 0); f.absarc(0, 0, interior, Math.PI, 0, true); f.lineTo(1, 0);
  const g = extruyeEnDos([f], grosor, { bisel: 0.05, segBisel: 4, curvas: 40 });
  for (const x of [g.caras, g.cantos]) { x.translate(0, -0.5, 0); x.computeBoundingSphere(); }
  return g;
}

// ============================================================
// Hoja de la marca (copiada de casaviva3/hojas.js): largo 1 sobre +Y, cara hacia +Z. Centrada a media hoja.
// ============================================================
export function geoHoja({ segL = 22, segA = 8, ancho = 0.17, curva = 0.55, pliegue = 0.3, torsion = 0.18, onda = 0.055 } = {}) {
  const pos = [], uv = [], idx = [];
  const ds = 1 / segL;
  let ey = 0, ez = 0;
  for (let i = 0; i <= segL; i++) {
    const u = i / segL;
    if (i > 0) { const am = curva * (u - ds / 2) * (u - ds / 2); ey += Math.cos(am) * ds; ez += Math.sin(am) * ds; }
    const ang = curva * u * u;
    const perfil = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 0.8) * (1 - 0.25 * u);
    const w = ancho * perfil + (u < 0.06 ? 0.008 * (1 - u / 0.06) : 0);
    const giro = torsion * u, cg = Math.cos(giro), sg = Math.sin(giro);
    for (let j = 0; j <= segA; j++) {
      const v = (j / segA) * 2 - 1, lat = v * w;
      const sube = Math.pow(Math.abs(v), 1.5) * pliegue * w + Math.sin(u * 13 + v * 2.4) * onda * perfil * Math.abs(v);
      const lx = lat * cg - sube * sg, ln = lat * sg + sube * cg;
      pos.push(lx, ey - Math.sin(ang) * ln - 0.5, ez + Math.cos(ang) * ln);
      uv.push(j / segA, u);
    }
  }
  const fila = segA + 1;
  for (let i = 0; i < segL; i++) for (let j = 0; j < segA; j++) { const a = i * fila + j, b = a + 1, c = a + fila, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ============================================================
// Línea de órbita: anillo de radio 1 en el plano XZ, tubo fino; índices en orden a lo largo del anillo
// ============================================================
export function lineaOrbita(tubo = 0.0035, seg = 320, lados = 6) {
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < lados; j++) {
      const b = (j / lados) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b);
      const nx = ca * cb, ny = sb, nz = sa * cb;
      pos.push(ca + nx * tubo, ny * tubo, sa + nz * tubo); nor.push(nx, ny, nz);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < lados; j++) {
    const a = i * lados + j, b = i * lados + (j + 1) % lados, c = a + lados, d = b + lados;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
