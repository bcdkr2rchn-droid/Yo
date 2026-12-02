// ============================================================
// casa.js — Casa Núcleo · la casa navegable (ordenador). Primera escena: entrada → galería → Diagnóstico.
//
// Un solo canvas WebGL y un solo espacio 3D continuo:
//   · plano posterior: cada arco del muro abre a una fotografía de la casa reconstruida en profundidad
//     (Depth Anything V2 + relleno LaMa): dos mallas desplazadas por su mapa de profundidad, fondo y frente,
//     proyectadas desde la cámara original de la foto. Cada arco es un portal (stencil): su foto solo se ve por él.
//   · plano intermedio: el muro de arcos con su espesor real, el piso de travertino pulido que refleja (espejo
//     plano desenfocado), la luz del sol con sombras de hojas que se mecen, los objetos decorativos y el del servicio.
//   · primer plano: hojas recortadas de las mismas fotos, muy cerca de la cámara (desenfocadas).
//   · el CN de cristal (vidrio.js) refracta la escena ya dibujada; la lente del objeto la amplía.
// La cámara sigue curvas 3D según el avance (estado.p, que entrega GSAP ScrollTrigger) y responde al cursor.
//
//   const casa = await arrancaCasa({ canvas, reduce, progreso })
//   casa.estado = { p, foco, sobre, mx, my, vela }  ← la interfaz escribe aquí
//   const info = casa.cuadro(t, dt)                  ← en el mismo tick de GSAP: dibuja y devuelve posiciones en pantalla
// ============================================================
import * as THREE from 'three';
import { crearVidrio } from './vidrio.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const facil = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------- el lugar ----------
const MURO_Z = -4.0, MURO_E = 0.5;                       // cara del muro y su espesor
const ARCO = { ancho: 2.4, arranque: 2.4 };               // vanos: ancho y altura donde empieza el arco
const BAHIAS = [
  // c: cámara original de la foto (desde ahí se ve exactamente la foto) · cerca/lejos: profundidad de la foto en metros
  { id: 'vidrio', x: -3.4, c: [-3.4, 1.55, 0.3], cerca: 5.0, lejos: 22, fov: 54 },
  { id: 'corredor', x: 0.0, c: [0.0, 1.6, 0.3], cerca: 5.0, lejos: 40, fov: 54 },
  { id: 'pedestal', x: 3.4, c: [3.4, 1.5, 0.3], cerca: 5.0, lejos: 15, fov: 56 },
];
// el recorrido: posición y punto que se mira
const CAMINO = {
  pos: [[0.15, 1.62, 0.4], [0.1, 1.57, -0.5], [1.3, 1.52, -0.6], [2.6, 1.5, -0.75], [3.4, 1.5, -0.85]],
  mira: [[0.05, 1.95, -6], [0.0, 1.9, -6], [2.0, 1.68, -6], [3.25, 1.45, -6], [3.4, 1.32, -6]],
};
const CORTES = [0, 0.32, 0.55, 0.8, 1];   // dónde cae cada punto del camino en el avance (0..1)
const FOCO_LUPA = { pos: [3.58, 1.46, -2.3], mira: [3.12, 1.3, -8] };

// ---------- sombreadores ----------
const RUIDO = /* glsl */`
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float r2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * r2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;

// arquitectura: estuco y travertino con luz de sol cálida, sombras de hojas que se mecen, oclusión y reflejo del piso
const ARQ_V = /* glsl */`
uniform mat4 uEspejoM;
varying vec3 vP; varying vec3 vN; varying vec4 vE;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vE = uEspejoM * w; gl_Position = projectionMatrix * viewMatrix * w; }`;
const ARQ_F = /* glsl */`
uniform vec3 uSol; uniform sampler2D tHojas, tEspejo; uniform float uT, uTipo, uMuroZ, uEspejo, uAmb, uSolK;
varying vec3 vP; varying vec3 vN; varying vec4 vE;
${RUIDO}
float hojas(vec3 p){
  // sombra de dos olivos que están delante: se proyecta según el sol y se mece
  vec3 L = normalize(uSol);
  vec2 q = p.xy - L.xy / L.z * (p.z - 3.0);
  vec2 m = vec2(sin(uT * 0.7 + q.y * 0.3) * 0.045, cos(uT * 0.55 + q.x * 0.2) * 0.03);
  float a = texture2D(tHojas, q * 0.16 + vec2(0.55, 0.02) + m).r;
  float b = texture2D(tHojas, q * 0.11 + vec2(0.18, 0.43) + m * 1.4).r;
  float zona = smoothstep(0.3, 0.62, fbm(q * 0.1 + 3.0));
  return mix(1.0, min(a, mix(1.0, b, 0.75)), zona * 0.92);
}
void main(){
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 alb;
  if (uTipo < 0.5) {            // estuco crema
    vec2 q = abs(N.z) > 0.5 ? vP.xy : (abs(N.x) > 0.5 ? vP.zy : vP.xz);
    alb = vec3(0.87, 0.8, 0.71) * (0.95 + 0.07 * fbm(q * 0.9)) * (0.99 + 0.02 * r2(q * 60.0));
  } else {                      // travertino: vetas horizontales finas, poros pequeños y juntas de losas
    vec2 q = uTipo > 1.5 ? vP.xz * 1.6 : vP.xz;
    float v = fbm(vec2(q.x * 0.5, q.y * 5.0)) * 0.6 + fbm(q * 1.3) * 0.4;
    float poro = smoothstep(0.86, 0.92, r2(q * vec2(30.0, 90.0))) * 0.12;
    alb = vec3(0.86, 0.77, 0.67) * (0.9 + 0.14 * v) * (1.0 - poro);
    if (uTipo < 1.5) { vec2 j = abs(fract(vec2((vP.x + 0.6) / 2.4, (vP.z + 0.3) / 1.2)) - 0.5); alb *= 1.0 - smoothstep(0.4955, 0.4995, max(j.x, j.y)) * 0.12; }
  }
  vec3 L = normalize(uSol);
  float sol = max(dot(N, L), 0.0) * hojas(vP);
  float ao = 1.0;
  if (abs(N.y) < 0.5) ao *= mix(0.7, 1.0, smoothstep(0.0, 1.0, vP.y));                       // pie del muro
  if (abs(N.z) < 0.5 && N.y < 0.5) ao *= mix(0.6, 1.0, smoothstep(uMuroZ - 0.5, uMuroZ, vP.z)); // fondo de los vanos
  if (N.y > 0.5) ao *= mix(0.62, 1.0, smoothstep(uMuroZ, uMuroZ + 1.2, vP.z));               // piso junto al muro
  vec3 cielo = mix(vec3(0.5, 0.44, 0.4), vec3(0.6, 0.59, 0.6), N.y * 0.5 + 0.5);
  float gran = 0.9 + 0.2 * smoothstep(-8.0, 6.0, vP.x + vP.y * 0.8);          // el sol entra más por la derecha y arriba
  vec3 col = alb * (cielo * 0.52 * uAmb * ao + vec3(1.0, 0.9, 0.76) * 1.0 * uSolK * gran * sol * mix(0.8, 1.0, ao));
  // el piso devuelve luz cálida al pie del muro
  if (abs(N.y) < 0.5) col += alb * vec3(0.10, 0.07, 0.045) * (1.0 - smoothstep(0.0, 1.6, vP.y));
  // travertino pulido: refleja la escena (espejo plano, desenfocado por la rugosidad)
  if (uTipo > 0.5 && uTipo < 1.5 && uEspejo > 0.5) {
    vec3 V = normalize(cameraPosition - vP);
    float F = 0.035 + 0.5 * pow(1.0 - max(V.y, 0.0), 5.0);
    vec2 e = vE.xy / vE.w;
    float rug = 0.006 + 0.004 * fbm(vP.xz * 3.0);
    vec3 r = vec3(0.0);
    for (int i = 0; i < 6; i++){ float a = float(i) * 2.399; r += texture2D(tEspejo, e + vec2(cos(a), sin(a)) * rug * (0.5 + float(i) * 0.25)).rgb; }
    col = mix(col, r / 6.0 * vec3(0.96, 0.93, 0.9), clamp(F * 1.6, 0.0, 0.55));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

// una capa de foto en profundidad: la malla se desplaza desde la cámara original según el mapa de profundidad
const CAPA_V = /* glsl */`
uniform sampler2D tProf; uniform float uCerca, uLejos; uniform vec2 uTan;
varying vec2 vUv; varying vec3 vP;
void main(){
  vUv = uv;
  float d = texture2D(tProf, uv).r;
  float Z = 1.0 / mix(1.0 / uLejos, 1.0 / uCerca, d);
  vec3 p = vec3((uv.x * 2.0 - 1.0) * uTan.x * Z, (uv.y * 2.0 - 1.0) * uTan.y * Z, -Z);
  vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const CAPA_F = /* glsl */`
uniform sampler2D tMapa; uniform float uLuz, uExpo, uAlfa; uniform vec3 uLuzPos;
varying vec2 vUv; varying vec3 vP;
void main(){
  vec4 c = texture2D(tMapa, vUv);
  if (uAlfa > 0.5 && c.a < 0.05) discard;
  // caras que la profundidad estiró (unen algo cercano con el fondo): vistas de lado se ven como rayas; fuera
  vec3 Nf = normalize(cross(dFdx(vP), dFdy(vP)));
  float rasante = abs(dot(Nf, normalize(cameraPosition - vP)));
  if (rasante < (uAlfa > 0.5 ? 0.42 : 0.2)) discard;
  vec3 d = vP - uLuzPos;
  float g = uLuz * exp(-dot(d, d) / 9.0);
  c.rgb = c.rgb * uExpo * (1.0 + g * 0.3) + g * vec3(0.045, 0.032, 0.018);
  gl_FragColor = vec4(c.rgb, uAlfa > 0.5 ? c.a : 1.0);
}`;

// recorte (objeto decorativo u hojas): imagen con alfa, en sus colores
const RECORTE_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const RECORTE_F = /* glsl */`
uniform sampler2D tMapa; uniform float uOpac, uExpo; varying vec2 vUv;
void main(){ vec4 c = texture2D(tMapa, vUv); if (c.a < 0.02) discard; gl_FragColor = vec4(c.rgb * uExpo, c.a * uOpac); }`;
const SOMBRA_F = /* glsl */`
uniform float uOpac; varying vec2 vUv;
void main(){ float r = length(vUv - 0.5) * 2.0; float a = (1.0 - smoothstep(0.1, 1.0, r)) * uOpac; gl_FragColor = vec4(0.2, 0.12, 0.07, a); }`;

const PASE_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// profundidad de campo: espiral dorada ponderada por el círculo de confusión de cada muestra
const DOF_F = /* glsl */`
uniform sampler2D tColor, tProf; uniform vec2 uRes; uniform float uFoco, uApert, uCerca, uLejos, uMax;
varying vec2 vUv;
float vista(vec2 uv){ float z = texture2D(tProf, uv).x; return uCerca * uLejos / (uLejos - z * (uLejos - uCerca)); }
float coc(float z){ return clamp(abs(1.0 / uFoco - 1.0 / z) * uApert, 0.0, uMax); }
void main(){
  float zc = vista(vUv), cc = coc(zc);
  vec3 acc = texture2D(tColor, vUv).rgb; float w = 1.0;
  const int N = 36; float ga = 2.39996;
  for (int i = 1; i < N; i++){
    float fi = float(i); float r = sqrt(fi / float(N)) * uMax;
    vec2 uv = vUv + vec2(cos(fi * ga), sin(fi * ga)) * r / uRes;
    float zs = vista(uv), cs = coc(zs);
    float k = smoothstep(r - 1.5, r + 0.5, zs < zc ? cs : min(cs, cc));
    acc += texture2D(tColor, uv).rgb * k; w += k;
  }
  gl_FragColor = vec4(acc / w, 1.0);
}`;
// imagen final: gradación cálida, viñeta y grano
const FINAL_F = /* glsl */`
uniform sampler2D tBase; uniform vec2 uRes; uniform float uT, uVela, uOscuro, uOscuroD;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tBase, vUv).rgb;
  // sombra suave donde va el texto (abajo a la izquierda; a la izquierda en el servicio): sin tarjetas
  float sl = smoothstep(0.85, 0.0, length((vUv - vec2(0.1, 0.18)) * vec2(1.0, 1.25)));
  float sd = smoothstep(0.62, 0.0, length((vUv - vec2(0.08, 0.5)) * vec2(1.0, 0.6)));
  c *= 1.0 - uOscuro * 0.5 * sl - uOscuroD * 0.42 * sd;
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  c *= vec3(1.012, 1.0, 0.975);
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.85); c *= 1.0 - dot(q, q) * 0.55;
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uT * 7.0) * 113.0, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - 0.5) * 0.02;
  c = mix(c, vec3(0.953, 0.937, 0.902), uVela);
  gl_FragColor = vec4(c, 1.0);
}`;
// la lente de la lupa: amplía lo que hay detrás, con aberración en el borde, reflejo y oclusión por la escena
const LENTE_V = /* glsl */`
varying vec2 vUv; varying vec4 vClip; varying vec3 vN; varying vec3 vP;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vClip = projectionMatrix * viewMatrix * w; gl_Position = vClip; }`;
const LENTE_F = /* glsl */`
uniform sampler2D tNitido, tBase, tProf; uniform vec2 uCentro; uniform float uAum, uFoco, uOpac;
varying vec2 vUv; varying vec4 vClip; varying vec3 vN; varying vec3 vP;
void main(){
  vec2 s = vClip.xy / vClip.w * 0.5 + 0.5;
  if (gl_FragCoord.z > texture2D(tProf, s).x + 0.00002) discard;      // la tapa el muro
  float r = length(vUv - 0.5) * 2.0; if (r > 1.0) discard;
  float k = mix(1.0 / uAum, 1.0, pow(r, 3.2));
  vec2 d = (s - uCentro) * k;
  vec3 a = vec3(texture2D(tNitido, uCentro + d * 1.012).r, texture2D(tNitido, uCentro + d).g, texture2D(tNitido, uCentro + d * 0.988).b);
  vec3 b = vec3(texture2D(tBase, uCentro + d * 1.012).r, texture2D(tBase, uCentro + d).g, texture2D(tBase, uCentro + d * 0.988).b);
  vec3 c = mix(b, a, uFoco);
  vec3 V = normalize(cameraPosition - vP); vec3 N = normalize(vN);
  float F = 0.04 + 0.96 * pow(1.0 - abs(dot(V, N)), 5.0);
  float brillo = pow(max(0.0, 1.0 - length((vUv - vec2(0.3, 0.72)) * vec2(1.0, 1.7)) * 2.3), 3.0);
  c = c * (1.0 - smoothstep(0.84, 1.0, r) * 0.32) + vec3(1.0, 0.95, 0.88) * (F * 0.45 + brillo * 0.32);
  gl_FragColor = vec4(c, uOpac);
}`;

// ---------- utilidades ----------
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
function lienzoTravertino() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#dccab3'; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${150 + Math.random() * 60},${120 + Math.random() * 50},${90 + Math.random() * 40},${0.06 + Math.random() * 0.08})`; x.fillRect(0, Math.random() * 256, 512, 1 + Math.random() * 5); }
  for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(120,92,66,${0.2 + Math.random() * 0.3})`; x.beginPath(); x.ellipse(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 4, 0.6 + Math.random() * 1.2, 0, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// los materiales estándar escriben en el mismo espacio de color que las fotos (sRGB sin convertir)
const enSRGB = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <colorspace_fragment>', 'gl_FragColor = sRGBTransferOETF( gl_FragColor );'); }; return m; };
const conStencil = (m, ref) => Object.assign(m, { stencilWrite: true, stencilRef: ref, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
const objetivo = (w, h, prof) => {
  const o = { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: true };
  if (prof) { const d = new THREE.DepthTexture(w, h); d.format = THREE.DepthStencilFormat; d.type = THREE.UnsignedInt248Type; o.depthTexture = d; }
  return new THREE.WebGLRenderTarget(w, h, o);
};

export async function arrancaCasa({ canvas, reduce = false, progreso = () => {}, tam = null } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: true }); } catch (e) { return null; }
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return null; }
  renderer.setClearColor(0x3a2a20, 1);
  const anis = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // ---------- carga ----------
  const gestor = new THREE.LoadingManager(); gestor.onProgress = (u, a, b) => progreso(0.05 + 0.85 * a / b);
  const tl = new THREE.TextureLoader(gestor);
  const carga = (u, opc = {}) => new Promise((ok, mal) => tl.load(u, (t) => { t.anisotropy = anis; Object.assign(t, opc); ok(t); }, undefined, mal));
  const lineal = { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const [hojasT, ...resto] = await Promise.all([
    carga('assets/casa/sombra-hojas.png', { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }),
    ...BAHIAS.flatMap((b) => [carga(`assets/casa/${b.id}-fondo.webp`), carga(`assets/casa/${b.id}-fondo-prof.png`, lineal), carga(`assets/casa/${b.id}-frente.webp`), carga(`assets/casa/${b.id}-frente-prof.png`, lineal), carga(`assets/casa/${b.id}-difusa.webp`, lineal)]),
    carga('assets/casa/hojas-olivo.webp'), carga('assets/casa/hojas-vino-izq.webp'), carga('assets/casa/hojas-vino-der.webp'), carga('assets/casa/hojas-olivo-der.webp'),
    carga('assets/objetos/olivo.webp'), carga('assets/objetos/farol.webp'),
  ]);
  const texB = BAHIAS.map((b, i) => resto.slice(i * 5, i * 5 + 5));
  const [tOlivoI, tVinoI, tVinoD, tOlivoD, tOlivo, tFarol] = resto.slice(BAHIAS.length * 5);
  progreso(0.92);

  const escena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 140);
  const SOL = new THREE.Vector3(-0.55, 0.6, 0.6);

  // ---------- reflejo del piso: cámara espejo (con plano de corte oblicuo, como un Reflector) ----------
  const camEsp = new THREE.PerspectiveCamera();
  const espejoM = new THREE.Matrix4();
  let rtEsp = null;

  // ---------- el muro de arcos (con su espesor) y el piso ----------
  const arq = (tipo) => new THREE.ShaderMaterial({
    vertexShader: ARQ_V, fragmentShader: ARQ_F,
    uniforms: { uSol: { value: SOL }, tHojas: { value: hojasT }, tEspejo: { value: null }, uEspejoM: { value: espejoM }, uEspejo: { value: 0 }, uT: { value: 0 }, uTipo: { value: tipo }, uMuroZ: { value: MURO_Z }, uAmb: { value: 1 }, uSolK: { value: 1 } },
  });
  const matEstuco = arq(0), matPiso = arq(1), matUmbral = arq(2);
  const tuneles = [];
  const forma = new THREE.Shape();
  forma.moveTo(-12, -0.3); forma.lineTo(12, -0.3); forma.lineTo(12, 8); forma.lineTo(-12, 8); forma.closePath();
  const arcoPath = (x, abajo) => {
    const r = ARCO.ancho / 2, h = new THREE.Path();
    h.moveTo(x - r, abajo); h.lineTo(x - r, ARCO.arranque); h.absarc(x, ARCO.arranque, r, Math.PI, 0, true); h.lineTo(x + r, abajo); h.closePath();
    return h;
  };
  for (const b of BAHIAS) forma.holes.push(arcoPath(b.x, -0.15));
  const muro = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: MURO_E, bevelEnabled: false, curveSegments: 72 }), matEstuco);
  muro.position.z = MURO_Z - MURO_E; escena.add(muro);
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(28, 18), matPiso);
  piso.rotation.x = -Math.PI / 2; piso.position.set(0, 0, MURO_Z + 9 - 0.02); escena.add(piso);
  for (const b of BAHIAS) {   // umbral de travertino en cada vano
    const u = new THREE.Mesh(new THREE.BoxGeometry(ARCO.ancho + 0.02, 0.06, MURO_E + 0.12), matUmbral);
    u.position.set(b.x, 0.03, MURO_Z - MURO_E / 2 + 0.04); escena.add(u);
  }

  // ---------- las fotos en profundidad: cada arco es un portal hacia su foto ----------
  const capas = {};
  BAHIAS.forEach((b, i) => {
    const ref = i + 1;
    const portal = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(arcoPath(b.x, 0.02).getPoints(72)), 1),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: ref, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
    portal.position.z = MURO_Z - MURO_E + 0.005; portal.renderOrder = 1; escena.add(portal);
    const [tF, dF, tN, dN, tD] = texB[i];
    const tanV = Math.tan(THREE.MathUtils.degToRad(b.fov / 2)), tanH = tanV * tF.image.width / tF.image.height;
    const grupo = new THREE.Group(); grupo.position.set(...b.c); escena.add(grupo);
    const geo = new THREE.PlaneGeometry(1, 1, 150, 266);
    const mat = (t, d, alfa) => conStencil(new THREE.ShaderMaterial({
      vertexShader: CAPA_V, fragmentShader: CAPA_F, transparent: alfa, depthWrite: true,
      uniforms: { tMapa: { value: t }, tProf: { value: d }, uCerca: { value: b.cerca }, uLejos: { value: b.lejos }, uTan: { value: new THREE.Vector2(tanH, tanV) },
        uLuz: { value: 0 }, uLuzPos: { value: new THREE.Vector3() }, uExpo: { value: 1 }, uAlfa: { value: alfa ? 1 : 0 } },
    }), ref);
    const fondo = new THREE.Mesh(geo, mat(tF, dF, false)), frente = new THREE.Mesh(geo, mat(tN, dN, true));
    fondo.frustumCulled = frente.frustumCulled = false; fondo.renderOrder = 2; frente.renderOrder = 3;
    grupo.add(fondo, frente);
    // lo que queda fuera del encuadre de la foto: la misma foto, muy desenfocada, detrás
    const telon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), conStencil(new THREE.ShaderMaterial({ vertexShader: RECORTE_V, fragmentShader: RECORTE_F, uniforms: { tMapa: { value: tD }, uOpac: { value: 1 }, uExpo: { value: 0.92 } } }), ref));
    const Zt = b.lejos * 0.97; telon.scale.set(tanH * Zt * 2 * 2.6, tanV * Zt * 2 * 1.6, 1); telon.position.set(0, 0, -Zt); telon.renderOrder = 2;
    grupo.add(telon);
    const borde = arcoPath(b.x, 0.02).getPoints(48).map((v) => new THREE.Vector3(v.x, v.y, MURO_Z - MURO_E + 0.01));
    const cd = new THREE.Vector3(...b.c), pos = [];
    const lejos = (v) => cd.clone().add(v.clone().sub(cd).multiplyScalar((b.lejos * 1.15) / (cd.z - v.z)));
    for (let k = 0; k < borde.length; k++) {
      const a = borde[k], c = borde[(k + 1) % borde.length], a2 = lejos(a), c2 = lejos(c);
      pos.push(...a.toArray(), ...c.toArray(), ...c2.toArray(), ...a.toArray(), ...c2.toArray(), ...a2.toArray());
    }
    const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gt.computeVertexNormals();
    const tunel = new THREE.Mesh(gt, conStencil(arq(0), ref)); tuneles.push(tunel.material); tunel.material.uniforms.uAmb.value = 1.55; tunel.material.side = THREE.DoubleSide; tunel.renderOrder = 2; escena.add(tunel);
    capas[b.id] = { grupo, fondo, frente, b, tanH, tanV, tunel };
  });
  const enFoto = (id, u, v, d) => {   // punto de la foto → mundo
    const { b, tanH, tanV } = capas[id];
    const Z = 1 / lerp(1 / b.lejos, 1 / b.cerca, d);
    return new THREE.Vector3(b.c[0] + (u * 2 - 1) * tanH * Z, b.c[1] + ((1 - v) * 2 - 1) * tanV * Z, b.c[2] - Z);
  };

  // ---------- recortes: objetos decorativos en el piso y hojas de primer plano ----------
  const recorte = (t, alto, { expo = 1 } = {}) => {
    const a = t.image.width / t.image.height, g = new THREE.PlaneGeometry(alto * a, alto); g.translate(0, alto / 2, 0);
    return new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RECORTE_V, fragmentShader: RECORTE_F, transparent: true, depthWrite: false, uniforms: { tMapa: { value: t }, uOpac: { value: 1 }, uExpo: { value: expo } } }));
  };
  const sombraC = (w, d, o = 0.5) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.ShaderMaterial({ vertexShader: RECORTE_V, fragmentShader: SOMBRA_F, transparent: true, depthWrite: false, uniforms: { uOpac: { value: o } } })); m.rotation.x = -Math.PI / 2; return m; };
  const decor = [];
  const ponDecor = (t, alto, x, z, sw, sd, expo) => {
    const m = recorte(t, alto, { expo }); m.position.set(x, 0, z); m.renderOrder = 5; escena.add(m); decor.push(m);
    const s = sombraC(sw, sd); s.position.set(x + 0.08, 0.004, z + 0.05); s.renderOrder = 4; escena.add(s);
  };
  const matCol = arq(2); matCol.uniforms.uSolK.value = 0.45; matCol.uniforms.uAmb.value = 0.85; tuneles.push(matCol);
  const columna = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 4.6, 64, 1), matCol); columna.position.set(1.78, 2.3, -1.45); escena.add(columna);
  const basa = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.16, 64), matCol); basa.position.set(1.78, 0.08, -1.45); escena.add(basa);
  ponDecor(tOlivo, 2.0, -1.78, -3.3, 1.25, 0.65, 0.95);
  ponDecor(tFarol, 0.6, 1.78, -3.4, 0.5, 0.26, 0.95);

  const primerPlano = new THREE.Scene();   // primer plano: se dibuja al final, ya desenfocado en su imagen
  [
    { t: tOlivoI, alto: 1.55, pos: [-1.55, 2.5, -0.55], rot: -0.06 },
    { t: tVinoD, alto: 0.8, pos: [1.15, -0.12, -0.5], rot: 0 },
    { t: tOlivoD, alto: 1.1, pos: [2.0, 2.6, -1.6], rot: 0.08 },
    { t: tVinoI, alto: 0.95, pos: [4.6, -0.12, -0.9], rot: -0.1 },
    { t: tOlivoI, alto: 1.35, pos: [2.55, 2.05, -1.75], rot: 0.5 },
  ].forEach((h) => { const m = recorte(h.t, h.alto, { expo: 0.8 }); m.position.set(...h.pos); m.rotation.z = h.rot; primerPlano.add(m); });

  // ---------- reflejos para metal y cristal: el mismo corredor alrededor y un cielo de tarde ----------
  const escEnv = new THREE.Scene(); const cielo = cieloTarde(); escEnv.background = cielo;
  const anillo = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 9, 48, 1, true), new THREE.MeshBasicMaterial({ map: texB[1][0], side: THREE.BackSide, color: new THREE.Color(1.3, 1.22, 1.12) }));
  anillo.position.y = -1.5; escEnv.add(anillo);
  const pm = new THREE.PMREMGenerator(renderer); const entorno = pm.fromScene(escEnv, 0.02).texture; pm.dispose(); cielo.dispose();

  // ---------- el objeto del Diagnóstico: lupa (modelo provisional mientras llega la imagen) ----------
  const lupa = new THREE.Group();
  const champan = enSRGB(new THREE.MeshStandardMaterial({ color: 0xd9c19a, metalness: 1, roughness: 0.2, envMap: entorno, envMapIntensity: 1.3 }));
  const traver = enSRGB(new THREE.MeshStandardMaterial({ map: lienzoTravertino(), roughness: 0.55, envMap: entorno, envMapIntensity: 0.75 }));
  const R = 0.36;
  const aro = new THREE.Mesh(new THREE.TorusGeometry(R, 0.032, 32, 128), champan); lupa.add(aro);
  const bisel = new THREE.Mesh(new THREE.TorusGeometry(R - 0.03, 0.011, 16, 128), champan); bisel.position.z = 0.012; lupa.add(bisel);
  const mango = new THREE.Group(); mango.position.set(R * Math.cos(-0.82), R * Math.sin(-0.82), 0); mango.rotation.z = -0.82 - Math.PI / 2; lupa.add(mango);
  mango.add(new THREE.Mesh(new THREE.LatheGeometry([[0.0, 0], [0.034, 0], [0.04, 0.03], [0.034, 0.07], [0.04, 0.1], [0.036, 0.13]].map(([r, y]) => new THREE.Vector2(r, y)), 48), champan));
  mango.add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0.13], [0.038, 0.13], [0.046, 0.3], [0.05, 0.48], [0.046, 0.6], [0.0, 0.63]].map(([r, y]) => new THREE.Vector2(r, y)), 48), traver));
  const tapa = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 16), champan); tapa.position.y = 0.62; mango.add(tapa);
  const lente = new THREE.Mesh(new THREE.CircleGeometry(R - 0.028, 96), new THREE.ShaderMaterial({
    vertexShader: LENTE_V, fragmentShader: LENTE_F, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { tNitido: { value: null }, tBase: { value: null }, tProf: { value: null }, uCentro: { value: new THREE.Vector2(0.5, 0.5) }, uAum: { value: 1.7 }, uFoco: { value: 0 }, uOpac: { value: 1 } },
  }));
  lente.matrixAutoUpdate = false;
  const lenteEsc = new THREE.Scene(); lenteEsc.add(lente);
  escena.add(lupa);
  const lupaReposo = enFoto('pedestal', 0.49, 0.41, 0.23);    // flota sobre el pedestal, dentro del nicho
  const pedestalPos = enFoto('pedestal', 0.49, 0.69, 0.23);
  for (const m of [capas.pedestal.fondo, capas.pedestal.frente]) m.material.uniforms.uLuzPos.value.copy(pedestalPos).y += 1.8;
  const sombraLupa = sombraC(1.6, 0.7, 0.0); sombraLupa.position.copy(pedestalPos).y += 0.02; escena.add(sombraLupa);
  conStencil(sombraLupa.material, 3);
  const ESC_REPOSO = 2.15;

  // ---------- el CN de cristal ----------
  const V = crearVidrio(THREE, renderer, { movil: false, entorno, ancho: 2.6 });
  const ALTO_CN = 500 * 2.6 / 693;
  const cnBase = { n: V.U.uAbsN.value.clone(), c: V.U.uAbsC.value.clone(), grosor: V.U.uGrosorMin.value };
  const CN_POS = new THREE.Vector3(0.0, 1.98, -2.35), CN_ALTO = 0.95;

  // ---------- pases ----------
  const quad = (f, u) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: PASE_V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false })); m.frustumCulled = false; return m; };
  const uDof = { tColor: { value: null }, tProf: { value: null }, uRes: { value: new THREE.Vector2() }, uFoco: { value: 5 }, uApert: { value: 30 }, uCerca: { value: cam.near }, uLejos: { value: cam.far }, uMax: { value: 14 } };
  const escDof = new THREE.Scene(); escDof.add(quad(DOF_F, uDof));
  const uFin = { tBase: { value: null }, uRes: { value: new THREE.Vector2() }, uT: { value: 0 }, uVela: { value: 1 }, uOscuro: { value: 1 }, uOscuroD: { value: 0 } };
  const final = new THREE.Scene(); final.add(quad(FINAL_F, uFin));
  const camOrto = new THREE.Camera();
  let rtE, rtD, rtC, W = 1, H = 1, dpr = 1;
  function ajusta() {
    // tamaño del cuadro: la ventana, o el escenario de 1920 × 1080 de la vista de escritorio (a escala en la pantalla)
    const tm = tam ? tam() : { W: innerWidth, H: innerHeight, escala: 1 };
    W = tm.W; H = tm.H;
    dpr = Math.min((window.devicePixelRatio || 1) * (tm.escala || 1), 1.5, Math.sqrt(3.8e6 / (W * H)));
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    [rtE, rtD, rtC, rtEsp].forEach((r) => r && r.dispose());
    rtE = objetivo(w, h, true); rtD = objetivo(w, h, false); rtC = objetivo(w, h, false);
    rtEsp = objetivo(Math.round(w / 2), Math.round(h / 2), false);
    matPiso.uniforms.tEspejo.value = rtEsp.texture;
    uDof.uRes.value.set(w, h); uFin.uRes.value.set(w, h);
    uDof.uMax.value = 13 * dpr * Math.max(1, W / 1920);
    V.redimensiona(w, h);
    cam.aspect = W / H; cam.fov = W / H < 1 ? 62 : W / H < 1.4 ? 55 : 50; cam.updateProjectionMatrix();   // en vertical se abre un poco el campo
  }
  addEventListener('resize', ajusta); ajusta();

  // cámara espejo: refleja la cámara en el plano del piso y recorta todo lo que queda debajo (proyección oblicua)
  const plano = new THREE.Plane(), q = new THREE.Vector4(), cp = new THREE.Vector4();
  function espejo() {
    camEsp.position.set(vP.x, -vP.y, vP.z); camEsp.up.set(0, -1, 0); camEsp.lookAt(vM.x, -vM.y, vM.z);
    camEsp.updateMatrixWorld();
    camEsp.projectionMatrix.copy(cam.projectionMatrix);
    // plano y = 0 en coordenadas de la cámara espejo
    plano.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.0, 0)).applyMatrix4(camEsp.matrixWorldInverse);
    cp.set(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant);
    const P = camEsp.projectionMatrix.elements;
    q.x = (Math.sign(cp.x) + P[8]) / P[0]; q.y = (Math.sign(cp.y) + P[9]) / P[5]; q.z = -1.0; q.w = (1.0 + P[10]) / P[14];
    cp.multiplyScalar(2.0 / cp.dot(q));
    P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1.0; P[14] = cp.w;
    camEsp.projectionMatrixInverse.copy(camEsp.projectionMatrix).invert();
    espejoM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camEsp.projectionMatrix).multiply(camEsp.matrixWorldInverse);
  }

  // ---------- camino de la cámara ----------
  const puntos = (l) => l.map((p) => new THREE.Vector3(...p));
  const curvaP = new THREE.CatmullRomCurve3(puntos(CAMINO.pos), false, 'centripetal');
  const curvaM = new THREE.CatmullRomCurve3(puntos(CAMINO.mira), false, 'centripetal');
  const enCurva = (p) => { const n = CORTES.length - 1; for (let i = 0; i < n; i++) if (p <= CORTES[i + 1]) return (i + facil((p - CORTES[i]) / (CORTES[i + 1] - CORTES[i]))) / n; return 1; };

  const estado = { p: 0, foco: 0, sobre: 0, mx: 0, my: 0, vela: 1 };
  const s = { mx: 0, my: 0, sobre: 0 };
  const vP = new THREE.Vector3(), vM = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), cerca = new THREE.Vector3();
  const enPantalla = (v) => { tmp2.copy(v).project(cam); return { x: (tmp2.x + 1) / 2 * W, y: (1 - tmp2.y) / 2 * H, z: tmp2.z }; };
  let pausada = false;

  function cuadro(t, dt) {
    if (pausada) return null;
    const k = 1 - Math.exp(-dt * 4);
    s.mx = lerp(s.mx, reduce ? 0 : estado.mx, k); s.my = lerp(s.my, reduce ? 0 : estado.my, k);
    s.sobre = lerp(s.sobre, estado.sobre, 1 - Math.exp(-dt * 6));
    const p = clamp(estado.p), u = enCurva(p), f = facil(clamp(estado.foco));
    curvaP.getPointAt(u, vP); curvaM.getPointAt(u, vM);
    vP.lerp(tmp.set(...FOCO_LUPA.pos), f); vM.lerp(tmp.set(...FOCO_LUPA.mira), f);
    // el cursor mueve un poco la cabeza: los planos cercanos se desplazan más que los lejanos
    const respira = reduce ? 0 : Math.sin(t * 0.35) * 0.01;
    vP.x += s.mx * 0.14 * (1 - f * 0.5); vP.y += -s.my * 0.06 + respira;
    vM.x += s.mx * 0.45; vM.y += -s.my * 0.28;
    cam.position.copy(vP); cam.lookAt(vM); cam.updateMatrixWorld();

    // las fotos que ya quedaron de lado no se dibujan (de lado solo mostrarían estiramientos)
    capas.corredor.grupo.visible = p < 0.86; capas.vidrio.grupo.visible = p < 0.5;
    const tt = reduce ? 0 : t; matEstuco.uniforms.uT.value = matPiso.uniforms.uT.value = matUmbral.uniforms.uT.value = tt; for (const m of tuneles) m.uniforms.uT.value = tt;
    for (const d of decor) d.rotation.y = Math.atan2(cam.position.x - d.position.x, cam.position.z - d.position.z) * 0.85;

    // el nicho del Diagnóstico se ilumina al acercarse, al pasar el cursor y al elegir el objeto
    const luz = Math.max(suave(0.7, 0.98, p) * 0.3, s.sobre * 0.85) + f * 0.35;
    capas.pedestal.fondo.material.uniforms.uLuz.value = luz; capas.pedestal.frente.material.uniforms.uLuz.value = luz * 0.5;

    // lupa: flota en el nicho; al elegirla se acerca al visitante
    const flota = reduce ? 0 : Math.sin(t * 0.8);
    cerca.copy(cam.position).addScaledVector(cam.getWorldDirection(tmp), 1.1); cerca.x += 0.14; cerca.y -= 0.2;
    lupa.position.copy(lupaReposo).lerp(cerca, f); lupa.position.y += flota * 0.07 * (1 - f);
    lupa.scale.setScalar(lerp(ESC_REPOSO, 0.46, f) * (1 + s.sobre * 0.05 * (1 - f)));
    const giro = reduce ? 0 : Math.sin(t * 0.45) * 0.3;
    lupa.rotation.set(-0.08 + s.my * 0.1, lerp(giro + 0.28 + s.mx * 0.3, 0.14 + s.mx * 0.12, f), lerp(0.12 + (reduce ? 0 : Math.sin(t * 0.6) * 0.05), 0.2, f));
    lupa.updateMatrixWorld();
    lente.matrix.copy(aro.matrixWorld); lente.matrixWorld.copy(aro.matrixWorld);
    sombraLupa.material.uniforms.uOpac.value = (0.42 - flota * 0.08) * (1 - f);
    sombraLupa.scale.setScalar(1 - flota * 0.06);

    // foco de la imagen: el CN en la entrada, el nicho en la galería, la lupa al elegirla
    const dCN = cam.position.distanceTo(CN_POS), dLupa = cam.position.distanceTo(lupa.position);
    const fGal = suave(0.35, 0.8, p);
    uDof.uFoco.value = lerp(lerp(dCN, cam.position.distanceTo(pedestalPos), fGal), dLupa, f);
    uDof.uApert.value = lerp(lerp(9, 16, fGal), 45, f) * dpr;

    // 0) reflejo del piso (sin el piso) → rtEsp
    espejo();
    piso.visible = false; lupa.visible = f < 0.05;
    renderer.setRenderTarget(rtEsp); renderer.render(escena, camEsp);
    piso.visible = true; lupa.visible = true;
    matPiso.uniforms.uEspejo.value = 1;
    // 1) escena → rtE con profundidad
    renderer.setRenderTarget(rtE); renderer.render(escena, cam);
    // 2) profundidad de campo → rtD
    uDof.tColor.value = rtE.texture; uDof.tProf.value = rtE.depthTexture;
    renderer.setRenderTarget(rtD); renderer.render(escDof, camOrto);
    // 3) el CN de cristal refracta la escena ya desenfocada → rtC
    const cnVis = 1 - suave(0.5, 0.7, p);
    let base = rtD;
    if (cnVis > 0.005) {
      const esc = CN_ALTO / ALTO_CN;
      V.grupo.position.copy(CN_POS); V.grupo.position.y += reduce ? 0 : Math.sin(t * 0.6) * 0.025;
      V.grupo.scale.setScalar(esc);
      V.grupo.rotation.set(-0.04 + s.my * 0.12, (reduce ? 0 : Math.sin(t * 0.3) * 0.1) - s.mx * 0.28 + Math.atan2(cam.position.x - CN_POS.x, cam.position.z - CN_POS.z) * 0.7, 0);
      V.U.uFondoDist.value = 2.2 * esc;
      V.U.uAbsN.value.copy(cnBase.n).multiplyScalar(1.3 / esc); V.U.uAbsC.value.copy(cnBase.c).multiplyScalar(1.3 / esc);
      V.U.uGrosorMin.value = cnBase.grosor * esc;
      V.dibuja(cam, rtD.texture, rtC, { opacidad: cnVis, inmersion: 0, t });
      base = rtC;
    }
    // 4) imagen final: base + lente + primer plano
    uFin.tBase.value = base.texture; uFin.uT.value = t; uFin.uVela.value = estado.vela;
    uFin.uOscuro.value = 1 - suave(0.04, 0.2, p); uFin.uOscuroD.value = Math.max(suave(0.8, 0.97, p) * 0.8, f);
    const lu = lente.material.uniforms;
    lu.tNitido.value = rtE.texture; lu.tBase.value = base.texture; lu.tProf.value = rtE.depthTexture; lu.uFoco.value = f;
    const c = enPantalla(aro.getWorldPosition(tmp)); lu.uCentro.value.set(c.x / W, 1 - c.y / H); lu.uAum.value = lerp(1.35, 1.95, f);
    renderer.setRenderTarget(null);
    renderer.render(final, camOrto);
    renderer.autoClear = false;
    renderer.render(lenteEsc, cam);
    renderer.render(primerPlano, cam);
    renderer.autoClear = true;

    // a la interfaz: dónde está el objeto en pantalla
    const pc = enPantalla(lupa.getWorldPosition(tmp));
    const borde = enPantalla(tmp.copy(lupa.position).add(tmp2.set(0, R * lupa.scale.x, 0)));
    return { lupa: { x: pc.x, y: pc.y, r: Math.abs(borde.y - pc.y) * 1.3, visible: p > 0.82 || f > 0.5 }, cn: enPantalla(CN_POS), p };
  }

  return { estado, cuadro, pausa(si) { pausada = !!si; } };
}
