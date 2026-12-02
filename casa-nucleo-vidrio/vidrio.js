// ============================================================
// vidrio.js — Casa Núcleo · lusion · el monograma CN como pieza de cristal (shader propio, sin add-ons).
//
//   const V = crearVidrio(THREE, renderer, { movil, entorno });
//   V.grupo                       Object3D con el CN (gíralo y muévelo desde fuera)
//   V.redimensiona(wDisp, hDisp)  tamaño en píxeles de dibujo (el mismo del fondo)
//   V.dibuja(camara, tFondo, rtDestino, { opacidad, inmersion, t })
//        1) caras traseras → rtDorso (normal de vista + profundidad lineal): 1 llamada
//        2) en rtDestino: el fondo ya dibujado (1 llamada), el cristal (1) y el oro (1)
//
// El cristal, por píxel (MUESTRAS longitudes de onda, 8 en escritorio y 3 en móvil, con IOR 1.47 ± dispersión):
//   refracta al entrar (normal de la cara de enfrente) → avanza el grosor real (profundidad de la cara trasera
//   menos la de enfrente, medido en la pasada de caras traseras) → lee la normal trasera donde sale el rayo →
//   refracta al salir (o refleja si hay reflexión total interna) → proyecta el punto a pantalla y lee el fondo
//   (fluido, tinta e imágenes ya dibujados). Cada muestra pesa con su color del espectro: arcoíris continuo en
//   los biseles, no tres fantasmas. Absorción de Beer-Lambert con el camino dentro del vidrio: la N tiñe vino y la
//   C olivo, leve. Los rayos que el bisel desvía mucho leen el entorno en vez del papel (bandas nítidas claras y
//   oscuras en los cantos). Fresnel de Schlick con el entorno PMREM (estudio tibio) y dos brillos especulares GGX muy
//   nítidos (llave arriba a la izquierda y contra a la derecha) que dibujan los cantos del bisel.
//   inmersion (0..1) añade ondulación de vidrio soplado y más dispersión cuando la cámara pasa a través.
// ============================================================
import { monogramaCN } from './piezas.js';

const VERT = /* glsl */`
attribute float letra;
varying vec3 vVista; varying vec3 vNormV; varying vec3 vMundo; varying vec3 vNormM; varying float vLetra;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vVista = mv.xyz;
  vNormV = normalize(normalMatrix * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vMundo = w.xyz;
  vNormM = normalize(mat3(modelMatrix) * normal);
  vLetra = letra;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG_DORSO = /* glsl */`
varying vec3 vVista; varying vec3 vNormV; varying vec3 vMundo; varying vec3 vNormM; varying float vLetra;
void main(){ gl_FragColor = vec4(normalize(vNormV), -vVista.z); }`;

const FRAG_VIDRIO = /* glsl */`
#include <common>
#include <cube_uv_reflection_fragment>
uniform sampler2D tFondo;
uniform sampler2D tDorso;
uniform sampler2D envMap;
uniform vec2 uRes;
uniform mat4 uProy;
uniform float uIor;
uniform float uDisp;
uniform float uFondoDist;
uniform float uGrosorMin;
uniform vec3 uAbsC;
uniform vec3 uAbsN;
uniform float uEnv;
uniform float uOpacidad;
uniform float uInmersion;
uniform float uT;
uniform float uCanto;
uniform float uEnvRefr;
uniform vec3 uLuz1; uniform vec3 uColLuz1;
uniform vec3 uLuz2; uniform vec3 uColLuz2;
varying vec3 vVista; varying vec3 vNormV; varying vec3 vMundo; varying vec3 vNormM; varying float vLetra;

vec2 proyecta(vec3 p){ vec4 c = uProy * vec4(p, 1.0); return c.xy / c.w * 0.5 + 0.5; }
vec3 espectro(float f){
  // f = 0 rojo … 1 violeta: tres lóbulos que se solapan (la suma por canal se normaliza al final)
  return clamp(vec3(1.5 - abs(f - 0.1) * 3.4, 1.5 - abs(f - 0.5) * 3.4, 1.5 - abs(f - 0.9) * 3.4), 0.0, 1.0);
}
float hs(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float rn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hs(i), hs(i + vec3(1, 0, 0)), f.x), mix(hs(i + vec3(0, 1, 0)), hs(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hs(i + vec3(0, 0, 1)), hs(i + vec3(1, 0, 1)), f.x), mix(hs(i + vec3(0, 1, 1)), hs(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float ggx(vec3 N, vec3 V, vec3 L, float r){
  vec3 H = normalize(V + L);
  float a = r * r, a2 = a * a, nh = max(dot(N, H), 0.0);
  float d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (3.14159 * d * d) * max(dot(N, L), 0.0);
}
void main(){
  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 V = normalize(vVista);
  vec3 N = normalize(vNormV);
  // vidrio soplado: ondulación muy leve en la cara (más fuerte al atravesar)
  float ond = 0.012 + uInmersion * 0.12;
  vec3 q = vMundo * 3.2 + vec3(0.0, 0.0, uT * 0.15);
  N = normalize(N + ond * vec3(rn(q) - 0.5, rn(q + 17.1) - 0.5, 0.0));
  float zf = -vVista.z;
  vec4 dor = texture2D(tDorso, suv);
  float th = dor.a > 0.0 ? max(dor.a - zf, uGrosorMin) : uGrosorMin;
  float disp = uDisp * (1.0 + uInmersion * 2.5);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 acc = vec3(0.0), wsum = vec3(0.0);
  float camino = 0.0;
  for (int i = 0; i < MUESTRAS; i++) {
    float f = (float(i) + jit) / float(MUESTRAS);
    float ior = uIor + disp * (f - 0.5);
    vec3 T1 = refract(V, N, 1.0 / ior);
    float largo = th / max(dot(T1, V), 0.3);
    vec3 P1 = vVista + T1 * largo;
    vec4 d2 = texture2D(tDorso, proyecta(P1));
    vec3 N2 = d2.a > 0.0 ? normalize(d2.xyz) : -N;
    vec3 T2 = refract(T1, -N2, ior);
    if (dot(T2, T2) < 1e-4) T2 = reflect(T1, -N2);
    vec3 P2 = P1 + T2 * uFondoDist;
    vec2 uvF = clamp(proyecta(P2), vec2(0.001), vec2(0.999));
    vec3 w = espectro(f);
    vec3 bg = texture2D(tFondo, uvF).rgb;
    // los rayos que el bisel dobla mucho ya no ven el papel: ven el estudio (paredes tibias, piso hondo, cajas
    // de luz). Eso dibuja los cantos con bandas claras y oscuras nítidas, como un cristal fotografiado.
    float desv = 1.0 - clamp(dot(T2, V), 0.0, 1.0);
    float wEnv = smoothstep(0.035, 0.22, desv);
    if (wEnv > 0.0) bg = mix(bg, textureCubeUV(envMap, normalize(inverseTransformDirection(T2, viewMatrix)), 0.06).rgb * uEnvRefr, wEnv);
    acc += bg * w; wsum += w;
    camino += largo;
  }
  vec3 refr = acc / max(wsum, vec3(1e-4));
  camino /= float(MUESTRAS);
  refr *= exp(-mix(uAbsC, uAbsN, vLetra) * camino * (1.0 + uInmersion * 1.3));   // dentro del cristal el tinte se nota
  // reflejo del estudio (fresnel) y brillos nítidos en los cantos
  vec3 Nw = normalize(inverseTransformDirection(N, viewMatrix));
  vec3 Vw = normalize(vMundo - cameraPosition);
  vec3 R = reflect(Vw, Nw);
  vec3 env = textureCubeUV(envMap, R, 0.035).rgb * uEnv;
  float cosT = clamp(dot(-V, N), 0.0, 1.0);
  float F = 0.04 + 0.96 * pow(1.0 - cosT, 5.0);
  vec3 spec = (uColLuz1 * ggx(Nw, -Vw, normalize(uLuz1), 0.16) + uColLuz2 * ggx(Nw, -Vw, normalize(uLuz2), 0.2)) * (0.15 + 0.85 * F);
  spec = min(spec, vec3(30.0));
  // canto hondo: donde la luz entra rasante el vidrio grueso se oscurece con el color de su letra
  float rasante = pow(1.0 - cosT, 2.2);
  vec3 hondo = mix(vec3(0.20, 0.17, 0.10), vec3(0.16, 0.02, 0.06), vLetra);
  refr = mix(refr, hondo, rasante * uCanto);
  vec3 col = refr * (1.0 - F) + env * F + spec;
  vec3 fondo = texture2D(tFondo, suv).rgb;
  gl_FragColor = vec4(mix(fondo, col, uOpacidad), 1.0);
}`;

const VERT_PASE = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG_COPIA = /* glsl */`
uniform sampler2D tFondo; varying vec2 vUv;
void main(){ gl_FragColor = vec4(texture2D(tFondo, vUv).rgb, 1.0); }`;

export function crearVidrio(THREE, renderer, { movil = false, entorno, ancho = 2.6 } = {}) {
  // ---------- geometría: C y N (caras + cantos) en una sola malla con atributo "letra"; detalles en oro ----------
  const cn = monogramaCN({ ancho, grosor: 0.30, escala: movil ? 1.25 : 1.7, bisel: 0.042, biselGrueso: 0.08, biselOffset: -0.014, segBisel: movil ? 4 : 7, curvas: 16 });
  const partes = [[cn.C.caras, 0], [cn.C.cantos, 0], [cn.N.caras, 1], [cn.N.cantos, 1]];
  const n = partes.reduce((s, [g]) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), let_ = new Float32Array(n);
  let o = 0;
  for (const [g, l] of partes) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); let_.fill(l, o, o + c); o += c;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('letra', new THREE.BufferAttribute(let_, 1));
  geo.computeBoundingSphere();

  // ---------- targets ----------
  const ext = renderer.extensions;
  const hdr = renderer.capabilities.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
  const tipo = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rtDorso = new THREE.WebGLRenderTarget(1, 1, { type: tipo, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, generateMipmaps: false });

  // ---------- materiales ----------
  const img = entorno.image || {};
  const altoEnv = img.height || 1024;
  const maxMip = Math.log2(altoEnv) - 2;
  const defEnv = {
    ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(Math.pow(2, maxMip), 7 * 16))).toFixed(8),
    CUBEUV_TEXEL_HEIGHT: (1 / altoEnv).toFixed(8), CUBEUV_MAX_MIP: maxMip.toFixed(1),
  };
  const matDorso = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG_DORSO, side: THREE.BackSide, toneMapped: false });
  const U = {
    tFondo: { value: null }, tDorso: { value: rtDorso.texture }, envMap: { value: entorno },
    uRes: { value: new THREE.Vector2(1, 1) }, uProy: { value: new THREE.Matrix4() },
    uIor: { value: 1.47 }, uDisp: { value: movil ? 0.08 : 0.11 }, uFondoDist: { value: 2.2 }, uGrosorMin: { value: 0.02 },
    // absorción por unidad de largo: N vino (se come verde y algo de azul), C olivo (se come azul y algo de rojo)
    uAbsN: { value: new THREE.Vector3(0.06, 0.5, 0.24) }, uAbsC: { value: new THREE.Vector3(0.2, 0.1, 0.45) },
    uEnv: { value: 1.0 }, uEnvRefr: { value: 0.95 }, uCanto: { value: 0.45 }, uOpacidad: { value: 1 }, uInmersion: { value: 0 }, uT: { value: 0 },
    uLuz1: { value: new THREE.Vector3(-0.45, 0.75, 0.55) }, uColLuz1: { value: new THREE.Vector3(1.0, 0.93, 0.82).multiplyScalar(1.6) },
    uLuz2: { value: new THREE.Vector3(0.85, 0.25, -0.35) }, uColLuz2: { value: new THREE.Vector3(1.0, 0.8, 0.85).multiplyScalar(1.1) },
  };
  const matVidrio = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG_VIDRIO, uniforms: U, toneMapped: false,
    defines: { MUESTRAS: movil ? 3 : 8, ...defEnv },
  });
  const matOro = new THREE.MeshStandardMaterial({ color: 0xcaa25e, metalness: 1, roughness: 0.2, envMap: entorno, envMapIntensity: 1.5 });

  const vidrio = new THREE.Mesh(geo, matVidrio);
  const oro = new THREE.Mesh(cn.detalles, matOro);
  const grupo = new THREE.Group();
  grupo.add(vidrio, oro);
  // centro visual del monograma (para girarlo sobre sí mismo)
  const centro = new THREE.Vector3(0, (cn.pie + cn.pie + cn.alto) / 2, 0);
  vidrio.position.copy(centro).multiplyScalar(-1); oro.position.copy(vidrio.position);

  const escena = new THREE.Scene();
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const matCopia = new THREE.ShaderMaterial({ vertexShader: VERT_PASE, fragmentShader: FRAG_COPIA, uniforms: { tFondo: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false });
  const fondo = new THREE.Mesh(tri, matCopia); fondo.frustumCulled = false; fondo.renderOrder = -10;
  escena.add(fondo, grupo);

  // punto de la diagonal de la N (coordenadas del grupo), por donde pasa la cámara
  const k = ancho / 693;
  const diagonal = new THREE.Vector3((391 - 346.5) * k, -(351.5 - 293.5) * k, 0.15).sub(centro);   // cara de enfrente: z = grosor / 2

  const V = {
    grupo, vidrio, oro, U, rtDorso, diagonal, ancho,
    redimensiona(w, h) { rtDorso.setSize(w, h); U.uRes.value.set(w, h); },
    dibuja(camara, tFondo, destino, { opacidad = 1, inmersion = 0, t = 0 } = {}) {
      const ac = renderer.autoClear;
      renderer.autoClear = true;
      U.uOpacidad.value = opacidad; U.uInmersion.value = inmersion; U.uT.value = t;
      U.tFondo.value = tFondo; matCopia.uniforms.tFondo.value = tFondo;
      U.uProy.value.copy(camara.projectionMatrix);
      // 1) caras traseras
      fondo.visible = false; oro.visible = false; vidrio.material = matDorso;
      const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(rtDorso); renderer.render(escena, camara);
      renderer.setClearColor(cc, ca);
      // 2) fondo + cristal + oro
      fondo.visible = true; oro.visible = true; vidrio.material = matVidrio;
      renderer.setRenderTarget(destino); renderer.render(escena, camara);
      renderer.autoClear = ac;
    },
    dispose() { geo.dispose(); cn.detalles.dispose(); tri.dispose(); rtDorso.dispose(); [matDorso, matVidrio, matOro, matCopia].forEach((m) => m.dispose()); },
  };
  return V;
}
