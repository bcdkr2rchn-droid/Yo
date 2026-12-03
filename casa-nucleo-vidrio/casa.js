// ============================================================
// casa.js — Casa Núcleo · la casa navegable. Recorrido completo:
//   entrada → Diagnóstico (lupa) → Estrategia (brújula) → Branding (muestrario) → Diseño web (computadora y teléfono)
//   → SEO (binoculares) → Marketing (megáfono) → Galería (trabajos) → Terraza (contacto)
//
// Un solo canvas WebGL y un único espacio 3D:
//   · un pórtico largo con un muro de arcos; cada arco es un portal (stencil) hacia una foto de la casa reconstruida en
//     profundidad (Depth Anything V2 + relleno LaMa: capa de fondo y de frente desplazadas por su mapa, proyectadas
//     desde la cámara original de la foto). Tres muros transversales con un arco dividen el pórtico en salas: la cámara
//     los atraviesa al pasar de una sala a otra.
//   · los seis objetos de los servicios (objetos.js) tienen piezas independientes, cada una con su animación; sus cristales
//     refractan en pantalla lo que hay detrás (se ve la arquitectura a través de ellos).
//   · la mesa de Branding (foto cenital de materiales), la galería con trabajos propios y la terraza al atardecer.
//   · luz de sol con sombras de hojas que se mecen, piso de travertino que refleja, profundidad de campo y el CN de cristal.
// La cámara sigue una curva 3D según el avance (estado.p, que mueve la navegación por pasos de index.html) y responde al cursor.
//
//   const casa = await arrancaCasa({ canvas, reduce, progreso, tam })
//   casa.estado = { p, foco, focoId, sobre, mx, my, vela }   ← la interfaz escribe aquí
//   const info = casa.cuadro(t, dt)                          ← en el mismo tick de GSAP: dibuja y devuelve qué hay en pantalla
// ============================================================
import * as THREE from 'three';
import { crearVidrio } from './vidrio.js';
import { creaObjetos } from './objetos.js';
import {
  ARQ_V, ARQ_F, CAPA_V, CAPA_F, RECORTE_V, RECORTE_F, SOMBRA_F, PASE_V, DOF_F, FINAL_F, VIDRIO_V, VIDRIO_F,
  CIELO_V, CIELO_F, MAR_F, MUNDO_V, SILUETA_F, CUADRO_F, POLVO_V, POLVO_F, cieloTarde, lienzoTravertino, enSRGB, conStencil, objetivo,
} from './casa-sombreadores.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const facil = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const V3 = (a) => new THREE.Vector3(...a);

// ---------- el lugar ----------
const MURO_Z = -4.0, MURO_E = 0.5, MURO_FIN = 27.6;
const ARCO = { ancho: 2.4, arranque: 2.4 };
const BAHIAS = [
  // c: cámara original de la foto (desde ahí se ve exactamente la foto) · cerca/lejos: profundidad en metros
  { id: 'corredor', x: 0.0, c: [0.0, 1.6, 0.3], cerca: 5.0, lejos: 40, fov: 54, ras: [0.2, 0.42] },
  { id: 'pedestal', x: 3.4, c: [3.4, 1.5, 0.3], cerca: 5.0, lejos: 15, fov: 56, ras: [0.2, 0.42] },
  { id: 'vidrio', x: 6.8, c: [6.8, 1.55, 0.3], cerca: 5.0, lejos: 22, fov: 54, ras: [0.2, 0.42] },
  { id: 'escritorio', x: 13.6, c: [13.6, 1.5, 0.3], cerca: 5.0, lejos: 20, fov: 54, ras: [0.2, 0.42] },
  { id: 'estudio', x: 17.0, c: [17.0, 1.5, 0.3], cerca: 5.0, lejos: 20, fov: 54, ras: [0.2, 0.42] },
];
const CRUCES = [8.7, 18.6, MURO_FIN];                       // muros transversales: se cruzan por su arco
const ARCO_CRUCE = { z: -0.55, ancho: 2.9, arranque: 2.5 };
const TERRAZA = { arcos: [29.6, 32.8, 36.0], z: -6.5, ancho: 2.7, arranque: 2.7, sol: [0.55, 0.1, -0.83] };

// estaciones (una por espacio) y los puntos de paso entre ellas: giros y cruces de arcos
const ESTACIONES = [
  { id: 'entrada', pos: [0.15, 1.62, 0.4], mira: [0.05, 1.95, -6] },
  { id: 'diagnostico', pos: [3.4, 1.5, -0.85], mira: [3.4, 1.32, -6] },
  { id: 'estrategia', pos: [6.8, 1.52, -0.7], mira: [6.72, 1.55, -6] },
  { id: 'branding', pos: [10.55, 2.12, 0.25], mira: [10.35, 0.98, -2.5] },
  { id: 'web', pos: [13.6, 1.52, -0.75], mira: [13.62, 1.42, -6] },
  { id: 'seo', pos: [17.0, 1.52, -0.75], mira: [16.95, 1.48, -6] },
  { id: 'marketing', pos: [20.1, 1.56, -0.35], mira: [20.75, 1.5, -5] },
  { id: 'galeria', pos: [23.75, 1.62, -0.1], mira: [23.7, 1.66, -6] },
  { id: 'terraza', pos: [30.7, 1.68, -0.3], mira: [33.4, 1.7, -10] },
];
const PASOS = [
  [[[1.5, 1.56, -0.3], [2.6, 1.5, -6]]],
  [[[5.1, 1.52, -0.42], [6.0, 1.45, -6]]],
  [[[8.0, 1.6, -0.55], [9.3, 1.5, -3.2]], [[8.75, 1.7, -0.55], [9.9, 1.3, -3.1]], [[9.6, 1.95, -0.2], [10.2, 1.05, -2.7]]],
  [[[11.95, 1.85, -0.3], [12.9, 1.35, -6]]],
  [[[15.3, 1.52, -0.42], [16.2, 1.45, -6]]],
  [[[17.95, 1.55, -0.55], [19.3, 1.5, -4]], [[18.65, 1.58, -0.55], [19.9, 1.5, -4.2]], [[19.3, 1.56, -0.45], [20.45, 1.5, -4.6]]],
  [[[22.0, 1.6, -0.3], [22.9, 1.62, -6]]],
  [[[26.6, 1.62, -0.5], [28.0, 1.62, -3.2]], [[27.65, 1.64, -0.55], [29.6, 1.64, -4.5]], [[28.8, 1.66, -0.45], [31.6, 1.66, -7.5]]],
];

// galería: trabajos propios de Casa Núcleo (las escenas de casanucleo.com)
export const OBRAS = [
  { id: 'obra-brujula', img: 'escena-brujula-chica', x: 23.5 },
  { id: 'obra-web', img: 'escena-web-chica', x: 24.75 },
  { id: 'obra-esencia', img: 'escena-esencia-chica', x: 26.0 },
];

export async function arrancaCasa({ canvas, reduce = false, progreso = () => {}, tam = null } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: true }); } catch (e) { return null; }
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return null; }
  renderer.setClearColor(0x3a2a20, 1);
  const anis = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // ---------- carga (texturas, capas de las fotos y tipografías, en paralelo) ----------
  const gestor = new THREE.LoadingManager(); gestor.onProgress = (u, a, b) => progreso(0.04 + 0.86 * a / b);
  const tl = new THREE.TextureLoader(gestor);
  // navegadores que no decodifican WebP (p. ej. el Modo de aislamiento de iOS): copias JPEG / PNG en assets/alt/
  const webp = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.width === 1); i.onerror = () => ok(false); i.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'; setTimeout(() => ok(false), 3000); });
  const alterna = (u) => u.replace(/^assets\/(casa|objetos|galeria)\/(.+)\.webp$/, (m, d, n) => `assets/alt/${d}/${n}.${d === 'objetos' || /-frente$|^hojas-/.test(n) ? 'png' : 'jpg'}`);
  const vacia = () => { const t = new THREE.DataTexture(new Uint8Array([150, 128, 104, 0]), 1, 1); t.needsUpdate = true; return t; };
  // una imagen que no carga no detiene la casa: se prueba su copia y, si tampoco, queda vacía
  const carga = (u, opc = {}) => new Promise((ok) => {
    const listo = (t) => { t.anisotropy = anis; Object.assign(t, opc); ok(t); };
    const falta = () => { console.warn('Casa Núcleo: no se pudo cargar', u); listo(vacia()); };
    const a = alterna(u), primero = webp ? u : a;
    tl.load(primero, listo, undefined, () => (primero !== a ? tl.load(a, listo, undefined, falta) : falta()));
  });
  const lineal = { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  // tipografías para la pantalla del ordenador y del teléfono (la portada del sitio)
  const fuentes = Promise.race([Promise.all(['400 64px "Cormorant Garamond"', 'italic 400 64px "Cormorant Garamond"', '500 20px Montserrat', '400 20px Montserrat'].map((f) => document.fonts.load(f))), new Promise((ok) => setTimeout(ok, 4000))]).catch(() => {});
  const [hojasT, texB, sprites, decorT, obrasT, mesaT] = await Promise.all([
    carga('assets/casa/sombra-hojas.webp', { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }),
    Promise.all(BAHIAS.map((b) => Promise.all([carga(`assets/casa/${b.id}-fondo.webp`), carga(`assets/casa/${b.id}-fondo-prof.png`, lineal), carga(`assets/casa/${b.id}-frente.webp`), carga(`assets/casa/${b.id}-frente-prof.png`, lineal), carga(`assets/casa/${b.id}-difusa.webp`, lineal)]))),
    Promise.all(['hojas-olivo', 'hojas-vino-izq', 'hojas-vino-der', 'hojas-olivo-der'].map((n) => carga(`assets/casa/${n}.webp`))),
    Promise.all(['olivo', 'farol', 'lampara', 'libros', 'jarron', 'escultura'].map((n) => carga(`assets/objetos/${n}.webp`))),
    Promise.all(OBRAS.map((o) => carga(`assets/galeria/${o.img}.webp`))),
    carga('assets/casa/mesa-materiales.webp'),
    fuentes,
  ]);
  const [tOlivoI, tVinoI, tVinoD, tOlivoD] = sprites;
  const [tOlivo, tFarol, tLampara, tLibros, tJarron, tEscultura] = decorT;
  progreso(0.92);

  const escena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 600);
  const SOL = new THREE.Vector3(-0.55, 0.6, 0.6);
  // luz para los objetos (los muros y las fotos llevan su luz en el sombreador)
  escena.add(new THREE.HemisphereLight(0xfff1de, 0x5b4030, 0.65));
  const sol = new THREE.DirectionalLight(0xfff0da, 1.35); sol.position.copy(SOL).multiplyScalar(10); escena.add(sol);

  // ---------- reflejo del piso ----------
  const camEsp = new THREE.PerspectiveCamera(); const espejoM = new THREE.Matrix4(); let rtEsp = null;

  // ---------- arquitectura: muro de arcos, muros transversales, piso, terraza ----------
  const materiales = [];
  const arq = (tipo, o = {}) => {
    const m = new THREE.ShaderMaterial({
      vertexShader: ARQ_V, fragmentShader: ARQ_F,
      uniforms: { uSol: { value: SOL }, tHojas: { value: hojasT }, tEspejo: { value: null }, uEspejoM: { value: espejoM }, uEspejo: { value: 0 }, uT: { value: 0 }, uTipo: { value: tipo }, uMuroZ: { value: MURO_Z }, uAmb: { value: o.amb ?? 1 }, uSolK: { value: o.sol ?? 1 }, uHojasK: { value: o.hojas ?? 1 } },
    });
    materiales.push(m); return m;
  };
  const matEstuco = arq(0), matPiso = arq(1), matUmbral = arq(2);
  const arcoPath = (x, abajo, a = ARCO) => {
    const r = a.ancho / 2, h = new THREE.Path();
    h.moveTo(x - r, abajo); h.lineTo(x - r, a.arranque); h.absarc(x, a.arranque, r, Math.PI, 0, true); h.lineTo(x + r, abajo); h.closePath();
    return h;
  };
  const muroCon = (desde, hasta, alto, huecos) => {
    const f = new THREE.Shape(); f.moveTo(desde, -0.3); f.lineTo(hasta, -0.3); f.lineTo(hasta, alto); f.lineTo(desde, alto); f.closePath();
    huecos.forEach((h) => f.holes.push(h));
    return new THREE.ExtrudeGeometry(f, { depth: MURO_E, bevelEnabled: false, curveSegments: 72 });
  };
  const muro = new THREE.Mesh(muroCon(-9, MURO_FIN, 8, BAHIAS.map((b) => arcoPath(b.x, -0.15))), matEstuco);
  muro.position.z = MURO_Z - MURO_E; escena.add(muro);
  const matCruce = arq(0, { amb: 1.6 });   // en los muros transversales rebota la luz del piso
  for (const x of CRUCES) {   // el muro transversal se dibuja en (z, y) y se gira para quedar perpendicular al pórtico
    const g = muroCon(-4.6, 4.6, 8, [arcoPath(-ARCO_CRUCE.z, -0.15, ARCO_CRUCE)]);
    const m = new THREE.Mesh(g, matCruce); m.rotation.y = Math.PI / 2; m.position.x = x - MURO_E / 2; escena.add(m);
  }
  const pisoP = new THREE.Mesh(new THREE.PlaneGeometry(MURO_FIN + 12, 9.2), matPiso);
  pisoP.rotation.x = -Math.PI / 2; pisoP.position.set((MURO_FIN - 12) / 2 + 0.15, 0, MURO_Z - MURO_E + 4.6); escena.add(pisoP);
  const pisoT = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 11.4), matPiso);
  pisoT.rotation.x = -Math.PI / 2; pisoT.position.set(MURO_FIN + 6.2, 0, -1.0); escena.add(pisoT);
  const pisos = [pisoP, pisoT];
  for (const b of BAHIAS) {
    const u = new THREE.Mesh(new THREE.BoxGeometry(ARCO.ancho + 0.02, 0.06, MURO_E + 0.12), matUmbral);
    u.position.set(b.x, 0.03, MURO_Z - MURO_E / 2 + 0.04); escena.add(u);
  }
  // terraza: arcada abierta al mar, con antepecho en cada arco, y muro de cierre a la derecha
  const arcadaT = new THREE.Mesh(muroCon(MURO_FIN + 0.25, 39.5, 7, TERRAZA.arcos.map((x) => arcoPath(x, -0.15, TERRAZA))), matEstuco);
  arcadaT.position.z = TERRAZA.z - MURO_E; escena.add(arcadaT);
  for (const x of TERRAZA.arcos) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(TERRAZA.ancho + 0.02, 0.95, MURO_E + 0.1), matUmbral); a.position.set(x, 0.475, TERRAZA.z - MURO_E / 2); escena.add(a);
  }
  const cierre = new THREE.Mesh(new THREE.BoxGeometry(MURO_E, 7, 11), matEstuco); cierre.position.set(39.5, 3.2, -1.2); escena.add(cierre);

  // cielo, mar, colinas y cipreses (solo se ven desde la terraza)
  const uTiempo = { value: 0 };
  const solDir = V3(TERRAZA.sol);
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({ vertexShader: CIELO_V, fragmentShader: CIELO_F, side: THREE.BackSide, depthWrite: false, uniforms: { uSolDir: { value: solDir } } }));
  cielo.position.set(34, 0, -10); cielo.renderOrder = -5; escena.add(cielo);
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(900, 500), new THREE.ShaderMaterial({ vertexShader: MUNDO_V, fragmentShader: MAR_F, uniforms: { uT: uTiempo, uSolDir: { value: solDir } } }));
  mar.rotation.x = -Math.PI / 2; mar.position.set(34, -6, -260); escena.add(mar);
  const silueta = (puntos, z, color, bruma) => {
    const f = new THREE.Shape(); f.moveTo(puntos[0][0], -8); puntos.forEach(([x, y]) => f.lineTo(x, y)); f.lineTo(puntos[puntos.length - 1][0], -8); f.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(f, 2), new THREE.ShaderMaterial({ vertexShader: MUNDO_V, fragmentShader: SILUETA_F, uniforms: { uColor: { value: new THREE.Color(...color) }, uBruma: { value: bruma } } }));
    m.position.z = z; escena.add(m); return m;
  };
  const cresta = (x0, x1, base, amp, semilla, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n, u = i / n; return [x, base + amp * (0.55 * Math.sin(u * 5.1 + semilla) + 0.3 * Math.sin(u * 13.7 + semilla * 2) + 0.15 * Math.sin(u * 31 + semilla * 3) + 0.4)]; });
  silueta(cresta(-160, 260, -2, 16, 1.3), -330, [0.62, 0.52, 0.5], 0.55);
  silueta(cresta(-60, 200, -3.5, 9, 4.2), -200, [0.46, 0.4, 0.36], 0.4);
  const cipres = new THREE.ShaderMaterial({ vertexShader: MUNDO_V, fragmentShader: SILUETA_F, uniforms: { uColor: { value: new THREE.Color(0.24, 0.26, 0.17) }, uBruma: { value: 0.52 } } });
  const geoC = new THREE.SphereGeometry(1, 16, 12);
  [[52, -120, 6.5], [55, -124, 8], [58, -118, 5.5], [70, -150, 7], [73, -154, 9]].forEach(([x, z, h]) => {
    const c = new THREE.Mesh(geoC, cipres); c.scale.set(h * 0.12, h, h * 0.12); c.position.set(x, -6 + h * 0.9, z); escena.add(c);
  });

  // ---------- las fotos en profundidad: cada arco es un portal hacia su foto ----------
  const capas = {}, tuneles = [];
  BAHIAS.forEach((b, i) => {
    const ref = i + 1;
    const portal = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(arcoPath(b.x, 0.02).getPoints(72)), 1),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: ref, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
    portal.position.z = MURO_Z - MURO_E + 0.005; portal.renderOrder = 1; escena.add(portal);
    const [tF, dF, tN, dN, tD] = texB[i];
    const tanV = Math.tan(THREE.MathUtils.degToRad(b.fov / 2)), tanH = tanV * tF.image.width / tF.image.height;
    const grupo = new THREE.Group(); grupo.position.set(...b.c); escena.add(grupo);
    const geo = new THREE.PlaneGeometry(1, 1, 160, 284);
    const mat = (t, d, alfa) => conStencil(new THREE.ShaderMaterial({
      vertexShader: CAPA_V, fragmentShader: CAPA_F, transparent: alfa, depthWrite: true, extensions: { derivatives: true },
      uniforms: { tMapa: { value: t }, tProf: { value: d }, uCerca: { value: b.cerca }, uLejos: { value: b.lejos }, uTan: { value: new THREE.Vector2(tanH, tanV) },
        uLuz: { value: 0 }, uLuzPos: { value: new THREE.Vector3() }, uExpo: { value: 1 }, uAlfa: { value: alfa ? 1 : 0 }, uRas: { value: alfa ? b.ras[1] : b.ras[0] }, uCd: { value: V3(b.c) } },
    }), ref);
    const fondo = new THREE.Mesh(geo, mat(tF, dF, false)), frente = new THREE.Mesh(geo, mat(tN, dN, true));
    fondo.frustumCulled = frente.frustumCulled = false; fondo.renderOrder = 2; frente.renderOrder = 3;
    grupo.add(fondo, frente);
    const telon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), conStencil(new THREE.ShaderMaterial({ vertexShader: RECORTE_V, fragmentShader: RECORTE_F, uniforms: { tMapa: { value: tD }, uOpac: { value: 1 }, uExpo: { value: 0.92 } } }), ref));
    const Zt = b.lejos * 0.97; telon.scale.set(tanH * Zt * 2 * 2.6, tanV * Zt * 2 * 1.6, 1); telon.position.set(0, 0, -Zt); telon.renderOrder = 2;
    grupo.add(telon);
    // paredes del vano a lo largo de los rayos de la cámara de la foto: desde ella no se ven; de lado tapan lo que la foto no muestra
    const borde = arcoPath(b.x, 0.02).getPoints(48).map((v) => new THREE.Vector3(v.x, v.y, MURO_Z - MURO_E + 0.01));
    const cd = V3(b.c), pos = [];
    const lejos = (v) => cd.clone().add(v.clone().sub(cd).multiplyScalar((b.lejos * 1.15) / (cd.z - v.z)));
    for (let k = 0; k < borde.length; k++) {
      const a = borde[k], c = borde[(k + 1) % borde.length], a2 = lejos(a), c2 = lejos(c);
      pos.push(...a.toArray(), ...c.toArray(), ...c2.toArray(), ...a.toArray(), ...c2.toArray(), ...a2.toArray());
    }
    const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gt.computeVertexNormals();
    const tunel = new THREE.Mesh(gt, conStencil(arq(0, { amb: 1.55, hojas: 0 }), ref)); tunel.material.side = THREE.DoubleSide; tunel.renderOrder = 2; escena.add(tunel);
    capas[b.id] = { grupo, fondo, frente, telon, tunel, portal, b, tanH, tanV };
  });
  const enFoto = (id, u, v, d) => {
    const { b, tanH, tanV } = capas[id];
    const Z = 1 / lerp(1 / b.lejos, 1 / b.cerca, d);
    return new THREE.Vector3(b.c[0] + (u * 2 - 1) * tanH * Z, b.c[1] + ((1 - v) * 2 - 1) * tanV * Z, b.c[2] - Z);
  };

  // ---------- recortes: objetos decorativos integrados y hojas de primer plano ----------
  const recorte = (t, alto, { expo = 1 } = {}) => {
    const a = t.image.width / t.image.height, g = new THREE.PlaneGeometry(alto * a, alto); g.translate(0, alto / 2, 0);
    return new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RECORTE_V, fragmentShader: RECORTE_F, transparent: true, depthWrite: false, uniforms: { tMapa: { value: t }, uOpac: { value: 1 }, uExpo: { value: expo } } }));
  };
  const sombraC = (w, d, o = 0.5) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.ShaderMaterial({ vertexShader: RECORTE_V, fragmentShader: SOMBRA_F, transparent: true, depthWrite: false, uniforms: { uOpac: { value: o } } })); m.rotation.x = -Math.PI / 2; return m; };
  const decor = [];
  const ponDecor = (t, alto, x, y, z, sw, sd, expo = 0.95) => {
    const m = recorte(t, alto, { expo }); m.position.set(x, y, z); m.renderOrder = 5; escena.add(m); decor.push(m);
    const s = sombraC(sw, sd); s.position.set(x + 0.06, y + 0.004, z + 0.04); s.renderOrder = 4; escena.add(s);
  };
  ponDecor(tOlivo, 2.0, -1.78, 0, -3.3, 1.25, 0.65);
  ponDecor(tFarol, 0.6, 1.78, 0, -3.4, 0.5, 0.26);
  ponDecor(tJarron, 1.25, 21.25, 0, -3.35, 0.7, 0.36);
  ponDecor(tEscultura, 0.95, 38.2, 0.95, -6.25, 0.6, 0.3);
  ponDecor(tOlivo, 2.2, 28.75, 0, -5.4, 1.3, 0.7);
  // columnas que barren la imagen al pasar
  const matCol = arq(2, { sol: 0.45, amb: 0.85 });
  for (const x of [1.78, 11.95, 22.0 - 0.9]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 4.6, 64, 1), matCol); c.position.set(x, 2.3, -1.45); escena.add(c);
    const bsa = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.16, 64), matCol); bsa.position.set(x, 0.08, -1.45); escena.add(bsa);
  }

  // mesa de Branding: losa de travertino con la foto cenital de materiales encima
  const MESA = { x: 10.7, y: 0.8, z: -2.45, w: 2.3, d: 1.3 };
  const losa = new THREE.Mesh(new THREE.BoxGeometry(MESA.w + 0.08, 0.16, MESA.d + 0.08), matUmbral); losa.position.set(MESA.x, MESA.y - 0.08, MESA.z); escena.add(losa);
  { const p = new THREE.Mesh(new THREE.BoxGeometry(1.5, MESA.y - 0.16, 0.7), matUmbral); p.position.set(MESA.x, (MESA.y - 0.16) / 2, MESA.z); escena.add(p); }
  const tapa = new THREE.Mesh(new THREE.PlaneGeometry(MESA.w, MESA.w * mesaT.image.height / mesaT.image.width), new THREE.ShaderMaterial({ vertexShader: RECORTE_V, fragmentShader: RECORTE_F, uniforms: { tMapa: { value: mesaT }, uOpac: { value: 1 }, uExpo: { value: 1.02 } } }));
  tapa.rotation.x = -Math.PI / 2; tapa.position.set(MESA.x, MESA.y + 0.002, MESA.z); escena.add(tapa);
  ponDecor(tLampara, 0.62, MESA.x - 0.95, MESA.y, MESA.z - 0.45, 0.4, 0.2);
  ponDecor(tLibros, 0.32, MESA.x + 0.9, MESA.y, MESA.z - 0.38, 0.45, 0.22);
  const sombraMuestra = sombraC(0.8, 0.5, 0.42); sombraMuestra.position.set(MESA.x + 0.35, MESA.y + 0.006, MESA.z + 0.08); escena.add(sombraMuestra);

  // primer plano: hojas muy cerca de la cámara (ya desenfocadas en su imagen)
  const primerPlano = new THREE.Scene();
  [
    { t: tOlivoI, alto: 1.55, pos: [-1.55, 2.5, -0.55], rot: -0.06 },
    { t: tVinoD, alto: 0.8, pos: [1.15, -0.12, -0.5], rot: 0 },
    { t: tOlivoD, alto: 1.1, pos: [2.0, 2.6, -1.6], rot: 0.08 },
    { t: tVinoI, alto: 0.95, pos: [4.6, -0.12, -0.9], rot: -0.1 },
    { t: tOlivoI, alto: 1.2, pos: [15.25, 2.75, -1.2], rot: 0.35 },
    { t: tVinoD, alto: 0.9, pos: [18.1, -0.1, -0.2], rot: 0.05 },
    { t: tOlivoD, alto: 1.3, pos: [26.9, 2.65, -0.9], rot: -0.12 },
    { t: tVinoI, alto: 1.05, pos: [29.2, -0.1, -1.2], rot: 0.05 },
  ].forEach((h) => { const m = recorte(h.t, h.alto, { expo: 0.8 }); m.position.set(...h.pos); m.rotation.z = h.rot; primerPlano.add(m); });

  // polvo en la luz: motas finas que flotan despacio por el pórtico y titilan al girar (el desenfoque las vuelve destellos)
  const polvo = (() => {
    const N = 1400, pos = new Float32Array(N * 3), sem = new Float32Array(N);
    let k = 7; const az = () => ((k = (k * 16807) % 2147483647) / 2147483647);   // siempre las mismas posiciones
    for (let i = 0; i < N; i++) { pos[i * 3] = -2 + az() * 31; pos[i * 3 + 1] = 0.2 + az() * 3.2; pos[i * 3 + 2] = -3.7 + az() * 4.5; sem[i] = az(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('semilla', new THREE.BufferAttribute(sem, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: POLVO_V, fragmentShader: POLVO_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uTam: { value: 7 }, uSol: { value: SOL } } });
    materiales.push(m);
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; escena.add(p); return p;
  })();

  // ---------- reflejos: el corredor alrededor y un cielo de tarde ----------
  const escEnv = new THREE.Scene(); const cieloE = cieloTarde(); escEnv.background = cieloE;
  const anillo = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 9, 48, 1, true), new THREE.MeshBasicMaterial({ map: texB[0][0], side: THREE.BackSide, color: new THREE.Color(1.3, 1.22, 1.12) }));
  anillo.position.y = -1.5; escEnv.add(anillo);
  const pm = new THREE.PMREMGenerator(renderer); const entorno = pm.fromScene(escEnv, 0.02).texture; pm.dispose(); cieloE.dispose();
  escena.environment = entorno;
  if (/[?&]prueba/.test(location.search)) Object.assign(window, { __escena: escena, __cam: cam, __THREE: THREE, __calidad: () => ({ nivel: Q.nivel, fijo: Q.fijo, dpr }) });   // solo para las pruebas

  // ---------- cristal en pantalla (lo refracta todo lo que hay detrás) ----------
  const comun = { tBase: { value: null }, tNitido: { value: null }, tProf: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uSol: { value: SOL } };
  const vidrio = (o = {}) => new THREE.ShaderMaterial({
    vertexShader: VIDRIO_V, fragmentShader: VIDRIO_F, transparent: (o.opac ?? 1) < 1, depthWrite: true, side: THREE.DoubleSide,
    uniforms: { ...comun, uTinte: { value: o.tinte || new THREE.Color(1, 1, 1) }, uRefr: { value: o.refr ?? 0.012 }, uEsm: { value: o.esm ?? 0 }, uOpac: { value: o.opac ?? 1 },
      uAum: { value: o.aum ?? 1 }, uNitido: { value: 0 }, uCentroW: { value: new THREE.Vector3() }, uCentroS: { value: new THREE.Vector2(0.5, 0.5) }, uRadio: { value: 1 } },
  });

  // ---------- los seis objetos (hechos a mano: metal champán fino, cristal, travertino; ver objetos.js) ----------
  const CAPA_VIDRIO = 1;
  const nodo = (raiz, n) => raiz.getObjectByName(n);
  const piv = (n, centro) => { const p = new THREE.Group(); p.position.copy(centro); n.parent.add(p); n.position.sub(centro); p.add(n); return p; };
  const { lupa, brujula, muestrario, web, bino, mega, ondas, ondasV } = creaObjetos(THREE, { entorno, vidrio, enSRGB, capaVidrio: CAPA_VIDRIO, mesa: mesaT, portada: texB[0][0].image, lienzoTravertino });
  // abanico de muestras: cada muestra gira alrededor del remache
  const cPiv = nodo(muestrario, 'Pivote').position.clone();
  const muestras = [0, 1, 2, 3, 4, 5].map((i) => piv(nodo(muestrario, `Muestra_0${i}`), cPiv));

  // dónde vive cada objeto y cómo se ve elegido
  const enNicho = enFoto('pedestal', 0.49, 0.41, 0.23), pedestalPos = enFoto('pedestal', 0.49, 0.69, 0.23);
  for (const m of [capas.pedestal.fondo, capas.pedestal.frente]) m.material.uniforms.uLuzPos.value.copy(pedestalPos).y += 1.8;
  const sombraLupa = sombraC(1.6, 0.7, 0.0); sombraLupa.position.copy(pedestalPos).y += 0.02; conStencil(sombraLupa.material, 2); escena.add(sombraLupa);
  const OBJ = {
    diagnostico: { raiz: lupa, pos: enNicho, esc: 2.15, escFoco: 0.46, vuela: true, rot: [0, 0.28, 0.1], r: 0.5 },
    estrategia: { raiz: brujula, pos: V3([7.25, 1.8, -3.25]), esc: 0.5, rot: [0, 0.18, 0], r: 0.9, foco: { pos: [6.95, 1.72, -1.55], mira: [6.35, 1.74, -3.4] } },
    branding: { raiz: muestrario, pos: V3([MESA.x + 0.35, MESA.y + 0.5, MESA.z + 0.05]), esc: 0.5, rot: [-0.3, -0.25, 0.1], r: 0.7, foco: { pos: [10.85, 1.6, -0.9], mira: [10.55, 1.25, -2.45] } },
    web: { raiz: web, pos: V3([14.15, 1.45, -3.1]), esc: 0.62, rot: [0, -0.22, 0], r: 0.85, foco: { pos: [14.2, 1.5, -1.65], mira: [13.75, 1.45, -3.2] } },
    seo: { raiz: bino, pos: V3([17.45, 1.6, -2.6]), esc: 0.68, escV: 0.6, rot: [0.1, 0.72, 0], r: 0.6, foco: { pos: [17.55, 1.6, -1.55], mira: [17.1, 1.58, -3.0] } },
    marketing: { raiz: mega, pos: V3([21.0, 1.7, -2.9]), esc: 0.6, rot: [0, -0.55, 0.06], r: 0.75, foco: { pos: [20.45, 1.66, -1.35], mira: [20.62, 1.66, -3.1] },
      // la cámara se acerca por la izquierda de la columna del pórtico (si no, la columna lo tapa); en vertical, además, el megáfono se corre
      posV: V3([20.42, 1.7, -2.9]), focoV: { pos: [20.45, 1.66, -0.85], mira: [20.3, 1.66, -3.1] } },
  };
  for (const o of Object.values(OBJ)) { o.raiz.scale.setScalar(o.esc); o.raiz.position.copy(o.pos); escena.add(o.raiz); o.sobre = 0; }

  // ---------- galería: obras enmarcadas (trabajos propios) ----------
  const champan = enSRGB(new THREE.MeshStandardMaterial({ color: 0xd9c19a, metalness: 1, roughness: 0.25, envMap: entorno, envMapIntensity: 1.3 }));
  const obras = OBRAS.map((o, i) => {
    const g = new THREE.Group(); g.position.set(o.x, 1.72, MURO_Z + 0.06); escena.add(g);
    const L = 1.0;
    const marco = new THREE.Mesh(new THREE.BoxGeometry(L + 0.1, L + 0.1, 0.05), champan); marco.position.z = -0.02; g.add(marco);
    const pasp = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.02, L + 0.02), new THREE.MeshBasicMaterial({ color: 0x2a1d16 })); pasp.position.z = 0.006; g.add(pasp);
    const img = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.94, L * 0.94), new THREE.ShaderMaterial({ vertexShader: RECORTE_V, fragmentShader: CUADRO_F, uniforms: { tMapa: { value: obrasT[i] }, uSobre: { value: 0 }, uT: uTiempo, uMira: { value: new THREE.Vector2() } } }));
    img.position.z = 0.012; g.add(img);
    const cristal = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.98, L * 0.98), vidrio({ refr: 0.003, tinte: new THREE.Color(1, 0.99, 0.97) })); cristal.position.z = 0.03; cristal.layers.set(CAPA_VIDRIO); g.add(cristal);
    return { ...o, g, img, sobre: 0, foco: { pos: [o.x - 0.25, 1.7, -2.3], mira: [o.x - 0.55, 1.72, MURO_Z] } };
  });

  // ---------- el CN de cristal: en la entrada y en la terraza ----------
  const V = crearVidrio(THREE, renderer, { movil: false, entorno, ancho: 2.6 });
  const ALTO_CN = 500 * 2.6 / 693;
  const cnBase = { n: V.U.uAbsN.value.clone(), c: V.U.uAbsC.value.clone(), grosor: V.U.uGrosorMin.value };
  const CN = [{ pos: V3([0.0, 1.98, -2.35]), alto: 0.95 }, { pos: V3([32.7, 2.25, -5.4]), alto: 1.15 }];

  // ---------- pases ----------
  const quad = (f, u) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: PASE_V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false })); m.frustumCulled = false; return m; };
  const uDof = { tColor: { value: null }, tProf: { value: null }, uRes: { value: new THREE.Vector2() }, uFoco: { value: 5 }, uApert: { value: 10 }, uCerca: { value: cam.near }, uLejos: { value: cam.far }, uMax: { value: 10 }, uN: { value: 36 } };
  const escDof = new THREE.Scene(); escDof.add(quad(DOF_F, uDof));
  const uFin = { tBase: { value: null }, uRes: { value: new THREE.Vector2() }, uT: { value: 0 }, uVela: { value: 1 }, uOscuro: { value: 1 }, uOscuroD: { value: 0 }, uVert: { value: 0 } };
  const final = new THREE.Scene(); final.add(quad(FINAL_F, uFin));
  const camOrto = new THREE.Camera();
  let rtE, rtD, rtC, W = 1, H = 1, dpr = 1;
  // calidad adaptativa: si el equipo no llega a ~40 cuadros por segundo se baja la resolución interna, las muestras
  // del desenfoque y la frecuencia del reflejo del piso (un escalón cada vez; si no mejora, se vuelve y se queda)
  const NIVELES = [{ esc: 1, n: 36, esp: 1 }, { esc: 0.84, n: 28, esp: 1 }, { esc: 0.72, n: 22, esp: 2 }, { esc: 0.62, n: 16, esp: 2 }];
  // en el celular se arranca un escalón abajo (la primera impresión no espera a que se mida) y se mide más rápido
  const tactil = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 700;
  const Q = { nivel: tactil ? 1 : 0, fijo: !(!/[?&]prueba/.test(location.search) || /[?&]adapta/.test(location.search)), probando: 0, antes: 0, lista: [], ultimo: 0, cuadro: 0 };
  let medida = '';
  function ajusta() {
    const tm = tam ? tam() : { W: innerWidth, H: innerHeight, escala: 1 };
    // rehacer los búferes cuesta un tirón: solo si de verdad cambió el tamaño o la calidad
    const nueva = [tm.W, tm.H, tm.escala, window.devicePixelRatio, Q.nivel].join();
    if (nueva === medida) return; medida = nueva;
    W = tm.W; H = tm.H;
    dpr = Math.min((window.devicePixelRatio || 1) * (tm.escala || 1), 1.5, Math.sqrt(3.8e6 / (W * H))) * NIVELES[Q.nivel].esc;
    uDof.uN.value = NIVELES[Q.nivel].n;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    [rtE, rtD, rtC, rtEsp].forEach((r) => r && r.dispose());
    rtE = objetivo(w, h, true); rtD = objetivo(w, h, false); rtC = objetivo(w, h, false); rtEsp = objetivo(Math.round(w / 2), Math.round(h / 2), false);
    matPiso.uniforms.tEspejo.value = rtEsp.texture;
    uDof.uRes.value.set(w, h); uFin.uRes.value.set(w, h); comun.uRes.value.set(w, h);
    uDof.uMax.value = 9 * dpr * Math.max(1, W / 1920);
    if (polvo) polvo.material.uniforms.uTam.value = 7 * dpr * Math.max(H, W * 0.6) / 1080;
    V.redimensiona(w, h);
    cam.aspect = W / H; cam.fov = W / H < 1 ? 62 : W / H < 1.4 ? 55 : 50; cam.updateProjectionMatrix();
  }
  addEventListener('resize', ajusta); ajusta();
  function mide() {
    const ahora = performance.now(), dt = (ahora - Q.ultimo) / 1000; Q.ultimo = ahora;
    if (Q.fijo || dt > 2 || document.hidden) { Q.lista.length = 0; return; }
    if (++Q.cuadro < 60) return;                   // al arrancar y tras cada cambio, unos cuadros sin medir
    Q.lista.push(dt); if (Q.lista.length < 40) return;
    // la mediana: un tirón suelto (otra pestaña, una pausa) no cuenta
    const medio = Q.lista.sort((a, b) => a - b)[20]; Q.lista.length = 0; Q.cuadro = 40;
    if (Q.probando) {   // ¿el escalón anterior sirvió? si no, el límite es otro (p. ej. 30 cuadros fijos): se vuelve y se queda
      Q.probando = 0;
      if (medio > Q.antes * 0.9) { Q.nivel--; Q.fijo = true; ajusta(); return; }
    }
    if (medio > 1 / 40 && Q.nivel < NIVELES.length - 1) { Q.antes = medio; Q.probando = 1; Q.nivel++; ajusta(); }
  }

  const plano = new THREE.Plane(), q = new THREE.Vector4(), cp = new THREE.Vector4(), arriba = new THREE.Vector3(0, 1, 0), cero = new THREE.Vector3();
  function espejo(vP, vM) {
    camEsp.position.set(vP.x, -vP.y, vP.z); camEsp.up.set(0, -1, 0); camEsp.lookAt(vM.x, -vM.y, vM.z); camEsp.updateMatrixWorld();
    camEsp.projectionMatrix.copy(cam.projectionMatrix);
    plano.setFromNormalAndCoplanarPoint(arriba, cero).applyMatrix4(camEsp.matrixWorldInverse);
    cp.set(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant);
    const P = camEsp.projectionMatrix.elements;
    q.x = (Math.sign(cp.x) + P[8]) / P[0]; q.y = (Math.sign(cp.y) + P[9]) / P[5]; q.z = -1.0; q.w = (1.0 + P[10]) / P[14];
    cp.multiplyScalar(2.0 / cp.dot(q)); P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1.0; P[14] = cp.w;
    camEsp.projectionMatrixInverse.copy(camEsp.projectionMatrix).invert();
    espejoM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camEsp.projectionMatrix).multiply(camEsp.matrixWorldInverse);
  }

  // ---------- camino de la cámara: estaciones y pasos en una sola curva ----------
  const nodosP = [], nodosM = [], indice = [];
  ESTACIONES.forEach((e, i) => {
    indice.push(nodosP.length); nodosP.push(V3(e.pos)); nodosM.push(V3(e.mira));
    if (PASOS[i]) PASOS[i].forEach(([p, m]) => { nodosP.push(V3(p)); nodosM.push(V3(m)); });
  });
  const curvaP = new THREE.CatmullRomCurve3(nodosP, false, 'centripetal'), curvaM = new THREE.CatmullRomCurve3(nodosM, false, 'centripetal');
  const NE = ESTACIONES.length, tE = indice.map((k) => k / (nodosP.length - 1));
  const enCurva = (p) => { const s = clamp(p) * (NE - 1), i = Math.min(NE - 2, Math.floor(s)); return lerp(tE[i], tE[i + 1], facil(clamp(s - i))); };

  const OBJ_X = [0.0, 3.36, 7.25, 11.05, 14.15, 17.45, 20.42, 24.75, 32.7];
  const estado = { p: 0, foco: 0, focoId: null, sobre: null, mx: 0, my: 0, vela: 1, hueco: [0.09, 0.45], columna: 0.32 };
  const s = { mx: 0, my: 0 };
  const vP = new THREE.Vector3(), vM = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), dir = new THREE.Vector3(), der = new THREE.Vector3(), cerca = new THREE.Vector3();
  const enPantalla = (v) => { tmp2.copy(v).project(cam); return { x: (tmp2.x + 1) / 2 * W, y: (1 - tmp2.y) / 2 * H, z: tmp2.z }; };
  const radioEnPantalla = (centro, r) => { const c = enPantalla(centro); cam.getWorldDirection(dir); der.crossVectors(dir, cam.up).normalize(); const b = enPantalla(tmp.copy(centro).addScaledVector(der, r)); return { ...c, r: Math.hypot(b.x - c.x, b.y - c.y) }; };
  let pausada = false;
  const aguja = { a: 0, v: 0 };
  const cajaF = new THREE.Box3(), cajaT = new THREE.Box3(), esq = new THREE.Vector3();
  // lo que el objeto ocupa de verdad en pantalla: la caja de cada pieza, con su perspectiva (sin las ondas que viajan)
  const cajaPantalla = (raiz) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    raiz.traverse((o) => {
      if (!o.isMesh || !o.visible || o.userData.sinCaja) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      for (let i = 0; i < 8; i++) {
        esq.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).project(cam);
        const x = (esq.x + 1) / 2 * W, y = (1 - esq.y) / 2 * H;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    });
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2 };
  };
  const enCaja = (e) => { if (e.raiz) return cajaPantalla(e.raiz); const q = radioEnPantalla(e.centro, e.radio); return { x: q.x, y: q.y, rx: q.r, ry: q.r }; };
  // anotaciones: cada punto de la explicación se ancla a una pieza del objeto (nombre de la pieza y desplazamiento
  // dentro de su caja, en fracciones de media caja y en los ejes de la propia pieza); de arriba abajo en reposo
  // (piezas que no giran por su cuenta; con «espejo», la interfaz elige el lado del objeto que mira hacia los textos)
  const ANCLAS = {
    diagnostico: [['Lente', [0, 0.5, 1]], ['Aro', [0.97, -0.1, 0], 1], ['Mango', [0, -0.3, 0]]],
    estrategia: [['Eje', [0, 0, 1]], ['Aro_exterior', [0.96, -0.2, 0], 1], ['Aro_exterior', [0.62, -0.74, 0], 1]],
    branding: [['Muestra_02', [0, 0.8, 1]], ['Muestra_04', [0, 0.5, 1]], ['Pivote', [0, 0, 1]]],
    web: [['Display', [0.6, 0.6, 0], 1], ['Panel_01', [0, 0, 0]], ['Telefono_cuerpo', [0, 0, 0]]],
    seo: [['Enfoque_1_lente', [0, 0.6, 0]], ['Tubo_0_aro_oro', [-0.97, 0, 0], 1], ['Tubo_1_piel', [0, -0.9, 0]]],
    marketing: [['Borde', [0, 0.97, 0]], ['Interior_vino', [0, 0, 0.9]], ['Mango', [0, -0.6, 0]]],
  };
  const cajasLoc = new Map(), mInv = new THREE.Matrix4(), mRel = new THREE.Matrix4();
  const puntoAncla = (raiz, n, off) => {
    const nd = nodo(raiz, n); if (!nd) return raiz.getWorldPosition(new THREE.Vector3());
    let c = cajasLoc.get(nd);
    if (!c) {   // la caja de la pieza en su propio espacio (una vez)
      raiz.updateMatrixWorld(true); mInv.copy(nd.matrixWorld).invert(); const b = new THREE.Box3();
      nd.traverse((o) => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.union(cajaT.copy(o.geometry.boundingBox).applyMatrix4(mRel.multiplyMatrices(mInv, o.matrixWorld))); } });
      c = { centro: b.getCenter(new THREE.Vector3()), medio: b.getSize(new THREE.Vector3()).multiplyScalar(0.5) }; cajasLoc.set(nd, c);
    }
    return nd.localToWorld(new THREE.Vector3(c.centro.x + c.medio.x * off[0], c.centro.y + c.medio.y * off[1], c.centro.z + c.medio.z * off[2]));
  };
  [...ondas, ...ondasV].forEach((o) => o.traverse((h) => (h.userData.sinCaja = true)));
  const focoPrev = { id: null };

  let nCuadro = 0;
  function cuadro(t, dt) {
    if (pausada) return null;
    mide(); nCuadro++;
    const k = 1 - Math.exp(-dt * 5);
    s.mx = lerp(s.mx, reduce ? 0 : estado.mx, k); s.my = lerp(s.my, reduce ? 0 : estado.my, k);
    const p = clamp(estado.p), f = facil(clamp(estado.foco)), est = p * (NE - 1);
    if (estado.focoId) focoPrev.id = estado.focoId;
    const fid = focoPrev.id;
    curvaP.getPoint(enCurva(p), vP); curvaM.getPoint(enCurva(p), vM);
    // al elegir un objeto la cámara se le acerca (la lupa, en cambio, sale del nicho hacia quien mira)
    const objF = fid && (OBJ[fid] || obras.find((o) => o.id === fid) || (fid === 'contacto' ? { foco: { pos: [31.6, 1.85, -2.4], mira: [32.9, 2.05, -5.4] } } : null));
    const focoF = objF && ((cam.aspect < 1 && objF.focoV) || objF.foco);
    if (focoF && f > 0) { vP.lerp(tmp.set(...focoF.pos), f); vM.lerp(tmp.set(...focoF.mira), f); }
    // en pantallas verticales la cámara se corre hacia el objeto de cada espacio (no queda cortado en el borde)
    if (cam.aspect < 1) { const i = Math.min(NE - 2, Math.floor(est)), fr = facil(clamp(est - i)), ox = lerp(OBJ_X[i], OBJ_X[i + 1], fr) - lerp(ESTACIONES[i].pos[0], ESTACIONES[i + 1].pos[0], fr); vP.x += ox * 0.75 * (1 - f); vM.x += ox * 0.9 * (1 - f); }
    const respira = reduce ? 0 : Math.sin(t * 0.35) * 0.01;
    vP.x += s.mx * 0.13 * (1 - f * 0.5); vP.y += -s.my * 0.06 + respira;
    vM.x += s.mx * 0.42; vM.y += -s.my * 0.26;
    cam.position.copy(vP); cam.lookAt(vM); cam.updateMatrixWorld();
    cam.getWorldDirection(dir);

    const tt = reduce ? 0 : t; uTiempo.value = t % 1000;
    for (const m of materiales) m.uniforms.uT.value = tt;
    for (const d of decor) d.rotation.y = Math.atan2(cam.position.x - d.position.x, cam.position.z - d.position.z) * 0.85;

    // solo se dibuja lo que está cerca (cada sala tapa a las otras)
    const cx = cam.position.x;
    for (const c of Object.values(capas)) { const vis = Math.abs(c.b.x - cx) < 9.5; c.grupo.visible = c.tunel.visible = c.telon.visible = vis; }
    capas.corredor.grupo.visible = capas.corredor.grupo.visible && est < 1.5;
    for (const o of Object.values(OBJ)) o.raiz.visible = Math.abs(o.pos.x - cx) < 10;
    cielo.visible = mar.visible = cx > 22;

    // cercanía a cada estación (0..1) y animaciones propias de cada objeto
    const cerca1 = (i) => 1 - suave(0.25, 0.85, Math.abs(est - i));
    const fo = (id) => (fid === id ? f : 0);
    const flota = (o, amp) => (reduce ? 0 : Math.sin(t * 0.8 + o.pos.x) * amp);
    for (const [id, o] of Object.entries(OBJ)) {
      o.sobre = lerp(o.sobre, estado.sobre === id ? 1 : 0, 1 - Math.exp(-dt * 8));
      const fi = fo(id), r = o.rot;
      o.raiz.rotation.set(r[0] + s.my * 0.12 * (1 - fi) - fi * r[0] * 0.6, r[1] + s.mx * 0.32 + (reduce ? 0 : Math.sin(t * 0.4 + o.pos.x) * 0.12) * (1 - fi), r[2]);
      const vert = cam.aspect < 1;
      o.raiz.position.copy(vert && o.posV ? o.posV : o.pos); o.raiz.position.y += flota(o, 0.035) * (1 - fi);
      o.raiz.scale.setScalar(o.esc * (vert && o.escV ? o.escV / o.esc : 1) * (1 + o.sobre * 0.05));
    }
    // lupa: flota en el nicho; elegida, sale hacia quien mira y amplía lo que hay detrás
    {
      const o = OBJ.diagnostico, fi = fo('diagnostico');
      cerca.copy(cam.position).addScaledVector(dir, 1.1); der.crossVectors(dir, cam.up).normalize(); cerca.addScaledVector(der, 0.16); cerca.y -= 0.14;
      o.raiz.position.copy(o.pos).lerp(cerca, fi); o.raiz.position.y += flota(o, 0.08) * (1 - fi);
      o.raiz.scale.setScalar(lerp(o.esc, o.escFoco, fi) * (1 + o.sobre * 0.04));
      o.raiz.rotation.set(-0.06 + s.my * 0.1, lerp(0.28 + s.mx * 0.3 + (reduce ? 0 : Math.sin(t * 0.45) * 0.3), 0.12 + s.mx * 0.1, fi), lerp(0.1, 0.18, fi));
      const lente = nodo(lupa, 'Lente'); lente.material.uniforms.uAum.value = lerp(1.3, 2.0, fi); lente.material.uniforms.uNitido.value = fi;
      const fl = flota(o, 1); sombraLupa.material.uniforms.uOpac.value = (0.4 - fl * 0.08) * (1 - fi) * (capas.pedestal.grupo.visible ? 1 : 0);
      const luz = Math.max(cerca1(1) * 0.3, o.sobre * 0.85) + fi * 0.3;
      capas.pedestal.fondo.material.uniforms.uLuz.value = luz; capas.pedestal.frente.material.uniforms.uLuz.value = luz * 0.5;
    }
    // brújula: la aguja busca su norte (el cursor) con inercia de resorte; los anillos giran cada uno a su ritmo
    {
      const w = cerca1(2), fi = fo('estrategia');
      const meta = Math.atan2(-s.my, s.mx) - Math.PI / 2 + (reduce ? 0 : Math.sin(t * 0.3) * 0.25);
      aguja.v += ((meta - aguja.a) * 9 - aguja.v * 3.2) * Math.min(dt, 0.05); aguja.a += aguja.v * Math.min(dt, 0.05);
      nodo(brujula, 'Aguja').rotation.z = aguja.a;
      const g = reduce ? 0 : t;
      nodo(brujula, 'Aro_interior').rotation.z = g * 0.22 * (0.3 + w);
      nodo(brujula, 'Orbita_vino').rotation.set(g * 0.5 * w + fi * 1.1, 0, g * 0.15);
      nodo(brujula, 'Orbita_oliva').rotation.set(0, -g * 0.42 * w - fi * 1.0, -g * 0.1);
      nodo(brujula, 'Aro_cristal').rotation.set(fi * 0.6, fi * 0.4, 0);
    }
    // muestrario: se abre como abanico al llegar; elegido, separa sus capas
    {
      const w = cerca1(3), fi = fo('branding');
      muestras.forEach((m, i) => { const c = i - 2.5; m.rotation.z = c * (0.04 + 0.13 * w + 0.12 * fi) + (reduce ? 0 : Math.sin(t * 1.1 + i * 0.6) * 0.012 * w); m.position.z = 0 + c * 0.045 * fi; });
      sombraMuestra.material.uniforms.uOpac.value = 0.4 * (1 - fi * 0.5);
    }
    // computadora: las interfaces de cristal salen de la pantalla hacia quien mira; el teléfono se separa
    {
      const w = cerca1(4), fi = fo('web');
      for (let i = 0; i < 3; i++) { const pn = nodo(web, `Panel_0${i}`); const e = 0.25 * w + 0.75 * fi; pn.position.set((i - 1) * 0.06 * fi, 0, (0.1 + i * 0.16) * e + (reduce ? 0 : Math.sin(t * 1.3 + i) * 0.012)); pn.rotation.y = (i - 1) * 0.14 * fi; }
      const tel = nodo(web, 'Telefono'); tel.position.set(-0.16 * fi, 0.02 * fi, 0.22 * fi); tel.rotation.y = 0.4 * fi;
    }
    // binoculares: las lentes se desplazan buscando el foco; elegidos, amplían lo que miran
    {
      const w = cerca1(5), fi = fo('seo');
      const z = (0.03 + 0.03 * (reduce ? 0 : Math.sin(t * 1.4))) * w + 0.11 * fi;
      nodo(bino, 'Enfoque_0').position.z = z; nodo(bino, 'Enfoque_1').position.z = z * 0.92;
      nodo(bino, 'Rueda_enfoque').rotation.z = z * 18;
      for (const n of ['Enfoque_0_lente', 'Enfoque_1_lente']) { const u = nodo(bino, n).material.uniforms; u.uAum.value = 1.15 + 0.5 * fi + 0.12 * w; u.uNitido.value = fi; }
    }
    // megáfono: ondas que se abren y se desvanecen, y anillos de cristal que viajan por el espacio
    {
      const w = Math.max(cerca1(6), fo('marketing'));
      ondas.forEach((o, i) => { const fa = (t * 0.55 + i * 0.5) % 1; o.scale.setScalar(1 + fa * 0.9 * w); o.position.z = 0.8 + i * 0.13 + fa * 0.25 * w; o.material.opacity = (1 - fa) * (0.35 + 0.65 * w); });
      ondasV.forEach((o, i) => { const fa = (t * 0.32 + i * 0.25) % 1; o.position.set(0, 0, 0.75 + fa * 2.0); o.scale.setScalar(0.7 + fa * 1.5); o.visible = w > 0.05; o.material.uniforms.uOpac.value = 1; o.material.uniforms.uRefr.value = 0.02 * (1 - fa) * w; });
    }
    // obras de la galería
    for (const o of obras) { o.sobre = lerp(o.sobre, estado.sobre === o.id ? 1 : 0, 1 - Math.exp(-dt * 7)); o.img.material.uniforms.uSobre.value = Math.max(o.sobre, fo(o.id)); o.img.material.uniforms.uMira.value.set(s.mx, -s.my); o.g.position.z = MURO_Z + 0.06 + o.sobre * 0.05; }

    // foco de la imagen: lo que se mira en cada estación (menos desenfoque que antes)
    let dFoco = cam.position.distanceTo(CN[0].pos);
    const enfoques = [CN[0].pos, enNicho, OBJ.estrategia.pos, OBJ.branding.pos, OBJ.web.pos, OBJ.seo.pos, OBJ.marketing.pos, tmp.set(24.75, 1.7, MURO_Z), CN[1].pos];
    { const i = Math.min(NE - 2, Math.floor(est)), fr = est - i; dFoco = lerp(cam.position.distanceTo(enfoques[i]), cam.position.distanceTo(enfoques[i + 1]), suave(0.2, 0.8, fr)); }
    if (objF && f > 0) dFoco = lerp(dFoco, cam.position.distanceTo(objF.raiz ? objF.raiz.position : (objF.g ? objF.g.position : CN[1].pos)), f);
    uDof.uFoco.value = dFoco;
    uDof.uApert.value = lerp(lerp(6, 9, suave(0, 0.6, est)), 14, f) * dpr;

    // en vertical el panel ocupa la parte de abajo: el objeto elegido sube y se centra encima de él
    const enVertical = cam.aspect < 1;
    uFin.uVert.value = enVertical ? 1 : 0;
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
    let elegido = null;
    if (objF && f > 0.001) {
      let centro = objF.g ? objF.g.position : CN[1].pos, radio = 0.55;
      if (objF.raiz) {   // la caja del objeto (sin las ondas que viajan): su centro y su tamaño reales
        objF.raiz.updateMatrixWorld(true); cajaF.makeEmpty();
        objF.raiz.traverse((o) => { if (o.isMesh && o.visible && !o.userData.sinCaja) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); cajaF.union(cajaT.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
        centro = cajaF.getCenter(new THREE.Vector3()); cajaF.getSize(tmp2); radio = Math.max(tmp2.x, tmp2.y) * 0.5;
      }
      elegido = { centro, radio, raiz: objF.raiz };
    }
    if (enVertical && elegido) {
      // el objeto queda centrado en el hueco libre (estado.hueco: de la cabecera al panel) y, si no cabe, se aleja un poco
      const c = enCaja(elegido);
      const [ha, hb] = estado.hueco, alto = (hb - ha) * H;
      const z = 1 + (clamp(Math.max(c.ry / (alto * 0.42), c.rx / (W * 0.4)), 1, 3) - 1) * f;
      cam.setViewOffset(W, H, (c.x - W * 0.5 * z) * f, (c.y - H * (ha + hb) * 0.5 * z) * f, W * z, H * z);
      uDof.uApert.value /= z;   // alejado, el mismo desenfoque en píxeles pesaría más: se reduce en proporción
    } else if (elegido) {
      // en horizontal la ficha ocupa la izquierda y las anotaciones necesitan una columna a la derecha: si el objeto
      // no cabe entre las dos, la cámara se aleja y se corre solo lo justo (si cabe, el encuadre queda como está)
      const c = enCaja(elegido);
      const x0 = estado.columna * W + 48, x1 = W - 330, y0 = H * 0.1, y1 = H * 0.9;
      const z = 1 + (clamp(Math.max(c.rx / ((x1 - x0) * 0.5), c.ry / ((y1 - y0) * 0.5)), 1, 1.8) - 1) * f;
      const dentro = (m, r, a, b, l) => { const i = (m - r - l / 2) / z + l / 2, d = (m + r - l / 2) / z + l / 2; return i < a && d > b ? ((a + b) - (i + d)) / 2 : i < a ? a - i : d > b ? b - d : 0; };
      const dx = dentro(c.x, c.rx, x0, x1, W) * f, dy = dentro(c.y, c.ry, y0, y1, H) * f;
      if (z > 1.001 || Math.abs(dx) + Math.abs(dy) > 0.5) {
        cam.setViewOffset(W, H, W * (1 - z) / 2 - dx * z, H * (1 - z) / 2 - dy * z, W * z, H * z);
        uDof.uApert.value /= z;
      }
    }
    polvo.visible = cx < MURO_FIN + 1;

    // 0) reflejo del piso (sin cristales ni polvo: la cámara espejo solo ve la capa 0); en equipos justos, un cuadro sí y otro no
    if (NIVELES[Q.nivel].esp === 1 || nCuadro % 2 === 0) {
      espejo(vP, vM);
      pisos.forEach((m) => (m.visible = false)); const pv = polvo.visible; polvo.visible = false;
      matPiso.uniforms.uEspejo.value = 0;
      renderer.setRenderTarget(rtEsp); renderer.render(escena, camEsp);
      pisos.forEach((m) => (m.visible = true)); matPiso.uniforms.uEspejo.value = 1; polvo.visible = pv;
    }
    // 1) escena → rtE con profundidad
    renderer.setRenderTarget(rtE); renderer.render(escena, cam);
    // 2) profundidad de campo → rtD
    uDof.tColor.value = rtE.texture; uDof.tProf.value = rtE.depthTexture;
    renderer.setRenderTarget(rtD); renderer.render(escDof, camOrto);
    // 3) el CN de cristal (entrada o terraza) refracta la escena ya dibujada → rtC
    const cn = est < 1 ? { ...CN[0], vis: 1 - suave(0.45, 0.85, est) } : { ...CN[1], vis: suave(7.25, 7.85, est) };
    let base = rtD;
    if (cn.vis > 0.005) {
      const esc = cn.alto / ALTO_CN;
      V.grupo.position.copy(cn.pos); V.grupo.position.y += reduce ? 0 : Math.sin(t * 0.6) * 0.025;
      V.grupo.scale.setScalar(esc * (1 + (estado.sobre === 'contacto' ? 0.04 : 0)));
      V.grupo.rotation.set(-0.04 + s.my * 0.12, (reduce ? 0 : Math.sin(t * 0.3) * 0.1) - s.mx * 0.28 + Math.atan2(cam.position.x - cn.pos.x, cam.position.z - cn.pos.z) * 0.7, 0);
      V.U.uFondoDist.value = 2.2 * esc;
      V.U.uAbsN.value.copy(cnBase.n).multiplyScalar(1.3 / esc); V.U.uAbsC.value.copy(cnBase.c).multiplyScalar(1.3 / esc);
      V.U.uGrosorMin.value = cnBase.grosor * esc;
      V.dibuja(cam, rtD.texture, rtC, { opacidad: cn.vis, inmersion: 0, t });
      base = rtC;
    }
    // 4) imagen final, luego los cristales (refractan la imagen ya terminada) y el primer plano
    uFin.tBase.value = base.texture; uFin.uT.value = t; uFin.uVela.value = estado.vela;
    uFin.uOscuro.value = 1 - suave(0.04, 0.3, est); uFin.uOscuroD.value = Math.max(f * 0.55, 0.32 * (est > 0.6 ? 1 : 0) * (1 - suave(7.7, 8, est)));
    comun.tBase.value = base.texture; comun.tNitido.value = rtE.texture; comun.tProf.value = rtE.depthTexture;
    const centroLente = (l, radio) => { const u = l.material.uniforms; l.getWorldPosition(u.uCentroW.value); const c = enPantalla(u.uCentroW.value); u.uCentroS.value.set(c.x / W, 1 - c.y / H); u.uRadio.value = radio; };
    centroLente(nodo(lupa, 'Lente'), 0.33 * lupa.scale.x);
    for (const n of ['Enfoque_0_lente', 'Enfoque_1_lente']) centroLente(nodo(bino, n), 0.25 * bino.scale.x);
    renderer.setRenderTarget(null);
    renderer.render(final, camOrto);
    renderer.autoClear = false;
    cam.layers.set(CAPA_VIDRIO); renderer.render(escena, cam); cam.layers.set(0);
    renderer.render(primerPlano, cam);
    renderer.autoClear = true;

    // a la interfaz: qué objetos de la estación actual se pueden elegir y dónde están en pantalla
    const actual = Math.round(est);
    const items = [];
    const ID = ESTACIONES[actual].id;
    const cercaEst = Math.abs(est - actual) < 0.18;
    if (OBJ[ID]) { const o = OBJ[ID]; o.raiz.getWorldPosition(tmp); items.push({ id: ID, ...radioEnPantalla(tmp.clone(), o.r * o.raiz.scale.x), visible: cercaEst }); }
    if (ID === 'galeria') obras.forEach((o) => items.push({ id: o.id, ...radioEnPantalla(o.g.position.clone(), 0.55), visible: cercaEst }));
    if (ID === 'terraza') items.push({ id: 'contacto', ...radioEnPantalla(CN[1].pos.clone(), 0.8), visible: cercaEst });
    // el objeto elegido en pantalla y sus anclas (para las anotaciones de la interfaz)
    let foco = null;
    if (elegido && fid && f > 0.02) {
      const c = enCaja(elegido);
      const anclas = OBJ[fid] && ANCLAS[fid] ? ANCLAS[fid].map(([n, off, espejo]) => {
        const a = enPantalla(puntoAncla(OBJ[fid].raiz, n, off));
        if (!espejo) return { x: a.x, y: a.y };
        const b = enPantalla(puntoAncla(OBJ[fid].raiz, n, [-off[0], off[1], off[2]]));
        return { x: a.x, y: a.y, x2: b.x, y2: b.y };
      }) : [];
      foco = { id: fid, f, x: c.x, y: c.y, r: Math.max(c.rx, c.ry), rx: c.rx, ry: c.ry, anclas };
    }
    return { items, estacion: actual, p, cerca: cercaEst, foco };
  }

  // ---------- antes de mostrar: texturas ya en la GPU y todos los sombreadores compilados ----------
  // (así no hay tirones la primera vez que aparece cada objeto, sala o la terraza)
  {
    const texs = new Set(), junta = (m) => {
      for (const v of Object.values(m)) if (v && v.isTexture) texs.add(v);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value && u.value.isTexture) texs.add(u.value);
    };
    for (const e of [escena, primerPlano]) e.traverse((o) => o.material && [].concat(o.material).forEach(junta));
    texs.forEach((t) => { if (!t.isRenderTargetTexture && !t.isDepthTexture && t.image) renderer.initTexture(t); });
    // los cristales se dibujan directo en pantalla (otra variante del programa que la del resto de la escena)
    const vidrios = new THREE.Scene();
    escena.traverse((o) => { if (o.isMesh && o.layers.mask === 1 << CAPA_VIDRIO) vidrios.add(new THREE.Mesh(o.geometry, o.material)); });
    const listas = [];
    renderer.setRenderTarget(rtE); listas.push(renderer.compileAsync(escena, cam));
    renderer.setRenderTarget(rtD); listas.push(renderer.compileAsync(escDof, camOrto));
    renderer.setRenderTarget(null); listas.push(renderer.compileAsync(vidrios, cam, escena), renderer.compileAsync(primerPlano, cam), renderer.compileAsync(final, camOrto));
    progreso(0.96);
    await Promise.race([Promise.all(listas), new Promise((ok) => setTimeout(ok, 6000))]).catch(() => {});
  }

  return { estado, cuadro, estaciones: ESTACIONES.map((e, i) => ({ id: e.id, u: i / (NE - 1) })), pausa(si) { pausada = !!si; } };
}
