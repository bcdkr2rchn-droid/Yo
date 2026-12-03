// ============================================================
// casa-sombreadores.js — sombreadores y utilidades de la casa (casa.js)
// ============================================================
import * as THREE from 'three';
export const RUIDO = /* glsl */`
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float r2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * r2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;

// arquitectura: estuco y travertino con luz de sol cálida, sombras de hojas que se mecen, oclusión y reflejo del piso
export const ARQ_V = /* glsl */`
uniform mat4 uEspejoM;
varying vec3 vP; varying vec3 vN; varying vec4 vE;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vE = uEspejoM * w; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const ARQ_F = /* glsl */`
uniform vec3 uSol; uniform sampler2D tHojas, tEspejo; uniform float uT, uTipo, uMuroZ, uEspejo, uAmb, uSolK, uHojasK;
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
  float sol = max(dot(N, L), 0.0) * mix(1.0, hojas(vP), uHojasK);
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
export const CAPA_V = /* glsl */`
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
export const CAPA_F = /* glsl */`
uniform sampler2D tMapa; uniform float uLuz, uExpo, uAlfa, uRas; uniform vec3 uLuzPos, uCd; uniform vec2 uTan;
varying vec2 vUv; varying vec3 vP;
void main(){
  vec4 c = texture2D(tMapa, vUv);
  if (uAlfa > 0.5 && c.a < 0.05) discard;
  // caras que la profundidad estiró (unen algo cercano con el fondo): vistas de lado se ven como rayas; fuera
  // junto a la cámara original no se quita nada (ahí la foto está entera); al alejarse, solo lo estirado
  float lejosF = smoothstep(0.8, 3.2, distance(cameraPosition, uCd));
  vec3 Nf = normalize(cross(dFdx(vP), dFdy(vP)));
  float rasante = abs(dot(Nf, normalize(cameraPosition - vP)));
  if (rasante < uRas * lejosF) discard;
  // estiramiento: desde la cámara de la foto cada trozo se ve proporcionado; una cara que en pantalla se alarga
  // mucho más en un sentido que en el otro es un salto de profundidad visto de lado (las rayas horizontales)
  vec2 tx = dFdx(vUv) * uTan, ty = dFdy(vUv) * uTan;
  float ja = dot(tx, tx), jb = dot(tx, ty), jd = dot(ty, ty);
  float m = 0.5 * (ja + jd), r = sqrt(max(0.25 * (ja - jd) * (ja - jd) + jb * jb, 0.0));
  float anis = sqrt((m + r) / max(m - r, 1e-12));
  if (anis * lejosF > 7.0) discard;
  vec3 d = vP - uLuzPos;
  float g = uLuz * exp(-dot(d, d) / 9.0);
  c.rgb = c.rgb * uExpo * (1.0 + g * 0.3) + g * vec3(0.045, 0.032, 0.018);
  gl_FragColor = vec4(c.rgb, uAlfa > 0.5 ? c.a : 1.0);
}`;

// polvo en la luz: cada mota sube y deriva despacio; brilla más donde da el sol (con la sombra de las hojas en contra)
export const POLVO_V = /* glsl */`
uniform float uT, uTam; attribute float semilla; varying float vA;
void main(){
  vec3 p = position; float s = semilla * 6.2831;
  p.x += sin(uT * 0.07 + s) * 0.35; p.z += cos(uT * 0.05 + s * 1.3) * 0.22;
  p.y = 0.2 + mod(p.y - 0.2 + uT * (0.01 + semilla * 0.018) + sin(uT * 0.3 + s) * 0.04, 3.2);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  gl_PointSize = clamp(uTam * (0.55 + semilla * 0.9) / max(d, 0.1), 1.0, 7.0);
  float brillo = pow(0.5 + 0.5 * sin(uT * (0.5 + semilla) + s * 3.0), 3.0);
  float haz = smoothstep(-0.5, 2.0, p.y + p.x * 0.05) * (0.7 + 0.3 * sin(p.x * 0.9 + p.y * 1.7));   // franjas de sol
  vA = (0.3 + 0.7 * brillo) * haz * smoothstep(0.35, 1.0, d) * (1.0 - smoothstep(5.0, 9.0, d));
}`;
export const POLVO_F = /* glsl */`
varying float vA;
void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.15, 1.0, r)) * vA; if (a < 0.003) discard; gl_FragColor = vec4(vec3(1.0, 0.88, 0.7) * 0.95, a); }`;

// recorte (objeto decorativo u hojas): imagen con alfa, en sus colores
export const RECORTE_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
export const RECORTE_F = /* glsl */`
uniform sampler2D tMapa; uniform float uOpac, uExpo; varying vec2 vUv;
void main(){ vec4 c = texture2D(tMapa, vUv); if (c.a < 0.02) discard; gl_FragColor = vec4(c.rgb * uExpo, c.a * uOpac); }`;
export const SOMBRA_F = /* glsl */`
uniform float uOpac; varying vec2 vUv;
void main(){ float r = length(vUv - 0.5) * 2.0; float a = (1.0 - smoothstep(0.1, 1.0, r)) * uOpac; gl_FragColor = vec4(0.2, 0.12, 0.07, a); }`;

export const PASE_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// profundidad de campo: espiral dorada ponderada por el círculo de confusión de cada muestra
export const DOF_F = /* glsl */`
uniform sampler2D tColor, tProf; uniform vec2 uRes; uniform float uFoco, uApert, uCerca, uLejos, uMax, uN;
varying vec2 vUv;
float vista(vec2 uv){ float z = texture2D(tProf, uv).x; return uCerca * uLejos / (uLejos - z * (uLejos - uCerca)); }
float coc(float z){ return clamp(abs(1.0 / uFoco - 1.0 / z) * uApert, 0.0, uMax); }
void main(){
  float zc = vista(vUv), cc = coc(zc);
  vec3 acc = texture2D(tColor, vUv).rgb; float w = 1.0;
  // uN muestras (36; menos si el equipo va justo): la espiral se reparte igual en el mismo radio
  float ga = 2.39996;
  for (int i = 1; i < 36; i++){
    if (float(i) >= uN) break;
    float fi = float(i); float r = sqrt(fi / uN) * uMax;
    vec2 uv = vUv + vec2(cos(fi * ga), sin(fi * ga)) * r / uRes;
    float zs = vista(uv), cs = coc(zs);
    float k = smoothstep(r - 1.5, r + 0.5, zs < zc ? cs : min(cs, cc));
    acc += texture2D(tColor, uv).rgb * k; w += k;
  }
  gl_FragColor = vec4(acc / w, 1.0);
}`;
// imagen final: gradación cálida, viñeta y grano
export const FINAL_F = /* glsl */`
uniform sampler2D tBase; uniform vec2 uRes; uniform float uT, uVela, uOscuro, uOscuroD, uVert;
varying vec2 vUv;
// FXAA: suaviza los bordes dentados (aros finos de metal, cantos de columnas y arcos) sin tocar lo plano
vec3 fxaa(vec2 uv){
  vec2 px = 1.0 / uRes;
  vec3 cM = texture2D(tBase, uv).rgb;
  vec3 lw = vec3(0.299, 0.587, 0.114);
  float nw = dot(texture2D(tBase, uv + vec2(-1.0, -1.0) * px).rgb, lw), ne = dot(texture2D(tBase, uv + vec2(1.0, -1.0) * px).rgb, lw);
  float sw = dot(texture2D(tBase, uv + vec2(-1.0, 1.0) * px).rgb, lw), se = dot(texture2D(tBase, uv + vec2(1.0, 1.0) * px).rgb, lw);
  float m = dot(cM, lw);
  float lMin = min(m, min(min(nw, ne), min(sw, se))), lMax = max(m, max(max(nw, ne), max(sw, se)));
  if (lMax - lMin < max(0.04, lMax * 0.12)) return cM;
  vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float red = max((nw + ne + sw + se) * 0.03125, 0.0078125);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0) * px;
  vec3 A = 0.5 * (texture2D(tBase, uv - dir * 0.1667).rgb + texture2D(tBase, uv + dir * 0.1667).rgb);
  vec3 B = A * 0.5 + 0.25 * (texture2D(tBase, uv - dir * 0.5).rgb + texture2D(tBase, uv + dir * 0.5).rgb);
  float lB = dot(B, lw);
  return (lB < lMin || lB > lMax) ? A : B;
}
void main(){
  vec3 c = fxaa(vUv);
  // sombra suave donde va el texto (abajo a la izquierda; a la izquierda en el servicio, abajo en vertical): sin tarjetas
  float sl = smoothstep(0.85, 0.0, length((vUv - vec2(0.1, 0.18)) * vec2(1.0, 1.25)));
  float sd = uVert > 0.5 ? smoothstep(0.75, 0.0, length((vUv - vec2(0.5, 0.12)) * vec2(0.5, 1.15)))
                         : smoothstep(0.62, 0.0, length((vUv - vec2(0.08, 0.5)) * vec2(1.0, 0.6)));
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
export const LENTE_V = /* glsl */`
varying vec2 vUv; varying vec4 vClip; varying vec3 vN; varying vec3 vP;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vClip = projectionMatrix * viewMatrix * w; gl_Position = vClip; }`;
export const LENTE_F = /* glsl */`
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
export function cieloTarde() {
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
export function lienzoTravertino() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#dccab3'; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${150 + Math.random() * 60},${120 + Math.random() * 50},${90 + Math.random() * 40},${0.06 + Math.random() * 0.08})`; x.fillRect(0, Math.random() * 256, 512, 1 + Math.random() * 5); }
  for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(120,92,66,${0.2 + Math.random() * 0.3})`; x.beginPath(); x.ellipse(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 4, 0.6 + Math.random() * 1.2, 0, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// los materiales estándar escriben en el mismo espacio de color que las fotos (sRGB sin convertir)
export const enSRGB = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <colorspace_fragment>', 'gl_FragColor = sRGBTransferOETF( gl_FragColor );'); }; return m; };
export const conStencil = (m, ref) => Object.assign(m, { stencilWrite: true, stencilRef: ref, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
export const objetivo = (w, h, prof) => {
  const o = { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: true };
  if (prof) { const d = new THREE.DepthTexture(w, h); d.format = THREE.DepthStencilFormat; d.type = THREE.UnsignedInt248Type; o.depthTexture = d; }
  return new THREE.WebGLRenderTarget(w, h, o);
};

// cristal en pantalla: refracta lo ya dibujado detrás (desplazado por la normal), lo tiñe, lo esmerila si hace falta,
// refleja un cielo cálido y suma el brillo del sol. Con uAum > 1 amplía (lente). Lo tapa la escena opaca más cercana.
export const VIDRIO_V = /* glsl */`
varying vec4 vClip; varying vec3 vN; varying vec3 vP; varying vec2 vUv;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vClip = projectionMatrix * viewMatrix * w; gl_Position = vClip; }`;
export const VIDRIO_F = /* glsl */`
uniform sampler2D tBase, tNitido, tProf; uniform vec3 uTinte, uSol, uCentroW; uniform vec2 uRes, uCentroS;
uniform float uRefr, uEsm, uOpac, uAum, uNitido, uRadio;
varying vec4 vClip; varying vec3 vN; varying vec3 vP; varying vec2 vUv;
vec3 lee(vec2 uv){ return mix(texture2D(tBase, uv).rgb, texture2D(tNitido, uv).rgb, uNitido); }
void main(){
  vec2 s = vClip.xy / vClip.w * 0.5 + 0.5;
  if (gl_FragCoord.z > texture2D(tProf, s).x + 0.00003) discard;
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vP);
  vec3 Nv = normalize(mat3(viewMatrix) * N);
  vec2 off = -Nv.xy * uRefr;
  if (uAum > 1.001) {   // lente: amplía alrededor de su centro
    vec2 c0 = uCentroS;
    float r = clamp(length(vP - uCentroW) / uRadio, 0.0, 1.0);
    off += (s - c0) * (mix(1.0 / uAum, 1.0, pow(r, 3.0)) - 1.0);
  }
  vec3 c;
  if (uEsm > 0.0) { c = vec3(0.0); for (int i = 0; i < 10; i++){ float a = float(i) * 2.399; c += lee(s + off + vec2(cos(a), sin(a)) * uEsm * (0.3 + float(i) * 0.08) / uRes); } c /= 10.0; }
  else c = vec3(lee(s + off * 1.035).r, lee(s + off).g, lee(s + off * 0.965).b);
  c *= uTinte;
  float F = 0.04 + 0.96 * pow(1.0 - abs(dot(N, V)), 5.0);
  vec3 R = reflect(-V, N);
  vec3 cielo = mix(vec3(0.42, 0.34, 0.28), vec3(1.12, 1.02, 0.9), smoothstep(-0.25, 0.75, R.y));
  float spec = pow(max(dot(R, normalize(uSol)), 0.0), 160.0) * 2.2 + pow(max(dot(R, normalize(vec3(0.7, 0.5, 0.6))), 0.0), 60.0) * 0.35;
  c = mix(c, cielo, F * 0.8) + spec * vec3(1.0, 0.95, 0.86);
  gl_FragColor = vec4(c, uOpac);
}`;
// cielo de la terraza: atardecer cálido con el sol bajo y bruma en el horizonte
export const CIELO_F = /* glsl */`
uniform vec3 uSolDir; varying vec3 vP;
void main(){
  vec3 d = normalize(vP); float y = d.y;
  vec3 alto = vec3(0.56, 0.62, 0.72), medio = vec3(0.98, 0.78, 0.6), bajo = vec3(1.0, 0.86, 0.7);
  vec3 c = mix(bajo, medio, smoothstep(0.0, 0.12, y)); c = mix(c, alto, smoothstep(0.1, 0.6, y));
  float s = max(dot(d, normalize(uSolDir)), 0.0);
  c += vec3(1.0, 0.72, 0.42) * (pow(s, 6.0) * 0.45 + pow(s, 60.0) * 0.6) + vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, s) * 1.6;
  if (y < 0.0) c = mix(bajo, vec3(0.8, 0.7, 0.62), smoothstep(0.0, -0.2, y));
  gl_FragColor = vec4(c, 1.0);
}`;
export const CIELO_V = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// mar: degradado hacia el horizonte, reflejo dorado del sol con destellos que se mueven
export const MAR_F = /* glsl */`
uniform float uT; uniform vec3 uSolDir; varying vec3 vW;
${RUIDO}
void main(){
  vec3 V = normalize(vW - cameraPosition);
  float lejos = smoothstep(0.0, 0.25, -V.y);
  vec3 c = mix(vec3(0.93, 0.8, 0.66), vec3(0.3, 0.38, 0.42), lejos);
  vec2 q = vW.xz * 0.08 + vec2(uT * 0.02, uT * 0.013);
  float ola = fbm(q * vec2(1.0, 3.0)) * 0.6 + fbm(q * 4.0) * 0.4;
  vec3 S = normalize(uSolDir); float camino = exp(-pow((atan(V.x, -V.z) - atan(S.x, -S.z)) * 6.0, 2.0));
  c += vec3(1.0, 0.78, 0.5) * camino * smoothstep(0.55, 0.85, ola) * (1.0 - lejos * 0.6) * 0.9;
  c = mix(c, vec3(0.97, 0.84, 0.7), (1.0 - lejos) * 0.55);
  gl_FragColor = vec4(c, 1.0);
}`;
export const MUNDO_V = 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
// silueta lejana (colinas, cipreses): color de bruma que se aclara con la distancia
export const SILUETA_F = /* glsl */`
uniform vec3 uColor; uniform float uBruma; varying vec3 vW;
void main(){ gl_FragColor = vec4(mix(uColor, vec3(0.95, 0.82, 0.7), uBruma), 1.0); }`;
// obra enmarcada en la galería: imagen con leve paralaje interior y un barrido de luz al pasar el cursor
export const CUADRO_F = /* glsl */`
uniform sampler2D tMapa; uniform float uSobre, uT; uniform vec2 uMira; varying vec2 vUv;
void main(){
  vec2 uv = (vUv - 0.5) * (1.0 - 0.06 * uSobre) + 0.5 + uMira * 0.015 * uSobre;
  vec3 c = texture2D(tMapa, uv).rgb;
  float barrido = smoothstep(0.12, 0.0, abs(vUv.x + vUv.y * 0.4 - fract(uT * 0.35) * 2.0 + 0.3)) * uSobre;
  c += vec3(1.0, 0.92, 0.8) * barrido * 0.18;
  c *= 0.92 + 0.08 * uSobre;
  gl_FragColor = vec4(c, 1.0);
}`;
