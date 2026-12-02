// ============================================================
// escenas.js — Casa Núcleo · el recorrido fotográfico.
//
// El lugar son fotografías reales de la casa (assets/escenas). Al deslizar se camina por ellas:
//   · dentro de una misma foto la cámara se acerca y recorre sus rincones (cada parada es un punto de la foto)
//   · de una foto a otra se pasa avanzando hacia la primera mientras aparece la segunda, con un leve desenfoque
//   · los seis servicios son seis objetos reales que flotan sobre el pedestal, los materiales o el escritorio
//   · en la entrada y en el cierre flota el CN de cristal (vidrio.js), que refracta la foto que tiene detrás
// La foto siempre deja libre la explicación: en el celular se acomoda arriba de la tarjeta; en pantallas anchas
// queda a la derecha de ella, con la misma foto desenfocada alrededor.
//
//   const R = await arrancaEscenas({ canvas, capa, movil, reduce, alCuadro, alListo, progreso })
//   alCuadro({ id, w, sx, sy, u, moviendo }) puede devolver { x0, y1 }: dónde termina la tarjeta (la foto se acomoda)
//   R.estaciones (id, u) · R.irA(id) · R.avanza(paradas) · R.pausa(si)
// ============================================================
import * as THREE from 'three';
import { crearVidrio } from './vidrio.js';

const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const facil = (t) => t * t * (3 - 2 * t);

// ---------- las fotos y sus paradas ----------
// e: foto · f: punto que se mira (0..1, y hacia abajo) · z: acercamiento · espejo: foto reflejada
// obj: objeto que flota — u, v: dónde cae su sombra; h: alto (fracción del alto de la foto); alza: cuánto flota
// cn: el CN de cristal (centro y alto, en fracción de la foto)
const FOTOS = ['corredor', 'vidrio', 'pedestal', 'materiales', 'escritorio', 'estudio'];
const OBJETOS = { farol: 0.506, libros: 1.295, escultura: 0.591, lampara: 0.78, olivo: 0.69, jarron: 0.518 };   // ancho / alto de cada imagen
const PED = { u: 0.49, v: 0.692, alza: 0.05 };
export const PARADAS = [
  { id: 'inicio', e: 'corredor', f: [0.64, 0.42], z: 1.0, cn: { u: 0.665, v: 0.405, h: 0.215 } },
  { id: 'fugas', e: 'vidrio', f: [0.3, 0.5], z: 1.1 },
  { id: 'dos', e: 'vidrio', f: [0.68, 0.46], z: 1.28 },
  { id: 'diagnostico', e: 'pedestal', f: [0.5, 0.5], z: 1.0, obj: { k: 'farol', ...PED, h: 0.29 } },
  { id: 'plan', e: 'pedestal', f: [0.5, 0.56], z: 1.12, espejo: true, obj: { k: 'libros', ...PED, h: 0.16 } },
  { id: 'marca', e: 'materiales', f: [0.48, 0.46], z: 1.04, obj: { k: 'escultura', u: 0.47, v: 0.66, h: 0.31, alza: 0.06, sombra: 0.55 } },
  { id: 'web', e: 'escritorio', f: [0.58, 0.44], z: 1.06, obj: { k: 'lampara', u: 0.8, v: 0.63, h: 0.2, alza: 0.06, sombra: 0.45 } },
  { id: 'mapa', e: 'pedestal', f: [0.5, 0.48], z: 1.02, espejo: true, obj: { k: 'olivo', ...PED, h: 0.36 } },
  { id: 'anuncios', e: 'pedestal', f: [0.5, 0.52], z: 1.1, obj: { k: 'jarron', ...PED, h: 0.33 } },
  { id: 'pasos', e: 'estudio', f: [0.55, 0.5], z: 1.0 },
  { id: 'paso1', e: 'estudio', f: [0.77, 0.3], z: 1.4 },
  { id: 'paso2', e: 'estudio', f: [0.5, 0.74], z: 1.42 },
  { id: 'paso3', e: 'estudio', f: [0.66, 0.62], z: 1.38 },
  { id: 'paso4', e: 'escritorio', f: [0.36, 0.5], z: 1.3 },
  { id: 'paso5', e: 'escritorio', f: [0.82, 0.26], z: 1.4 },
  { id: 'paquetes', e: 'escritorio', f: [0.55, 0.5], z: 1.0 },
  { id: 'muestra', e: 'escritorio', f: [0.18, 0.58], z: 1.5 },
  { id: 'documentos', e: 'materiales', f: [0.5, 0.42], z: 1.18, espejo: true },
  { id: 'medimos', e: 'materiales', f: [0.6, 0.56], z: 1.42, espejo: true },
  { id: 'nosotros', e: 'corredor', f: [0.3, 0.62], z: 1.3 },
  { id: 'preguntas', e: 'corredor', f: [0.62, 0.56], z: 1.22 },
  { id: 'guia', e: 'corredor', f: [0.72, 0.44], z: 1.4 },
  { id: 'contacto', e: 'corredor', f: [0.72, 0.42], z: 1.62, cn: { u: 0.722, v: 0.405, h: 0.135 } },
];
// el punto de cada parada al que llega el hilo de oro (si no hay objeto ni CN): un detalle de la foto
const DETALLE = {
  fugas: [0.26, 0.42], dos: [0.68, 0.5], paso1: [0.77, 0.3], paso2: [0.55, 0.755], paso3: [0.6, 0.6], paso4: [0.17, 0.57],
  paso5: [0.82, 0.24], muestra: [0.17, 0.56], documentos: [0.4, 0.42], medimos: [0.57, 0.55], nosotros: [0.27, 0.65], preguntas: [0.45, 0.68], guia: [0.73, 0.42], paquetes: [0.52, 0.44],
};

// cielo de tarde (equirectangular, medio flotante): degradado cálido, suelo hondo y un sol muy brillante
function cieloTarde() {
  const w = 128, h = 64, d = new Uint16Array(w * h * 4), sol = new THREE.Vector3(-0.45, 0.5, 0.74).normalize(), dir = new THREE.Vector3();
  const hz = [1.25, 1.05, 0.86], ze = [0.62, 0.7, 0.86], su = [0.34, 0.27, 0.21];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const el = ((y + 0.5) / h - 0.5) * Math.PI, az = ((x + 0.5) / w) * Math.PI * 2;
    dir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const t = Math.pow(Math.max(0, Math.sin(el)), 0.55), cs = dir.dot(sol);
    const brillo = (cs > 0.9994 ? 42 : 0) + Math.pow(Math.max(0, cs), 48) * 2.4;
    for (let c = 0; c < 3; c++) {
      const base = el > 0 ? hz[c] + (ze[c] - hz[c]) * t : su[c] + (hz[c] * 0.6 - su[c]) * Math.exp(el * 9);
      d[(y * w + x) * 4 + c] = THREE.DataUtils.toHalfFloat(base + brillo * [1, 0.9, 0.74][c]);
    }
    d[(y * w + x) * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// desenfoque de caja separable sobre RGBA (bordes extendidos)
function caja(px, w, h, r) {
  const t = new Float32Array(w * h * 3), n = 2 * r + 1;
  for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += px[(y * w + clamp(i, 0, w - 1)) * 4 + c];
    for (let x = 0; x < w; x++) { t[(y * w + x) * 3 + c] = s / n; s += px[(y * w + Math.min(w - 1, x + r + 1)) * 4 + c] - px[(y * w + Math.max(0, x - r)) * 4 + c]; }
  }
  for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += t[(clamp(i, 0, h - 1) * w + x) * 3 + c];
    for (let y = 0; y < h; y++) { px[(y * w + x) * 4 + c] = s / n; s += t[(Math.min(h - 1, y + r + 1) * w + x) * 3 + c] - t[(Math.max(0, y - r) * w + x) * 3 + c]; }
  }
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const FRAG = /* glsl */`
precision highp float;
uniform sampler2D tA, tB, bA, bB;
uniform vec4 vA, vB;        // foco (x, y), alto de la foto en pantalla (px), espejo
uniform vec2 gA, gB;        // dónde cae el foco en la pantalla (px, y hacia abajo)
uniform float aA, aB;       // ancho / alto de cada foto
uniform float uMix, uBlur, uT;
uniform vec2 uRes;
varying vec2 vUv;
vec3 lee( sampler2D t, vec2 uv, float esp ) { return texture2D( t, vec2( esp > 0.5 ? 1.0 - uv.x : uv.x, 1.0 - uv.y ) ).rgb; }
vec3 capa( sampler2D t, sampler2D b, float asp, vec4 v, vec2 g, float blur ) {
  vec2 px = vec2( gl_FragCoord.x, uRes.y - gl_FragCoord.y );
  vec2 uv = v.xy + ( px - g ) / vec2( v.z * asp, v.z );
  vec3 c;
  if ( blur > 0.002 ) {
    c = vec3( 0.0 );
    for ( int i = 0; i < 8; i ++ ) c += lee( t, v.xy + ( uv - v.xy ) * ( 1.0 - blur * float( i ) / 7.0 ), v.w );
    c /= 8.0;
  } else c = lee( t, uv, v.w );
  float m = smoothstep( 0.0, 0.045, uv.x ) * smoothstep( 1.0, 0.955, uv.x ) * smoothstep( 0.0, 0.025, uv.y ) * smoothstep( 1.0, 0.975, uv.y );
  if ( m < 0.999 ) {
    // alrededor de la foto: la misma foto, muy desenfocada y un poco más honda
    float dH = max( uRes.y, uRes.x / asp ) * 1.08;
    vec2 uc = vec2( 0.5 ) + ( px - 0.5 * uRes ) / vec2( dH * asp, dH );
    vec3 f = vec3( 0.0 );
    for ( int i = -1; i <= 1; i ++ ) for ( int j = -1; j <= 1; j ++ ) f += lee( b, uc + vec2( float( i ), float( j ) ) * 0.012, v.w );
    f = mix( f / 9.0 * 0.84, vec3( 0.93, 0.88, 0.83 ), 0.1 );
    c = mix( f, c, m );
  }
  return c;
}
void main() {
  vec3 c = capa( tA, bA, aA, vA, gA, uBlur );
  if ( uMix > 0.001 ) c = mix( c, capa( tB, bB, aB, vB, gB, uBlur * 0.6 ), uMix );
  vec2 q = gl_FragCoord.xy / uRes - 0.5;
  c *= 1.0 - dot( q, q ) * 0.22;
  float n = fract( sin( dot( gl_FragCoord.xy + uT * 61.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  c += ( n - 0.5 ) * 0.014;
  gl_FragColor = vec4( c, 1.0 );
}`;

export async function arrancaEscenas({ canvas, capa, movil = false, reduce = false, alCuadro = () => {}, alListo = () => {}, progreso = () => {} } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { return null; }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  const anis = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // ---------- cargar fotos (y su versión desenfocada) y los objetos ----------
  const gestor = new THREE.LoadingManager();
  gestor.onProgress = (u, a, b) => progreso(0.08 + 0.8 * a / b);
  const tl = new THREE.TextureLoader(gestor);
  const fotos = {};
  const difusa = (img) => {   // la foto reducida en pasos y desenfocada (tres pasadas de caja ≈ gaussiana)
    let c = img, cw = img.width, ch = img.height;
    while (cw / 2 >= 96) { const n = document.createElement('canvas'); n.width = cw >> 1; n.height = ch >> 1; n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); c = n; cw = n.width; ch = n.height; }
    const w = 96, h = Math.round(96 * img.height / img.width), k = document.createElement('canvas'); k.width = w; k.height = h;
    const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, w, h);
    try { const d = x.getImageData(0, 0, w, h); for (let n = 0; n < 3; n++) caja(d.data, w, h, 5); x.putImageData(d, 0, 0); } catch (e) { /* sin acceso a los píxeles: queda solo reducida */ }
    const t = new THREE.CanvasTexture(k); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  };
  const cargas = FOTOS.map((n) => new Promise((ok) => {
    tl.load(`assets/escenas/${n}.webp`, (t) => {
      t.anisotropy = anis; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      fotos[n] = { t, b: difusa(t.image), asp: t.image.width / t.image.height }; ok();
    }, undefined, () => ok());
  }));
  const imgs = {};
  const cargaObj = Object.keys(OBJETOS).map((k) => new Promise((ok) => {
    const im = new Image(); im.decoding = 'async'; im.alt = ''; im.draggable = false;
    im.onload = () => { imgs[k] = im; ok(); }; im.onerror = () => ok();
    im.src = `assets/objetos/${k}.webp`;
  }));
  await Promise.all([...cargas, ...cargaObj]);
  if (!FOTOS.every((n) => fotos[n])) { renderer.dispose(); return null; }
  progreso(0.92);

  // ---------- el cuadro de la foto ----------
  const U = {
    tA: { value: null }, tB: { value: null }, bA: { value: null }, bB: { value: null },
    vA: { value: new THREE.Vector4() }, vB: { value: new THREE.Vector4() }, gA: { value: new THREE.Vector2() }, gB: { value: new THREE.Vector2() },
    aA: { value: 0.56 }, aB: { value: 0.56 }, uMix: { value: 0 }, uBlur: { value: 0 }, uT: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
  };
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const escFoto = new THREE.Scene();
  const cuadroFoto = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false }));
  cuadroFoto.frustumCulled = false; escFoto.add(cuadroFoto);
  const camPase = new THREE.Camera();
  const rt = new THREE.WebGLRenderTarget(1, 1, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });

  // ---------- el CN de cristal ----------
  // lo que el cristal refleja: el mismo corredor alrededor (cálido) y, arriba, un cielo de tarde con su sol
  let V = null, camCN = null;
  const DIST = 7.6, FOV = 30;
  try {
    const cielo = cieloTarde(), escEnv = new THREE.Scene();
    escEnv.background = cielo;
    const anillo = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 9, 48, 1, true), new THREE.MeshBasicMaterial({ map: fotos.corredor.t, side: THREE.BackSide, color: new THREE.Color(1.35, 1.28, 1.2) }));
    anillo.position.y = -1.5; escEnv.add(anillo);
    const pm = new THREE.PMREMGenerator(renderer); const entorno = pm.fromScene(escEnv, 0.02).texture; pm.dispose();
    cielo.dispose(); anillo.geometry.dispose(); anillo.material.dispose();
    V = crearVidrio(THREE, renderer, { movil, entorno, ancho: 2.6 });
    camCN = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60); camCN.position.set(0, 0, DIST);
  } catch (e) { console.warn('CN de cristal no disponible', e); V = null; }
  // el tinte del cristal depende del largo recorrido dentro: al achicar el CN se compensa para que conserve su color
  const base = V && { absN: V.U.uAbsN.value.clone(), absC: V.U.uAbsC.value.clone(), grosor: V.U.uGrosorMin.value };
  const ALTO_CN = 500 * 2.6 / 693;   // alto del monograma a escala 1

  // ---------- los objetos que flotan (las imágenes reales, nítidas, sobre la foto) ----------
  const nodos = {};
  Object.entries(imgs).forEach(([k, im]) => {
    const d = document.createElement('div'); d.className = 'objeto'; d.dataset.k = k;
    const s = document.createElement('i'); s.className = 'sombra';
    d.appendChild(im); capa.appendChild(s); capa.appendChild(d);
    nodos[k] = { d, s, vis: 0 };
  });

  // ---------- estado del recorrido ----------
  const N = PARADAS.length;
  const est = { s: 0, sObj: 0, nx: 0, ny: 0, sx: 0, sy: 0, pan: 0, panObj: 0, pausa: false, ultimo: performance.now() };
  const avanza = (n) => { est.sObj = clamp(est.sObj + n, 0, N - 1); est.ultimo = performance.now(); };
  const CONTROLES = 'button,a,input,select,textarea,label,summary,.cabecera,.panel,.avance';
  const desliza = (el, d) => el && (d > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0);
  const onWheel = (e) => {
    if (est.pausa) return;
    const tj = e.target.closest && e.target.closest('.tarjeta,.panel');
    if (tj && desliza(tj, e.deltaY)) return;
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    avanza(clamp(d, -160, 160) * 0.0017);
  };
  let arr = null;
  const onDown = (e) => {
    if (est.pausa || (e.target.closest && e.target.closest(CONTROLES))) return;
    const tj = e.target.closest && e.target.closest('.tarjeta');
    if (tj && (e.pointerType === 'mouse' || tj.scrollHeight > tj.clientHeight + 2)) return;   // el texto se selecciona o se desplaza
    arr = { id: e.pointerId, x: e.clientX, y: e.clientY, tipo: e.pointerType, v: 0, ty: e.clientY, tt: performance.now() };
  };
  const onMove = (e) => {
    est.nx = e.clientX / innerWidth * 2 - 1; est.ny = e.clientY / innerHeight * 2 - 1;
    if (!arr || e.pointerId !== arr.id) return;
    const dx = e.clientX - arr.x, dy = e.clientY - arr.y; arr.x = e.clientX; arr.y = e.clientY;
    est.panObj = clamp(est.panObj - dx / innerWidth * 0.3, -0.1, 0.1);
    if (arr.tipo !== 'mouse') {
      avanza(-dy * 0.0034);
      const now = performance.now(), dt = Math.max(1, now - arr.tt); arr.v = 0.8 * arr.v + 0.2 * (-(e.clientY - arr.ty) / dt); arr.ty = e.clientY; arr.tt = now;
    }
  };
  const onUp = (e) => {
    if (!arr || e.pointerId !== arr.id) return;
    if (arr.tipo !== 'mouse' && Math.abs(arr.v) > 0.3) avanza(clamp(arr.v * 0.6, -0.9, 0.9));
    arr = null;
  };
  const onKey = (e) => {
    if (est.pausa || (e.target.closest && e.target.closest('input,select,textarea,button,a,summary'))) return;
    const k = e.key.toLowerCase();
    if (['arrowdown', 'arrowright', 'pagedown', ' '].includes(k)) { est.sObj = clamp(Math.round(est.sObj) + 1, 0, N - 1); e.preventDefault(); }
    else if (['arrowup', 'arrowleft', 'pageup'].includes(k)) { est.sObj = clamp(Math.round(est.sObj) - 1, 0, N - 1); e.preventDefault(); }
    else if (k === 'home') est.sObj = 0; else if (k === 'end') est.sObj = N - 1; else return;
    est.ultimo = performance.now();
  };
  addEventListener('wheel', onWheel, { passive: false });
  addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  addEventListener('keydown', onKey);

  let W = 1, H = 1, ancho = false;
  const libre = { x: 0, y: 0, xo: 0, yo: 0 };   // dónde termina la tarjeta (suavizado y objetivo)
  function ajusta() {
    W = innerWidth; H = innerHeight; renderer.setSize(W, H, false);
    U.uRes.value.set(W * dpr, H * dpr); rt.setSize(Math.round(W * dpr), Math.round(H * dpr));
    ancho = W > 820;
    if (!libre.xo) { libre.x = libre.xo = Math.max(40, W * 0.05) + 584; libre.y = libre.yo = H * 0.55; }
    if (V) { V.redimensiona(Math.round(W * dpr), Math.round(H * dpr)); camCN.aspect = W / H; camCN.updateProjectionMatrix(); }
  }
  addEventListener('resize', ajusta); ajusta();

  // vista de una parada: tamaño de la foto en pantalla y dónde cae su foco, sin dejar huecos en el área libre
  const vista = (p, extraZ = 0, dPan = 0) => {
    const F = fotos[p.e], asp = F.asp, zoom = p.z + extraZ;
    let dH, g0, g1, x0 = 0, y1 = H;
    if (ancho) { x0 = clamp(libre.x, 0, W * 0.56); dH = H * zoom; g0 = (x0 + W) / 2; g1 = H / 2; }
    else { y1 = clamp(libre.y, H * 0.42, H); dH = Math.max(H, W / asp) * zoom; g0 = W / 2; g1 = Math.max(80, (70 + y1) / 2); }
    const dW = dH * asp, aW = W - x0;
    let fx = p.f[0] + dPan, fy = p.f[1];
    if (p.espejo) fx = 1 - fx;
    fx = dW >= aW ? clamp(fx, (g0 - x0) / dW, 1 - (W - g0) / dW) : clamp(fx, 1 - aW / 2 / dW, aW / 2 / dW);
    fy = clamp(fy, g1 / dH, 1 - (y1 - g1) / dH);
    return { F, fx, fy, dH, dW, g: [g0, g1], espejo: !!p.espejo };
  };
  // punto de la foto (u, v sin reflejar) → pantalla
  const enPantalla = (v, u, vv) => [v.g[0] + ((v.espejo ? 1 - u : u) - v.fx) * v.dW, v.g[1] + (vv - v.fy) * v.dH];
  const pon = (v, k) => {
    U['t' + k].value = v.F.t; U['b' + k].value = v.F.b; U['a' + k].value = v.F.asp;
    U['v' + k].value.set(v.fx, v.fy, v.dH * dpr, v.espejo ? 1 : 0); U['g' + k].value.set(v.g[0] * dpr, v.g[1] * dpr);
  };

  // ---------- cuadro ----------
  const reloj = new THREE.Clock();
  let cuadros = 0;
  function cuadro() {
    const dt = Math.min(0.05, reloj.getDelta()), t = reloj.elapsedTime;
    // al soltar, se asienta en la parada más cercana (la explicación queda completa)
    if (!arr && performance.now() - est.ultimo > 600) est.sObj = lerp(est.sObj, Math.round(est.sObj), 1 - Math.exp(-dt * 3.2));
    est.s = lerp(est.s, est.sObj, 1 - Math.exp(-dt * (reduce ? 9 : 3.2)));
    if (Math.abs(est.s - est.sObj) < 1e-4) est.s = est.sObj;
    est.sx = lerp(est.sx, est.nx, 1 - Math.exp(-dt * 2.5)); est.sy = lerp(est.sy, est.ny, 1 - Math.exp(-dt * 2.5));
    if (!arr) est.panObj *= Math.exp(-dt * 1.2);
    est.pan = lerp(est.pan, est.panObj, 1 - Math.exp(-dt * 6));
    const kl = 1 - Math.exp(-dt * 2.6);
    libre.x = lerp(libre.x, libre.xo, kl); libre.y = lerp(libre.y, libre.yo, kl);

    const i = Math.min(N - 2, Math.floor(est.s)), f = est.s - i, A = PARADAS[i], B = PARADAS[i + 1];
    const misma = A.e === B.e && !!A.espejo === !!B.espejo;
    const vida = reduce ? 0 : Math.sin(t * 0.13) * 0.012;       // la foto respira apenas
    const mira = (reduce ? 0 : -est.sx * 0.008) + est.pan;      // el puntero mueve un poco la mirada
    let vA, vB = null, mezcla = 0, blur = 0;
    if (misma) {
      const e = facil(f);
      vA = vista({ ...A, f: [lerp(A.f[0], B.f[0], e), lerp(A.f[1], B.f[1], e)], z: lerp(A.z, B.z, e) }, vida, mira);
    } else {
      // de una foto a otra: se avanza hacia la primera mientras aparece la segunda, que termina de acercarse
      const e = facil(f);
      vA = vista(A, vida + e * 0.16, mira);
      vB = vista(B, vida - (1 - e) * 0.1, mira);
      mezcla = suave(0.28, 0.72, f); blur = reduce ? 0 : Math.sin(Math.PI * clamp((f - 0.1) / 0.8)) * 0.06;
    }
    pon(vA, 'A'); if (vB) pon(vB, 'B');
    U.uMix.value = mezcla; U.uBlur.value = blur; U.uT.value = t % 100;
    // vista con la que se ve cada parada vecina en este instante
    const vDe = (k) => (k === i ? vA : k === i + 1 ? (vB || vA) : null);

    // objetos: cada uno aparece al acercarse a su parada y se va al dejarla
    const flota = reduce ? 0 : Math.sin(t * 0.9), gira = reduce ? 0 : Math.sin(t * 0.55) * 1.2;
    const visto = {};
    for (let k = Math.max(0, i - 1); k <= Math.min(N - 1, i + 2); k++) {
      const p = PARADAS[k], v = vDe(k); if (!p.obj || !v) continue;
      const w = 1 - suave(0.14, 0.52, Math.abs(est.s - k)); if (w <= 0.001) continue;
      const [x, y] = enPantalla(v, p.obj.u, p.obj.v);
      const h = p.obj.h * v.dH, wd = h * OBJETOS[p.obj.k];
      visto[p.obj.k] = { x, y, h, wd, w, alza: (p.obj.alza ?? 0.05) * v.dH, sombra: p.obj.sombra ?? 0.62, espejo: v.espejo };
    }
    for (const [k, n] of Object.entries(nodos)) {
      const o = visto[k];
      n.vis = lerp(n.vis, o ? o.w : 0, 1 - Math.exp(-dt * 9));
      if (!o || n.vis < 0.01) { if (n.d.style.opacity !== '0') { n.d.style.opacity = 0; n.s.style.opacity = 0; } continue; }
      const sube = (1 - n.vis) * 0.06 * o.h, bob = flota * 0.012 * o.h;
      const base = o.y - o.alza - bob + sube;   // el borde de abajo del objeto
      n.d.style.width = o.wd.toFixed(1) + 'px';
      n.d.style.transform = `translate3d(${(o.x - o.wd / 2).toFixed(1)}px,${(base - o.h).toFixed(1)}px,0) rotate(${gira.toFixed(2)}deg) scale(${(0.97 + 0.03 * n.vis).toFixed(3)})${o.espejo ? ' scaleX(-1)' : ''}`;
      n.d.style.opacity = n.vis.toFixed(3);
      const sw = o.wd * o.sombra * (1 - bob / o.h * 2);
      n.s.style.width = sw.toFixed(1) + 'px'; n.s.style.height = (sw * 0.26).toFixed(1) + 'px';
      n.s.style.transform = `translate3d(${(o.x - sw / 2).toFixed(1)}px,${(o.y - sw * 0.13).toFixed(1)}px,0)`;
      n.s.style.opacity = (n.vis * (0.75 - bob / o.h * 3)).toFixed(3);
    }

    // el CN de cristal en la entrada y en el cierre
    let cnP = null, cnV = null, cnW = 0;
    for (const k of [i, i + 1]) { const p = PARADAS[k], v = vDe(k); if (p && p.cn && v) { const w = 1 - suave(0.22, 0.62, Math.abs(est.s - k)); if (w > cnW) { cnW = w; cnP = p; cnV = v; } } }
    if (V && cnP && cnW > 0.01) {
      const [x, y] = enPantalla(cnV, cnP.cn.u, cnP.cn.v), hp = cnP.cn.h * cnV.dH;
      const altoVista = 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * DIST, anchoVista = altoVista * W / H;
      V.grupo.position.set((x / W - 0.5) * anchoVista, (0.5 - y / H) * altoVista + (reduce ? 0 : Math.sin(t * 0.6) * 0.015), 0);
      const esc = hp / H * altoVista / ALTO_CN * (0.94 + 0.06 * cnW);
      V.grupo.scale.setScalar(esc);
      V.U.uFondoDist.value = 2.2 * esc;   // el fondo queda detrás a la misma escala del CN: la refracción no se exagera
      V.U.uAbsN.value.copy(base.absN).multiplyScalar(1.5 / esc); V.U.uAbsC.value.copy(base.absC).multiplyScalar(1.5 / esc);
      V.U.uGrosorMin.value = base.grosor * esc;
      V.grupo.rotation.set(-0.04 + est.sy * 0.07, (reduce ? 0 : Math.sin(t * 0.3) * 0.2) - est.sx * 0.14, 0);
      renderer.setRenderTarget(rt); renderer.render(escFoto, camPase);
      V.dibuja(camCN, rt.texture, null, { opacidad: cnW, inmersion: 0, t });
    } else { renderer.setRenderTarget(null); renderer.render(escFoto, camPase); }

    // a la interfaz: la parada más cercana, cuánto se ve y adónde llega el hilo
    const k = Math.round(est.s), p = PARADAS[k], w = 1 - suave(0.18, 0.46, Math.abs(est.s - k)), vk = vDe(k) || vA;
    let sx, sy;
    if (p.obj && visto[p.obj.k]) { const o = visto[p.obj.k]; sx = o.x; sy = o.y - o.alza - o.h * 0.5; }
    else if (p.cn) [sx, sy] = enPantalla(vk, p.cn.u, p.cn.v);
    else [sx, sy] = enPantalla(vk, ...(DETALLE[p.id] || p.f));
    const r = alCuadro({ id: p.id, w, sx, sy, enFrente: true, u: est.s / (N - 1), moviendo: Math.abs(est.sObj - est.s) > 0.02 });
    if (r) { if (r.x0 != null) libre.xo = r.x0; if (r.y1 != null) libre.yo = r.y1; }
    if (++cuadros === 3) alListo();
  }
  renderer.setAnimationLoop(cuadro);
  progreso(1);

  return {
    estaciones: PARADAS.map((p, k) => ({ id: p.id, u: k / (N - 1) })),
    irA(id) { const k = PARADAS.findIndex((p) => p.id === id); if (k >= 0) { est.sObj = k; est.ultimo = performance.now(); } },
    avanza,
    pausa(si) { est.pausa = !!si; if (si) renderer.setAnimationLoop(null); else { reloj.getDelta(); renderer.setAnimationLoop(cuadro); } },
  };
}
