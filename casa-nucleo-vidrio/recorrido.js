// ============================================================
// recorrido.js — Casa Núcleo · el recorrido en 3D (al estilo lusion.co), atado al scroll de la página.
//
//   portada   el CN de cristal (vidrio.js) y piezas de juguete de vidrio y oro (piezas.js) con física:
//             el cursor las empuja, chocan entre sí y contra las letras; un clic las sacude.
//   clavado   al bajar, la cámara se mete por la diagonal de la N (inmersion de vidrio.js) y la tinta se vuelve noche.
//   pasillo   "¿Te está pasando?": la cámara cruza una fila de arcos de vidrio con canto de oro sobre tinta vino.
//   claro     de "Ideas que habitan" a las preguntas: la tinta vuelve a ser día y piezas sueltas pasan a los lados.
//   final     "Conversemos": el CN vuelve, tres órbitas de oro se dibujan con el scroll y las piezas giran alrededor.
//
//   arrancaRecorrido({ canvas, movil, reduce, alListo })  →  devuelve { detener() } o null si no hay WebGL.
//   Las secciones que mandan en la cámara se buscan por id: #inicio, #fugas, #cierre. Las de noche llevan .noche.
// ============================================================
import { crearVidrio } from './vidrio.js';
import { cajaRedonda, arcoJuguete, lineaOrbita } from './piezas.js';

const THREE = window.THREE;
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- vidrio fino: refracción en pantalla de la tinta ya dibujada, dispersión leve, fresnel y brillos ----------
const VERT_FINO = /* glsl */`
varying vec3 vVista; varying vec3 vNormV; varying vec3 vMundo;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vVista = mv.xyz; vNormV = normalize(normalMatrix * normal);
  vMundo = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG_FINO = /* glsl */`
#include <common>
#include <cube_uv_reflection_fragment>
uniform sampler2D tFondo; uniform sampler2D envMap; uniform vec2 uRes;
uniform float uIor, uFuerza, uEnv, uOpacidad; uniform vec3 uTinte;
uniform vec3 uLuz1, uColLuz1, uLuz2, uColLuz2;
varying vec3 vVista; varying vec3 vNormV; varying vec3 vMundo;
float ggx(vec3 N, vec3 V, vec3 L, float r){
  vec3 H = normalize(V + L); float a = r * r, a2 = a * a, nh = max(dot(N, H), 0.0);
  float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d) * max(dot(N, L), 0.0);
}
void main(){
  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 V = normalize(vVista), N = normalize(vNormV);
  if (dot(N, V) > 0.0) N = -N;
  float cosT = clamp(dot(-V, N), 0.0, 1.0);
  vec3 T = refract(V, N, 1.0 / uIor);
  vec2 d = (T.xy - V.xy) * uFuerza / max(0.8, -vVista.z) * 3.0;
  d.x *= uRes.y / uRes.x;
  vec3 r = vec3(texture2D(tFondo, clamp(suv + d * 0.9, 0.001, 0.999)).r, texture2D(tFondo, clamp(suv + d, 0.001, 0.999)).g, texture2D(tFondo, clamp(suv + d * 1.12, 0.001, 0.999)).b);
  r *= mix(vec3(1.0), uTinte, 0.3 + 0.55 * (1.0 - cosT));
  r = mix(r, uTinte * 0.22, pow(1.0 - cosT, 2.4) * 0.4);
  vec3 Nw = normalize(inverseTransformDirection(N, viewMatrix));
  vec3 Vw = normalize(vMundo - cameraPosition);
  vec3 env = textureCubeUV(envMap, reflect(Vw, Nw), 0.04).rgb * uEnv;
  float F = 0.04 + 0.96 * pow(1.0 - cosT, 5.0);
  vec3 spec = (uColLuz1 * ggx(Nw, -Vw, normalize(uLuz1), 0.14) + uColLuz2 * ggx(Nw, -Vw, normalize(uLuz2), 0.2)) * (0.2 + 0.8 * F);
  vec3 col = r * (1.0 - F) + env * F + min(spec, vec3(20.0));
  gl_FragColor = vec4(col, uOpacidad);
}`;

// ---------- la tinta: flujo por deformación de dominio, de día (papel) o de noche (vino hondo) ----------
const NR = 12;
const FRAG_TINTA = /* glsl */`
uniform float uT, uAsp, uScroll, uNoche; uniform vec4 uRem[${NR}]; varying vec2 vUv;
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return -1.0 + 2.0 * fract(sin(p) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dot(h2(i), f), dot(h2(i + vec2(1, 0)), f - vec2(1, 0)), u.x), mix(dot(h2(i + vec2(0, 1)), f - vec2(0, 1)), dot(h2(i + vec2(1, 1)), f - vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * ns(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
vec2 gira(vec2 p, vec2 c, float a){ vec2 d = p - c; float s = sin(a), k = cos(a); return c + mat2(k, -s, s, k) * d; }
void main(){
  vec2 p = vec2((vUv.x - 0.5) * uAsp, vUv.y - 0.5);
  for (int i = 0; i < ${NR}; i++) {
    vec4 r = uRem[i]; float edad = uT - r.w; if (edad > 9.0) continue;
    float d = length(p - r.xy), f = exp(-d * d / 0.03) * exp(-edad * 0.42) * r.z;
    p = gira(p, r.xy, f * 3.2 * (0.6 + 0.4 * sin(edad * 0.6)));
  }
  p.y -= uScroll;
  float t = uT * 0.045;
  vec2 q = vec2(fbm(p * 1.6 + vec2(0.0, t)), fbm(p * 1.6 + vec2(5.2, 1.3 - t)));
  vec2 r = vec2(fbm(p * 1.9 + 3.4 * q + vec2(1.7 + t * 1.3, 9.2)), fbm(p * 1.9 + 3.4 * q + vec2(8.3, 2.8 - t)));
  float v = fbm(p * 1.4 + 3.0 * r);
  vec3 papel = mix(vec3(0.953, 0.937, 0.902), vec3(0.085, 0.018, 0.045), uNoche);
  vec3 olivo = mix(vec3(0.76, 0.80, 0.62), vec3(0.20, 0.23, 0.11), uNoche);
  vec3 vino  = mix(vec3(0.84, 0.68, 0.75), vec3(0.34, 0.05, 0.19), uNoche);
  vec3 hondo = mix(vec3(0.64, 0.44, 0.54), vec3(0.60, 0.12, 0.34), uNoche);
  float mo = smoothstep(0.08, 0.34, v) * smoothstep(0.1, 0.5, r.x + 0.25);
  float mv = smoothstep(0.06, 0.32, -v) * smoothstep(0.0, 0.45, q.y + 0.2);
  float veta = 1.0 - smoothstep(0.0, 0.018, abs(fract(v * 7.0 + r.y * 2.0) - 0.5) - 0.47);
  vec3 c = papel;
  c = mix(c, olivo, mo * 0.85);
  c = mix(c, vino, mv * 0.8);
  c = mix(c, hondo, mv * smoothstep(0.25, 0.45, -v) * 0.5);
  c = mix(c, c * mix(0.93, 1.5, uNoche), veta * (mo + mv) * 0.6);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
  gl_FragColor = vec4(c, 1.0);
}`;

// ---------- choque contra el CN: cápsulas en coordenadas del grupo (px del monograma → metros) ----------
// El grupo del CN coloca el monograma con su centro visual en el origen: local(x, y) = ((x - 346.5)·k, (276 - y)·k).
const C_PERFIL = [[300, 186, 12], [280, 188, 7], [260, 195, 11], [240, 196, 27], [220, 188, 46], [200, 178, 55], [180, 170, 54],
  [160, 166, 47], [140, 168, 32], [120, 175, 24], [100, 187, 10], [80, 193, 6], [60, 194, 18], [40, 182, 36]];
function capsulasCN(ancho) {
  const k = ancho / 693, L = (x, y) => [(x - 346.5) * k, (276 - y) * k], sal = [];
  const pts = C_PERFIL.map(([a, r, g]) => { const rad = a * Math.PI / 180; return { p: L(218 + r * Math.cos(rad), 231 - r * Math.sin(rad)), g }; });
  for (let i = 0; i < pts.length - 1; i++) sal.push({ a: pts[i].p, b: pts[i + 1].p, r: (Math.max(pts[i].g, pts[i + 1].g) * 0.54 + 6) * k });
  sal.push({ a: L(262, 206), b: L(262, 520), r: 14 * k });
  sal.push({ a: L(513, 206), b: L(513, 500), r: 14 * k });
  sal.push({ a: L(287, 204), b: L(494, 500), r: 31 * k });
  sal.push({ a: L(220, 204), b: L(300, 204), r: 9 * k });
  sal.push({ a: L(480, 205), b: L(546, 205), r: 9 * k });
  sal.push({ a: L(228, 519), b: L(298, 519), r: 9 * k });
  return sal;
}

export function arrancaRecorrido({ canvas, movil = false, reduce = false, alListo = () => {} } = {}) {
  if (!THREE) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !movil, powerPreference: 'high-performance' }); } catch (e) { return null; }
  renderer.setClearColor(0xF3EFE6, 1);
  const dpr = Math.min(movil ? 1.5 : 2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);

  // ---------- entorno: estudio tibio pintado → PMREM ----------
  const lz = document.createElement('canvas'); lz.width = 1024; lz.height = 512;
  { const g = lz.getContext('2d'), W = lz.width, H = lz.height, gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#F7F1E8'); gr.addColorStop(0.35, '#EBE0D3'); gr.addColorStop(0.49, '#D9C6B4'); gr.addColorStop(0.53, '#5A1A30'); gr.addColorStop(1, '#2A0712');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const caja = (x, y, w, h, col, a) => { for (let i = 6; i >= 0; i--) { const q = i / 6; g.globalAlpha = a * (1 - q) * 0.45 + (i ? 0 : a * 0.55); g.fillStyle = col; g.fillRect(x - w / 2 - q * 18, y - h / 2 - q * 12, w + q * 36, h + q * 24); } g.globalAlpha = 1; };
    caja(W * 0.75, H * 0.2, 220, 80, '#FFFFFF', 1); caja(W * 0.9, H * 0.32, 50, 120, '#FFFBF4', 0.95);
    caja(W * 0.58, H * 0.3, 44, 140, '#FFFBF4', 0.85); caja(W * 0.25, H * 0.24, 160, 60, '#FFFDF8', 0.8);
    caja(W * 0.68, H * 0.45, 260, 14, '#F0D7AE', 0.9); caja(W * 0.4, H * 0.42, 120, 10, '#F7C6D1', 0.6); }
  const eq = new THREE.CanvasTexture(lz); eq.mapping = THREE.EquirectangularReflectionMapping; eq.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer); const entorno = pm.fromEquirectangular(eq).texture; pm.dispose(); eq.dispose();

  // ---------- tinta ----------
  const uT = { uT: { value: 0 }, uAsp: { value: 1 }, uScroll: { value: 0 }, uNoche: { value: 0 }, uRem: { value: Array.from({ length: NR }, () => new THREE.Vector4(0, 0, 0, -99)) } };
  const VERT_PASE = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const pase = (mat) => { const s = new THREE.Scene(), m = new THREE.Mesh(tri, mat); m.frustumCulled = false; s.add(m); return s; };
  const escTinta = pase(new THREE.ShaderMaterial({ uniforms: uT, vertexShader: VERT_PASE, fragmentShader: FRAG_TINTA, depthTest: false, depthWrite: false, toneMapped: false }));
  const rtTinta = new THREE.WebGLRenderTarget(1, 1, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const escCopia = pase(new THREE.ShaderMaterial({ uniforms: { t: { value: rtTinta.texture } }, vertexShader: VERT_PASE, depthTest: false, depthWrite: false, toneMapped: false,
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }' }));
  const camPase = new THREE.Camera();

  // ---------- el CN de cristal ----------
  const ANCHO = 2.6;
  const V = crearVidrio(THREE, renderer, { movil, entorno, ancho: ANCHO });
  const CAPS = capsulasCN(ANCHO);

  // ---------- materiales de las piezas ----------
  const img = entorno.image || {}, altoEnv = img.height || 1024, maxMip = Math.log2(altoEnv) - 2;
  const defEnv = { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(Math.pow(2, maxMip), 7 * 16))).toFixed(8), CUBEUV_TEXEL_HEIGHT: (1 / altoEnv).toFixed(8), CUBEUV_MAX_MIP: maxMip.toFixed(1) };
  const comun = { tFondo: { value: rtTinta.texture }, envMap: { value: entorno }, uRes: { value: new THREE.Vector2(1, 1) },
    uLuz1: V.U.uLuz1, uColLuz1: V.U.uColLuz1, uLuz2: V.U.uLuz2, uColLuz2: V.U.uColLuz2 };
  const materiales = [];
  const matFino = (tinte, { fuerza = 1, ior = 1.45, env = 1 } = {}) => {
    const m = new THREE.ShaderMaterial({ vertexShader: VERT_FINO, fragmentShader: FRAG_FINO, defines: defEnv, toneMapped: false, transparent: true,
      uniforms: { ...comun, uTinte: { value: new THREE.Color(tinte) }, uFuerza: { value: fuerza }, uIor: { value: ior }, uEnv: { value: env }, uOpacidad: { value: 1 } } });
    materiales.push(m); return m;
  };
  const TINTES = { neutro: 0xF3EEE6, olivo: 0xC9D6A0, vino: 0xF2B9CF };
  const matTinte = { neutro: matFino(TINTES.neutro), olivo: matFino(TINTES.olivo), vino: matFino(TINTES.vino) };
  const matOro = new THREE.MeshStandardMaterial({ color: 0xE2C9A0, metalness: 1, roughness: 0.26, envMap: entorno, envMapIntensity: 1.25 });
  materiales.push(matOro);

  const escena = new THREE.Scene();
  const geoCaja = cajaRedonda(0.14, movil ? 3 : 5), geoArco = arcoJuguete(), geoEsfera = new THREE.SphereGeometry(0.5, movil ? 28 : 48, movil ? 18 : 32);
  const geoAro = new THREE.TorusGeometry(0.5, 0.009, 8, 96), geoToro = new THREE.TorusGeometry(0.36, 0.1, 24, 72);
  function pieza(tipo, tinte) {
    const g = new THREE.Group(), m = matTinte[tinte] || matTinte.neutro;
    if (tipo === 'caja') { g.add(new THREE.Mesh(geoCaja.caras, m), new THREE.Mesh(geoCaja.cantos, matOro)); }
    else if (tipo === 'arco') { g.add(new THREE.Mesh(geoArco.caras, m), new THREE.Mesh(geoArco.cantos, matOro)); }
    else if (tipo === 'esfera') { g.add(new THREE.Mesh(geoEsfera, m)); const a = new THREE.Mesh(geoAro, matOro); a.rotation.x = Math.PI / 2.4; g.add(a); }
    else { g.add(new THREE.Mesh(geoToro, matOro)); }
    g.traverse((o) => { if (o.isMesh) o.renderOrder = 2; });
    return g;
  }

  // ---------- juguetes con física (portada y final) ----------
  const DEF = [
    ['caja', 'vino', 0.62, [-1.6, 0.95, 0.5]], ['esfera', 'neutro', 0.58, [1.6, 1.0, -0.2]], ['arco', 'olivo', 0.78, [1.7, -0.85, 0.45]],
    ['caja', 'neutro', 0.44, [-1.5, -1.0, -0.1]], ['toro', 'oro', 0.5, [0.25, 1.55, -0.5]], ['esfera', 'olivo', 0.38, [-0.2, -1.55, 0.7]],
    ['arco', 'vino', 0.52, [2.05, 0.15, 0.9]], ['esfera', 'vino', 0.3, [-1.95, 0.05, 1.0]],
  ].slice(0, movil ? 5 : 8);
  const radio = { caja: 0.66, esfera: 0.5, arco: 0.62, toro: 0.5 };
  const cuerpos = DEF.map(([tipo, tinte, e, off], i) => {
    const g = pieza(tipo, tinte); g.scale.setScalar(e); escena.add(g);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 1.3, i * 0.7, i * 0.4));
    return { g, e, r: radio[tipo] * e, off: new THREE.Vector3(...off), pos: new THREE.Vector3(), vel: new THREE.Vector3(), casa: new THREE.Vector3(),
      q, w: new THREE.Vector3((i % 3 - 1) * 0.3, 0.35 + (i % 2) * 0.2, 0.1), i };
  });

  // ---------- pasillo de arcos (noche) ----------
  const pasillo = new THREE.Group(); escena.add(pasillo);
  // oro algo más hondo en el pasillo: el texto blanco de la sección se sigue leyendo encima
  const matOroPasillo = new THREE.MeshStandardMaterial({ color: 0xB89567, metalness: 1, roughness: 0.32, envMap: entorno, envMapIntensity: 0.85 });
  materiales.push(matOroPasillo);
  const NARCOS = movil ? 7 : 9, PASO_ARCO = 4.2;
  for (let i = 0; i < NARCOS; i++) {
    const g = new THREE.Group(), tinte = ['vino', 'neutro', 'olivo'][i % 3];
    const c = new THREE.Mesh(geoArco.caras, matFino(TINTES[tinte], { fuerza: 0.9, env: 1.5 })), o = new THREE.Mesh(geoArco.cantos, matOroPasillo);
    g.add(c, o); g.scale.set(4.2, 6.2, 0.55);
    g.position.set(0, 0.95, -5.5 - i * PASO_ARCO);
    g.rotation.y = (i % 2 ? 1 : -1) * 0.06;
    c.renderOrder = o.renderOrder = 1;
    pasillo.add(g);
  }
  // estrellas de oro sueltas en el pasillo (cajitas finas que brillan)
  const estrellas = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.06, 0), matOro, movil ? 30 : 60);
  { const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let semilla = 7; const az = () => (semilla = semilla * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < estrellas.count; i++) {
      const a = az() * Math.PI * 2, rr = 2.6 + az() * 3.5;
      p.set(Math.cos(a) * rr, 0.9 + Math.sin(a) * rr * 0.8, -3 - az() * (NARCOS * PASO_ARCO + 4));
      q.setFromEuler(new THREE.Euler(az() * 3, az() * 3, az() * 3)); s.set(1, 1 + az() * 2.5, 1).multiplyScalar(0.6 + az() * 0.9);
      estrellas.setMatrixAt(i, m4.compose(p, q, s));
    } }
  pasillo.add(estrellas);

  // ---------- piezas sueltas que pasan a los lados en el tramo claro ----------
  const sueltas = new THREE.Group(); escena.add(sueltas);
  const LISTA_S = [['esfera', 'neutro'], ['caja', 'olivo'], ['arco', 'vino'], ['esfera', 'vino'], ['caja', 'neutro'], ['toro', 'oro'], ['esfera', 'olivo'], ['arco', 'neutro']].slice(0, movil ? 5 : 8);
  const sueltasD = LISTA_S.map(([t, c], i) => { const g = pieza(t, c); sueltas.add(g); return { g, i, lado: i % 2 ? 1 : -1, e: 0.5 + (i % 3) * 0.18 }; });

  // ---------- órbitas de oro del final ----------
  const orbitas = new THREE.Group(); escena.add(orbitas);
  let totalIdx = 0;
  const orbs = [[0, 0.32, 0], [0.5, -0.2, 0.9], [-0.35, 0.6, -0.4]].map(([x, y, z], i) => {
    const geo = lineaOrbita(0.006, 320, 6); totalIdx = geo.index.count;   // una geometría por órbita: cada una se dibuja a su paso
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xD9B77E, transparent: true, opacity: 0.9 }));
    m.rotation.set(Math.PI / 2 + x, y, z); m.scale.setScalar(1.55 + i * 0.28); orbitas.add(m); return m;
  });

  // ---------- cámara y medidas de la página ----------
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 140);
  const DIST = 7.6, H0 = new THREE.Vector3(0, 0, DIST);
  const med = { vh: 1, vw: 1, finDive: 1, finPasillo: 2, finClaro: 3, finFinal: 4, nochas: [] };
  let altoVista = 1, anchoVista = 1, sHero = 1, sFin = 1, vertical = false;
  const baseHero = new THREE.Vector3(), Dn = new THREE.Vector3(), FZ = { z: -78 }, baseFin = new THREE.Vector3();

  function mide() {
    const vh = innerHeight, y = scrollY, top = (el) => el ? el.getBoundingClientRect().top + y : 0;
    const fugas = document.getElementById('fugas'), cierre = document.getElementById('cierre');
    med.vh = vh; med.vw = innerWidth;
    med.finDive = vh * 0.92;
    med.finPasillo = fugas ? Math.max(med.finDive + vh, top(fugas) + fugas.offsetHeight - vh * 0.55) : med.finDive + vh * 2;
    med.iniFinal = cierre ? top(cierre) - vh * 0.6 : med.finPasillo + vh * 6;
    med.finFinal = cierre ? top(cierre) + Math.max(vh * 0.2, cierre.offsetHeight * 0.42) : med.iniFinal + vh;
    med.nochas = [...document.querySelectorAll('.noche')].map((el) => [top(el), top(el) + el.offsetHeight]);
  }
  function ajusta() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    const wd = Math.round(w * dpr), hd = Math.round(h * dpr), ef = movil ? 0.5 : 0.75;
    rtTinta.setSize(Math.round(wd * ef), Math.round(hd * ef)); V.redimensiona(wd, hd); comun.uRes.value.set(wd, hd);
    cam.aspect = w / h; cam.updateProjectionMatrix(); uT.uAsp.value = w / h;
    altoVista = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * DIST; anchoVista = altoVista * cam.aspect;
    vertical = w <= 820;
    if (vertical) { sHero = Math.min(0.95, anchoVista * 0.62 / 2.6, altoVista * 0.3 / 2.0); baseHero.set(0, altoVista * 0.25, 0); }
    else { sHero = Math.min(1.2, anchoVista * 0.36 / 2.6, altoVista * 0.55 / 2.0); baseHero.set(anchoVista * 0.24, 0, 0); }
    sFin = vertical ? Math.min(0.85, anchoVista * 0.5 / 2.6) : Math.min(1.0, altoVista * 0.42 / 2.0);
    baseFin.set(0, altoVista * (vertical ? 0.2 : 0.13), FZ.z);
    // punto de la diagonal de la N con el CN quieto (por ahí entra la cámara)
    V.grupo.position.copy(baseHero); V.grupo.scale.setScalar(sHero); V.grupo.quaternion.set(0, 0, 0, 1); V.grupo.updateMatrixWorld(true);
    Dn.copy(V.diagonal).applyMatrix4(V.grupo.matrixWorld);
    pasillo.position.set(Dn.x, Dn.y, Dn.z - 1.2);
    mide();
  }

  // ---------- puntero ----------
  const pun = { nx: 0, ny: 0, sx: 0, sy: 0, ux: null, uy: null, activo: false };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), pAnt = new THREE.Vector3(), pAct = new THREE.Vector3(), vPun = new THREE.Vector3();
  let iRem = 0, tAhora = 0, tUlt = -1;
  function mueve(cx, cy) {
    pun.nx = cx / innerWidth * 2 - 1; pun.ny = cy / innerHeight * 2 - 1; pun.activo = true;
    const ux = cx / innerWidth, uy = 1 - cy / innerHeight;
    if (pun.ux !== null) {
      const v = Math.hypot(ux - pun.ux, uy - pun.uy);
      if (v > 0.012 && tAhora - tUlt > 0.08) {
        const asp = innerWidth / innerHeight, sgn = ((ux - pun.ux) * (uy - 0.5) - (uy - pun.uy) * (ux - 0.5)) > 0 ? 1 : -1;
        uT.uRem.value[iRem].set((ux - 0.5) * asp, uy - 0.5, sgn * Math.min(1, v * 9), tAhora); iRem = (iRem + 1) % NR; tUlt = tAhora;
      }
    }
    pun.ux = ux; pun.uy = uy;
  }
  const onMove = (e) => mueve(e.clientX, e.clientY);
  const onTouch = (e) => { const t = e.touches[0]; if (t) mueve(t.clientX, t.clientY); };
  let sacudida = 0;
  const onDown = (e) => { if (e.target.closest && e.target.closest('a,button,input,select,textarea,label,summary')) return; mueve(e.clientX, e.clientY); sacudida = 1; };
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('touchmove', onTouch, { passive: true });
  addEventListener('pointerdown', onDown, { passive: true });
  addEventListener('resize', ajusta);
  const ro = new ResizeObserver(() => mide()); ro.observe(document.body);

  // ---------- física de los juguetes ----------
  const inv = new THREE.Matrix4(), L = new THREE.Vector3(), tmp = new THREE.Vector3(), n = new THREE.Vector3(), cq = new THREE.Quaternion();
  let modo = 'portada';
  function casas(t, centro, s, final) {
    cuerpos.forEach((b, i) => {
      if (!final) b.casa.copy(b.off).multiplyScalar(s).add(centro);
      else {
        const a = i / cuerpos.length * Math.PI * 2 + t * 0.22, R = (2.25 + (i % 3) * 0.35) * s;
        b.casa.set(centro.x + Math.cos(a) * R, centro.y + Math.sin(a) * R * 0.34, centro.z + Math.sin(a) * R * 0.85);
      }
    });
  }
  function choqueCN(b) {
    const s = V.grupo.scale.x;
    L.copy(b.pos).applyMatrix4(inv);
    const rl = b.r / s;
    let mejor = null, dm = Infinity;
    for (const c of CAPS) {
      const ax = c.a[0], ay = c.a[1], bx = c.b[0] - ax, by = c.b[1] - ay, l2 = bx * bx + by * by;
      const t = clamp(((L.x - ax) * bx + (L.y - ay) * by) / l2);
      const dx = L.x - (ax + bx * t), dy = L.y - (ay + by * t), dxy = Math.hypot(dx, dy) - c.r;
      const dz = Math.abs(L.z) - 0.19;
      const d = Math.hypot(Math.max(dxy, 0), Math.max(dz, 0)) + Math.min(Math.max(dxy, dz), 0);
      if (d < dm) { dm = d; mejor = { dx, dy, dxy, dz, c }; }
    }
    if (!mejor || dm >= rl) return;
    const { dx, dy, dxy, dz } = mejor, lxy = Math.hypot(dx, dy) || 1;
    if (dz > dxy) n.set(0, 0, Math.sign(L.z) || 1); else n.set(dx / lxy, dy / lxy, 0);
    if (dxy > 0 && dz > 0) { const nx = dxy * dx / lxy, ny = dxy * dy / lxy, nz = dz * Math.sign(L.z); n.set(nx, ny, nz).normalize(); }
    L.addScaledVector(n, rl - dm);
    b.pos.copy(L).applyMatrix4(V.grupo.matrixWorld);
    n.transformDirection(V.grupo.matrixWorld);
    const vn = b.vel.dot(n); if (vn < 0) b.vel.addScaledVector(n, -1.6 * vn);
    b.w.add(tmp.crossVectors(n, b.vel).multiplyScalar(0.4));
  }
  function fisica(dt, conCN) {
    V.grupo.updateMatrixWorld(true); inv.copy(V.grupo.matrixWorld).invert();
    ray.setFromCamera(ndc.set(pun.sx, -pun.sy), cam);
    const sp = V.grupo.scale.x, Rp = 0.75 * sp;
    for (const b of cuerpos) {
      tmp.subVectors(b.casa, b.pos); b.vel.addScaledVector(tmp, 7.5 * dt);
      if (pun.activo) {
        const o = ray.ray.origin, d = ray.ray.direction, tt = Math.max(0, tmp.subVectors(b.pos, o).dot(d));
        tmp.copy(o).addScaledVector(d, tt); n.subVectors(b.pos, tmp); const dist = n.length(), lim = Rp + b.r;
        if (dist < lim) {
          if (dist < 1e-4) n.set(0, 1, 0); else n.multiplyScalar(1 / dist);
          const f = (lim - dist) / lim;
          b.vel.addScaledVector(n, f * 26 * dt * 4).addScaledVector(vPun, f * 0.35);
          b.w.add(tmp.crossVectors(n, vPun).multiplyScalar(f * 0.8));
        }
        if (sacudida > 0) { const dd = b.pos.distanceTo(pAct); if (dd < 3.2 * sp) { n.subVectors(b.pos, pAct).normalize(); b.vel.addScaledVector(n, (1 - dd / (3.2 * sp)) * 9 * sacudida); b.w.addScalar(1.5 * sacudida); } }
      }
      b.vel.multiplyScalar(Math.exp(-2.6 * dt));
      b.pos.addScaledVector(b.vel, dt);
    }
    sacudida = 0;
    for (let i = 0; i < cuerpos.length; i++) for (let j = i + 1; j < cuerpos.length; j++) {
      const a = cuerpos[i], b = cuerpos[j]; n.subVectors(b.pos, a.pos); const d = n.length(), lim = a.r + b.r;
      if (d < lim && d > 1e-5) {
        n.multiplyScalar(1 / d); const em = (lim - d) / 2; a.pos.addScaledVector(n, -em); b.pos.addScaledVector(n, em);
        const vr = tmp.subVectors(b.vel, a.vel).dot(n); if (vr < 0) { a.vel.addScaledVector(n, vr * 0.8); b.vel.addScaledVector(n, -vr * 0.8); }
      }
    }
    if (conCN) for (const b of cuerpos) choqueCN(b);
    for (const b of cuerpos) {
      b.w.multiplyScalar(Math.exp(-1.2 * dt));
      const wl = b.w.length() + 0.25;
      cq.setFromAxisAngle(tmp.copy(b.w).add(n.set(0.05, 0.2, 0)).normalize(), wl * dt); b.q.premultiply(cq).normalize();
      b.g.position.copy(b.pos); b.g.quaternion.copy(b.q); b.g.scale.setScalar(b.e * (modo === 'final' ? 0.62 : 1));
    }
  }

  // ---------- poses de la cámara a lo largo de la página ----------
  const P = new THREE.Vector3(), T = new THREE.Vector3(), C0 = new THREE.Vector3(), C1 = new THREE.Vector3(), K1 = new THREE.Vector3(), F1 = new THREE.Vector3();
  const LP = (NARCOS * PASO_ARCO + 2);
  let salida = 0;   // 0..1: cuánto se fue el CN del final al seguir bajando hacia el contacto
  function pose(sy, t) {
    C0.set(Dn.x, Dn.y, Dn.z - 1.2); C1.set(Dn.x, Dn.y, Dn.z - 1.2 - LP);
    K1.set(0, 0, FZ.z + 15); F1.set(0, 0, FZ.z + DIST);
    let tramo, k = 0, inm = 0; salida = 0;
    if (reduce) { P.copy(H0); T.set(0, 0, 0); return { tramo: sy < med.finDive ? 'portada' : (sy < med.iniFinal ? 'claro' : 'final'), k: clamp(sy / med.finDive), inm: 0 }; }
    if (sy < med.finDive) {
      tramo = 'portada'; k = clamp(sy / med.finDive);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const a = suave(0, 0.72, e);   // se alinea con la diagonal antes de llegar a ella
      P.set(lerp(H0.x, C0.x, a), lerp(H0.y, C0.y, a), lerp(H0.z, C0.z, e)); T.set(0, 0, 0).lerp(tmp.set(Dn.x, Dn.y, Dn.z - 12), suave(0.05, 0.6, k));
      inm = 1 - suave(0, 1.1, Math.abs(P.z - Dn.z));
    } else if (sy < med.finPasillo) {
      tramo = 'pasillo'; k = clamp((sy - med.finDive) / (med.finPasillo - med.finDive));
      P.lerpVectors(C0, C1, k); P.x += Math.sin(k * 6.0) * 0.35; P.y += Math.cos(k * 4.0) * 0.15;
      T.copy(P).add(tmp.set(pun.sx * 0.6, -pun.sy * 0.3, -10));
      inm = 1 - suave(0, 0.08, k);
    } else if (sy < med.iniFinal) {
      tramo = 'claro'; k = clamp((sy - med.finPasillo) / (med.iniFinal - med.finPasillo));
      const e = suave(0, 1, k); P.lerpVectors(C1, K1, e); T.copy(P).add(tmp.set(pun.sx * 0.4, -pun.sy * 0.2, -10));
    } else {
      tramo = 'final'; k = clamp((sy - med.iniFinal) / (med.finFinal - med.iniFinal));
      const e = 1 - Math.pow(1 - k, 3); P.lerpVectors(K1, F1, e);
      T.lerpVectors(tmp.copy(K1).add(n.set(0, 0, -10)), n.set(0, 0, FZ.z), suave(0, 0.6, k));
      // pasado el cierre, el CN sube con la página (como si estuviera en ella) y deja el contacto libre
      const mas = Math.max(0, (sy - med.finFinal) / med.vh);
      P.y -= mas * altoVista; T.y -= mas * altoVista;
      salida = suave(0.35, 0.9, mas);
    }
    return { tramo, k, inm };
  }

  // ---------- noche: la tinta se oscurece en las secciones .noche y al cruzar la N ----------
  let noche = 0;
  function nocheObjetivo(sy, est) {
    const vh = med.vh, centro = sy + vh / 2; let o = 0;
    for (const [a, b] of med.nochas) o = Math.max(o, suave(a - vh * 0.1, a + vh * 0.25, centro) * (1 - suave(b - vh * 0.25, b + vh * 0.1, centro)));
    if (est.tramo === 'portada') o = Math.max(o, suave(0.55, 0.95, est.k));
    if (est.tramo === 'pasillo') o = Math.max(o, 1 - suave(0.88, 1, est.k));
    return o;
  }

  // ---------- cuadro ----------
  const reloj = new THREE.Clock(), eu = new THREE.Euler(), q = new THREE.Quaternion();
  let listo = false, cuadros = 0;
  ajusta();
  cuerpos.forEach((b) => { b.casa.copy(b.off).multiplyScalar(sHero).add(baseHero); b.pos.copy(b.casa); });
  V.grupo.quaternion.setFromEuler(new THREE.Euler(-0.08, -0.32, 0.03));

  function cuadro() {
    const dtR = Math.min(0.05, reloj.getDelta()), t = reduce ? 4 : reloj.elapsedTime;
    tAhora = t; uT.uT.value = reduce ? 20 : t; V.U.uT.value = t;
    const sy = scrollY;
    pun.sx += (pun.nx - pun.sx) * 0.08; pun.sy += (pun.ny - pun.sy) * 0.08;
    const est = pose(sy, t);
    cam.position.copy(P); cam.lookAt(T); cam.updateMatrixWorld();
    // puntero en el plano de las piezas (para su velocidad)
    ray.setFromCamera(ndc.set(pun.sx, -pun.sy), cam);
    const zPlano = est.tramo === 'final' ? FZ.z : 0;
    const dz = ray.ray.direction.z; if (Math.abs(dz) > 1e-4) { const tt = (zPlano - ray.ray.origin.z) / dz; pAct.copy(ray.ray.origin).addScaledVector(ray.ray.direction, tt); }
    vPun.subVectors(pAct, pAnt).multiplyScalar(1 / Math.max(dtR, 1 / 120)).clampLength(0, 12); pAnt.copy(pAct);

    noche = lerp(noche, nocheObjetivo(sy, est), 1 - Math.exp(-dtR * 5)); uT.uNoche.value = noche;
    uT.uScroll.value = sy / med.vh * 0.12;
    renderer.setClearColor(noche > 0.5 ? 0x160409 : 0xF3EFE6, 1);

    // el CN: en la portada (hasta cruzarlo) y en el final
    const enPortada = est.tramo === 'portada' && P.z > Dn.z - 0.6, enFinal = !reduce && est.tramo === 'final';
    let opCN = 0, conCN = false;
    if (enPortada) {
      const quieto = suave(0.15, 0.6, est.k), fl = reduce ? 0 : Math.sin(t * 0.6) * 0.05 * (1 - quieto);
      V.grupo.position.set(baseHero.x, baseHero.y + fl, 0); V.grupo.scale.setScalar(sHero);
      eu.set((-0.08 + pun.sy * 0.22 + (reduce ? 0 : Math.sin(t * 0.4) * 0.04)) * (1 - quieto), (-0.32 + pun.sx * 0.45 + (reduce ? 0 : Math.sin(t * 0.27) * 0.1)) * (1 - quieto), 0.03 * (1 - quieto));
      q.setFromEuler(eu); V.grupo.quaternion.slerp(q, quieto > 0 ? 0.25 : 0.08);
      opCN = reduce ? 1 - est.k * est.k : 1; conCN = true;
    } else if (enFinal) {
      const kf = est.tramo === 'final' ? est.k : 0;
      V.grupo.position.copy(baseFin); V.grupo.position.y += reduce ? 0 : Math.sin(t * 0.6) * 0.05; V.grupo.scale.setScalar(sFin);
      eu.set(-0.05 + pun.sy * 0.2, (reduce ? 0 : Math.sin(t * 0.3) * 0.25) + pun.sx * 0.4, 0); q.setFromEuler(eu); V.grupo.quaternion.slerp(q, 0.06);
      opCN = suave(0, 0.35, kf) * (1 - salida); conCN = opCN > 0.5;
    }

    // juguetes: portada o final (cambian de casa sin verse, a mitad del tramo claro)
    const nuevoModo = !reduce && (est.tramo === 'final' || (est.tramo === 'claro' && est.k > 0.5)) ? 'final' : 'portada';
    if (nuevoModo !== modo) { modo = nuevoModo; casas(t, modo === 'final' ? baseFin : baseHero, modo === 'final' ? sFin : sHero, modo === 'final'); cuerpos.forEach((b) => { b.pos.copy(b.casa); b.vel.set(0, 0, 0); }); }
    casas(t, modo === 'final' ? baseFin : baseHero, modo === 'final' ? sFin : sHero, modo === 'final');
    const verJuguetes = (modo === 'portada' && est.tramo === 'portada' && opCN > 0.02) || (modo === 'final' && est.tramo === 'final' && opCN > 0.02);
    cuerpos.forEach((b) => { b.g.visible = verJuguetes; });
    if (verJuguetes && !reduce) { const pasos = 2; for (let i = 0; i < pasos; i++) fisica(dtR / pasos, conCN); }
    else if (verJuguetes) { V.grupo.updateMatrixWorld(true); cuerpos.forEach((b) => { b.pos.copy(b.casa); b.g.position.copy(b.pos); b.g.quaternion.copy(b.q); }); }

    // pasillo, sueltas y órbitas
    pasillo.visible = !reduce && (est.tramo === 'pasillo' || (est.tramo === 'portada' && est.k > 0.6) || (est.tramo === 'claro' && est.k < 0.12));
    pasillo.children.forEach((g, i) => { if (g.isGroup) g.rotation.z = Math.sin(t * 0.3 + i) * 0.015; });
    sueltas.visible = !reduce && est.tramo === 'claro';
    if (sueltas.visible) {
      sueltasD.forEach((s) => {
        const z = lerp(C1.z - 4, K1.z - 2, (s.i + 0.5) / sueltasD.length);
        const xm = (anchoVista * 0.5) * (0.78 + (s.i % 3) * 0.12);
        s.g.position.set(s.lado * xm + P.x * 0, lerp(C1.y, K1.y, 0.5) + Math.sin(t * 0.5 + s.i) * 0.25 + ((s.i % 4) - 1.5) * 0.6, z);
        s.g.rotation.set(t * 0.2 + s.i, t * 0.27 + s.i * 2, 0); s.g.scale.setScalar(s.e);
      });
    }
    orbitas.visible = enFinal && opCN > 0.05;
    if (orbitas.visible) {
      orbitas.position.copy(V.grupo.position); orbitas.scale.setScalar(sFin);
      const dib = suave(0.15, 0.95, est.tramo === 'final' ? est.k : 0);
      orbs.forEach((o, i) => { o.geometry.setDrawRange(0, Math.floor(totalIdx * clamp(dib * 1.15 - i * 0.08) / 6) * 6); o.rotation.y += reduce ? 0 : 0.002 * (i + 1); o.material.opacity = 0.9 * opCN; });
    }

    // dibujo: tinta → (CN de cristal) → piezas
    renderer.setRenderTarget(rtTinta); renderer.render(escTinta, camPase);
    if (opCN > 0.004) V.dibuja(cam, rtTinta.texture, null, { opacidad: opCN, inmersion: reduce ? 0 : est.inm, t });
    else { renderer.setRenderTarget(null); renderer.render(escCopia, camPase); }
    renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(escena, cam); renderer.autoClear = true;

    if (!listo && ++cuadros > 2) { listo = true; alListo(); }
  }
  renderer.setAnimationLoop(cuadro);
  return {
    detener() {
      renderer.setAnimationLoop(null); ro.disconnect();
      removeEventListener('pointermove', onMove); removeEventListener('touchmove', onTouch); removeEventListener('pointerdown', onDown); removeEventListener('resize', ajusta);
    },
    mide,
  };
}
