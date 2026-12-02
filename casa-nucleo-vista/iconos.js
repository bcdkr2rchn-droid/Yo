// ============================================================
// iconos.js — Casa viva 2 · los cuatro íconos 3D de servicios
//   Diagnóstico (lupa sobre una gráfica) · Marca (abanico de muestras y sello de lacre)
//   Página web (teléfono y navegador) · Google, redes y anuncios (alfiler de mapa, burbujas, estrellas y megáfono)
// Módulo independiente: recibe THREE por parámetro y no importa nada.
//
// Uso:
//   import { ICONOS, crearIconos } from './iconos.js';
//   const iconos = crearIconos(THREE, { movil, reduce });
//   escena.add(iconos.grupo);                          // o coloca cada iconos.piezas[clave] en su nicho
//   cada cuadro: iconos.actualiza({ t, dt, activo, puntero: { x: p.sx, y: p.sy } });   // puntero ya suavizado
//   al salir: iconos.dispose();
//
// Contrato:
//   - Cada ícono cabe en una caja de 1 x 1 x 1 centrada en su origen, mira hacia +z, base en y = -0.5.
//   - Todo se calcula desde t y desde el instante en que cambió 'activo' (guardado aquí). Si 'activo' llega
//     ya puesto en la primera llamada, cuenta como activado en t = 0 (así ?t=1.5&activo=web es "1.5 s después").
//     Opcional: actualiza({ ..., tActivo }) fija a mano el instante de activación.
//   - El mapa de entorno (lienzo pintado + PMREMGenerator) necesita el renderer: se toma solo en el primer dibujo
//     y se genera en la siguiente llamada a actualiza(). Opcional: crearIconos(THREE, { renderer }) lo genera ya.
//   - Una sola malla por ícono con todas sus piezas (cada vértice sabe a qué pieza pertenece y la pieza se mueve
//     con una matriz uniforme): 1 llamada por ícono + 1 de la lente de vidrio + 1 de sombra por ícono.
//
// Medido en iconos-prueba.html con ?costo (diferencia con y sin íconos; three r160 no cuenta la sombra en info.render,
// la prueba reinicia el contador a mano para incluirla):
//   escritorio: 9 llamadas (5 de la pasada principal + 4 de sombra VSM) · 69 898 triángulos con sombra (35 141 sin ella)
//   móvil (?movil=1): 9 llamadas (5 + 4) · 28 226 triángulos con sombra (14 189 sin ella)
//   por ícono (escritorio / móvil, sin sombra): diagnóstico 9.5 mil / 3.6 mil · marca 9.2 / 3.7 · web 5.6 / 2.6 · anuncios 10.5 / 4.2
//   texturas: 4 lienzos (pantalla 512², gráfica 512², navegador + relieve del sello 512², entorno 512x256 → PMREM;
//   el lienzo del entorno se libera después del PMREM). Un solo material con sombra por ícono; la lente no proyecta.
// ============================================================

export const ICONOS = ['diagnostico', 'marca', 'web', 'anuncios'];

// Paleta del logo (la misma de base/nucleo.js) y derivados permitidos (luces y sombras de la paleta).
const P = {
  crema: 0xF3EFE6, crema2: 0xEADDD2, papel: 0xFBF8F2, vino: 0x66023C, vinoHondo: 0x350610, rosa: 0xE12A80,
  rosaClaro: 0xF7C6D1, olivo: 0x6A7F3A, olivoTexto: 0x4F6129, olivoHondo: 0x30311F, oro: 0xB8935F,
  oroRosado: 0xD3A98C, laton: 0xCBA56C, guia: 0xDDCDBF, oroMetal: 0xCDA96E, ceramica: 0xF6F1E9,
};
const CSS = {
  crema: '#F3EFE6', crema2: '#EADDD2', papel: '#FBF8F2', vino: '#66023C', vinoHondo: '#350610', rosa: '#E12A80',
  rosaClaro: '#F7C6D1', olivo: '#6A7F3A', olivoTexto: '#4F6129', olivoHondo: '#30311F', oro: '#B8935F',
};
const SERIF = '"Cormorant Garamond", Georgia, serif';
const SANS = 'Montserrat, "Helvetica Neue", Arial, sans-serif';

// Acabado por vértice: [rugosidad, metal, terciopelo (sheen), barniz (clearcoat)]
const A = {
  terciopelo: [0.9, 0, 0.6, 0],
  terciopeloSuave: [0.9, 0, 0.3, 0],
  ceramica: [0.42, 0, 0, 0.55],
  mate: [0.66, 0, 0, 0.15],
  papel: [0.9, 0, 0, 0],
  oro: [0.25, 0.9, 0, 0],
  oroPulido: [0.16, 0.92, 0, 0],
  lacre: [0.4, 0, 0, 0.42],
  cristal: [0.14, 0, 0, 1],
  pantalla: [0.34, 0, 0, 0.9],
};
const UV0 = [0.985, 0.015];   // texel plano (negro) de la textura de relieve: sin relieve

// ---------- utilidades de tiempo y curvas ----------
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const tramo = (x, a, b) => sat((x - a) / (b - a));
const suave = (x, a, b) => { const u = tramo(x, a, b); return u * u * (3 - 2 * u); };
const sale3 = (u) => 1 - Math.pow(1 - sat(u), 3);
const entra2 = (u) => sat(u) * sat(u);
const entraSale = (u) => { u = sat(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const lerp = (a, b, k) => a + (b - a) * k;
const frac = (x) => x - Math.floor(x);
// respuesta de un resorte subamortiguado a un escalón: 0 → 1 con un rebote suave (u en segundos)
const resorte = (u, w = 12, z = 0.42) => {
  if (u <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + (z * w / wd) * Math.sin(wd * u));
};
// latido doble (como un corazón) con periodo T
const latido = (t, T = 1.6) => { const f = frac(t / T) * T; return Math.exp(-Math.pow((f - 0.05) / 0.05, 2)) + 0.6 * Math.exp(-Math.pow((f - 0.24) / 0.06, 2)); };

// ============================================================
export function crearIconos(THREE, { movil = false, reduce = false, renderer = null } = {}) {
  const K = kit(THREE, movil);
  const { V3, rect, extruir, torno, tubo, ensamble, pose, limpiaK } = K;
  const S = (n) => Math.max(5, Math.round(n * (movil ? 0.4 : 1)));
  const recursos = { mats: [], texs: [] };

  // ---------- texturas dibujadas en lienzo (4) ----------
  const lPantalla = lienzo(512, 512), lGrafica = lienzo(512, 512), lMixta = lienzo(512, 512);
  const tPantalla = textura(lPantalla), tGrafica = textura(lGrafica), tMixta = textura(lMixta);
  tGrafica.generateMipmaps = false; tGrafica.minFilter = THREE.LinearFilter;   // se redibuja: sin mipmaps
  tPantalla.wrapS = tPantalla.wrapT = THREE.ClampToEdgeWrapping;
  recursos.texs.push(tPantalla, tGrafica, tMixta);
  let mono = null;   // monograma real del logo (se dibuja en la pantalla, en el navegador y en el relieve del sello)
  const pintaFijas = () => {
    dibujaPagina(lPantalla, mono); tPantalla.needsUpdate = true;
    dibujaMixta(lMixta, mono); tMixta.needsUpdate = true;
  };
  pintaFijas();
  try {
    const img = new Image();
    img.onload = () => { mono = img; pintaFijas(); };
    img.src = new URL('../../base/marca/monograma.png', import.meta.url).href;
  } catch (e) { /* sin monograma: queda el CN tipográfico */ }
  if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load(`400 24px ${SERIF}`), document.fonts.load(`italic 300 14px ${SERIF}`),
      document.fonts.load(`500 10px ${SANS}`), document.fonts.load(`600 10px ${SANS}`),
    ]).then(pintaFijas, () => {});
  }

  // ---------- material de cada ícono: un MeshPhysicalMaterial con acabado por vértice ----------
  // Piezas rígidas: cada vértice lleva su número de pieza (aParte) y la pieza se mueve con uPartes[i].
  // uDatos[i] = (estira, trazo hasta, brillo, trazo desde): estira alarga hacia arriba los vértices marcados,
  // el trazo dibuja tubos poco a poco (marca de verificación, ondas) y el brillo enciende la pieza.
  let renderVisto = renderer, entorno = null;
  function materialIcono(tipo, NP, extra = {}) {
    const uPartes = { value: Array.from({ length: NP }, () => new THREE.Matrix4()) };
    const uDatos = { value: Array.from({ length: NP }, () => new THREE.Vector4(0, 2, 0, -1)) };
    const u = Object.assign({ uPartes, uDatos, uEnvDifusa: { value: 0.35 } }, extra.uniforms || {});
    const m = new THREE.MeshPhysicalMaterial(Object.assign({
      vertexColors: true, roughness: 1, metalness: 1,
      sheen: 1, sheenRoughness: 0.42, sheenColor: new THREE.Color(P.rosa),
      clearcoat: movil ? 0 : 1, clearcoatRoughness: 0.14, envMapIntensity: 1, dithering: true,
    }, extra.params || {}));
    m.defines = Object.assign({}, m.defines, { ['ICONO_' + tipo.toUpperCase()]: '' });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + vsComun(NP))
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          int cnI = int( aParte + 0.5 );
          mat4 cnM = uPartes[ cnI ];
          vec4 cnD = uDatos[ cnI ];
          vec3 cnN = cnCofactor( mat3( cnM ) ) * objectNormal;
          objectNormal = dot( cnN, cnN ) > 1e-14 ? normalize( cnN ) : objectNormal;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.y += aExtra.x * cnD.x;
          transformed = ( cnM * vec4( transformed, 1.0 ) ).xyz;
          vMat = aMat; vBrillo = cnD.z; vPant = aExtra.z;
          vTrazo = aExtra.y < -0.5 ? -1.0 : max( aExtra.y - cnD.y, cnD.w - aExtra.y );`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + FS_COMUN)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if ( vTrazo > 0.0 ) discard;')
        .replace('#include <map_fragment>', FS_MAPA)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb *= 1.0 + min( vBrillo, 0.0 );
          #ifdef ICONO_MARCA
            if ( vPant > 2.5 ) { float cnH = texture2D( bumpMap, vBumpMapUv ).x; diffuseColor.rgb = mix( diffuseColor.rgb, uOroSello, cnH * uSello * 0.55 ); }
          #endif`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += ( diffuseColor.rgb * 0.8 + vec3( 0.3, 0.17, 0.05 ) ) * max( vBrillo, 0.0 );
          #ifdef ICONO_WEB
            totalEmissiveRadiance += cnPant * uLuzPantalla;
          #endif`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          #ifdef USE_SHEEN
            material.sheenColor *= vMat.z;
          #endif
          #ifdef USE_CLEARCOAT
            material.clearcoat *= vMat.w;
          #endif
          material.specularColor *= mix( 1.0, 0.3, vMat.z );
          material.specularF90 = mix( material.specularF90, 0.35, vMat.z );`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          #if defined( RE_IndirectDiffuse )
            iblIrradiance *= uEnvDifusa;
          #endif
          #if defined( RE_IndirectSpecular )
            radiance *= mix( 1.0, 0.25, vMat.z );
          #endif`);
    };
    m.customProgramCacheKey = () => 'cn-icono-' + tipo + '-' + NP + (movil ? '-m' : '');
    // sombra: el mismo movimiento de piezas en el material de profundidad
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    d.onBeforeCompile = (sh) => {
      sh.uniforms.uPartes = uPartes; sh.uniforms.uDatos = uDatos;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + vsComun(NP))
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          int cnI = int( aParte + 0.5 ); mat4 cnM = uPartes[ cnI ]; vec4 cnD = uDatos[ cnI ];
          transformed.y += aExtra.x * cnD.x;
          transformed = ( cnM * vec4( transformed, 1.0 ) ).xyz;
          vTrazo = aExtra.y < -0.5 ? -1.0 : max( aExtra.y - cnD.y, cnD.w - aExtra.y );`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTrazo;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if ( vTrazo > 0.0 ) discard;');
    };
    d.customProgramCacheKey = () => 'cn-icono-sombra-' + NP;
    recursos.mats.push(m, d);
    return { m, d, uPartes: uPartes.value, uDatos: uDatos.value, u };
  }
  // malla de un ícono: proyecta y recibe sombra; caja de límites fija (las piezas se mueven dentro)
  function malla(geo, mat) {
    const o = new THREE.Mesh(geo, mat.m);
    o.customDepthMaterial = mat.d;
    o.castShadow = true; o.receiveShadow = true;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 0.92);
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(-0.6, -0.55, -0.6), new THREE.Vector3(0.6, 0.6, 0.6));
    o.onBeforeRender = (r) => { if (!renderVisto) renderVisto = r; };
    return o;
  }

  // ---------- zócalo común: disco de cerámica crema sobre un aro de terciopelo vino, con filetes de oro ----------
  function zocalo(e) {
    const y0 = -0.5, R = 0.46, yb = y0 + 0.032, top = y0 + 0.05;
    const ao = (x, y, z) => (y > top - 0.001 ? lerp(0.84, 1, suave(Math.hypot(x, z), 0.05, 0.38)) : 1);
    if (movil) {   // en móvil: borde redondo con más lados y sin filete de oro (se pierde a ese tamaño)
      e.pon(torno([[0.0001, y0], [R - 0.012, y0], [R, y0 + 0.014], [R - 0.003, yb]], 26), { parte: 0, color: P.vino, acabado: A.terciopelo });
      e.pon(torno([[R - 0.003, yb], [R - 0.012, top - 0.001], [0.2, top], [0.0001, top]], 26), { parte: 0, color: P.ceramica, acabado: A.ceramica, ao });
      return;
    }
    e.pon(torno([[0.0001, y0], [R - 0.024, y0], [R - 0.006, y0 + 0.004], [R, y0 + 0.014], [R, yb - 0.004], [R - 0.003, yb]], S(48)),
      { parte: 0, color: P.vino, acabado: A.terciopelo });
    e.pon(new THREE.TorusGeometry(R - 0.002, 0.0036, 4, S(48)).rotateX(Math.PI / 2).translate(0, yb + 0.001, 0), { parte: 0, color: P.oroMetal, acabado: A.oro });
    e.pon(torno([[R - 0.006, yb + 0.002], [R - 0.007, top - 0.008], [R - 0.014, top - 0.0015], [R - 0.03, top], [0.28, top], [0.12, top], [0.0001, top]], S(48)),
      { parte: 0, color: P.ceramica, acabado: A.ceramica, ao });
    e.pon(torno([[R - 0.046, top], [R - 0.049, top + 0.0028], [R - 0.054, top + 0.0028], [R - 0.057, top]], S(48)), { parte: 0, color: P.oroMetal, acabado: A.oro });
  }

  // destello: la estrella fina del logo (cuatro puntas cóncavas) que firma cada animación activa
  function destello(e, parte) {
    e.pon(extruir(estrella4(0.075, 0.05), 0.012, { bisel: 0.004, seg: 2, curvas: 8 }), { parte, color: P.oroMetal, acabado: A.oroPulido });
  }
  // aparece con un salto a los u segundos, gira despacio y titila; se apaga con el ícono
  function chispa(m, d, t, u, k, x, y, z, esc) {
    const sale = resorte(u, 11, 0.4) * k;
    const e = esc * sale * (0.86 + 0.14 * Math.sin(t * 3.1)) + 1e-4;
    pose(m, x, y + 0.012 * Math.sin(t * 1.4), z, 0, 0.3 * Math.sin(t * 0.7), t * 0.5 + (1 - sat(u)) * 2, e);
    d.z = 0.35 + 0.25 * Math.sin(t * 3.1);
  }

  // ============================================================
  // 1 · DIAGNÓSTICO — lupa de aro de oro con lente de vidrio sobre una gráfica; dos clientes que se van
  // ============================================================
  function diagnostico() {
    const NP = 7;   // 0 fijo · 1 lupa · 2 barra caída · 3 marca de verificación · 4 y 5 clientes · 6 destello
    const e = ensamble();
    zocalo(e);
    // tablero de terciopelo vino con marco de oro y guías finas de oro (como un estuche de joyería)
    const mTab = pose(new THREE.Matrix4(), 0, -0.15, -0.275, -0.04, 0, 0);
    e.pon(extruir(rect(0.76, 0.6, 0.05), 0.034, { bisel: 0.014, seg: 3, curvas: 8 }), { m: mTab, color: P.vino, acabado: A.terciopeloSuave,
      ao: (x, y) => lerp(0.72, 1, suave(y, -0.44, -0.26)) });
    const marco = limpiaK(rect(0.7, 0.54, 0.04).getSpacedPoints(200));
    e.pon(tubo(marco.map((p) => V3(p.x, p.y, 0.0172)), 0.0028, movil ? 30 : 128, 4, true), { m: mTab, color: P.oroMetal, acabado: A.oro });
    for (const gy of [-0.1, 0.0, 0.1]) {
      e.pon(new THREE.CylinderGeometry(0.0015, 0.0015, 0.62, 4).rotateZ(Math.PI / 2).translate(0, gy, 0.0172), { m: mTab, color: P.oroMetal, acabado: A.oro });
    }
    // base de la gráfica (eje x) con filete de oro
    e.pon(extruir(rect(0.8, 0.17, 0.03), 0.12, { bisel: 0.016, seg: 3, curvas: 4 }).rotateX(-Math.PI / 2).translate(0.02, -0.39, -0.15),
      { color: P.ceramica, acabado: A.ceramica, ao: (x, y) => lerp(0.84, 1, suave(y, -0.45, -0.405)) });
    e.pon(new THREE.CylinderGeometry(0.0026, 0.0026, 0.74, 6).rotateZ(Math.PI / 2).translate(0.02, -0.331, -0.064), { color: P.oroMetal, acabado: A.oro });
    // barras de cerámica crema y olivo, biseladas
    const barra = (h) => extruir(rect(0.085, 0.085, 0.022), h, { bisel: 0.014, seg: 3, curvas: 3 }).rotateX(-Math.PI / 2).translate(0, h / 2, 0);
    const BX = [-0.29, -0.165, -0.04, 0.085], BH = [0.15, 0.24, 0.19, 0.29], BC = [P.ceramica, P.olivo, P.ceramica, P.olivo];
    BX.forEach((x, i) => e.pon(barra(BH[i]), { m: pose(new THREE.Matrix4(), x, -0.33, -0.15), color: BC[i], acabado: A.ceramica,
      ao: (x2, y) => lerp(0.8, 1, suave(y, -0.33, -0.28)) }));
    // barra caída: pivote en su arista inferior derecha; se estira hacia arriba (vértices sobre la mitad)
    const H0 = 0.12, ESTIRA = 0.26, PIV = [0.2525, -0.33, -0.15];
    e.pon(barra(H0).translate(-0.0425, 0, 0), { parte: 2, color: P.rosaClaro, acabado: A.ceramica, estira: H0 / 2 });
    // marca de verificación de oro: tubo que se dibuja (trazo 0 → 1) con remates redondos
    const visto = [V3(-0.07, 0.006, 0), V3(-0.05, -0.016, 0), V3(-0.028, -0.04, 0), V3(-0.012, -0.03, 0), V3(0.03, 0.02, 0), V3(0.082, 0.078, 0)];
    e.pon(tubo(visto, 0.013, S(36), S(8), false), { parte: 3, color: P.oroMetal, acabado: A.oroPulido });
    const remate = (p, tr) => { const g = new THREE.SphereGeometry(0.013, S(10), S(6)).translate(p.x, p.y, p.z); g.setAttribute('aTrazo', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(tr), 1)); return g; };
    e.pon(remate(visto[0], 0.0), { parte: 3, color: P.oroMetal, acabado: A.oroPulido });
    e.pon(remate(visto[visto.length - 1], 0.995), { parte: 3, color: P.oroMetal, acabado: A.oroPulido });
    // clientes: siluetas de terciopelo (cuerpo y cabeza) que se van
    const cuerpo = new THREE.Shape();
    cuerpo.moveTo(-0.05, 0); cuerpo.bezierCurveTo(-0.054, 0.05, -0.046, 0.1, 0, 0.104); cuerpo.bezierCurveTo(0.046, 0.1, 0.054, 0.05, 0.05, 0); cuerpo.lineTo(-0.05, 0);
    const cabeza = new THREE.Shape(); cabeza.absarc(0, 0, 0.032, 0, Math.PI * 2, false);
    const silueta = (parte, color, ac) => {
      e.pon(extruir(cuerpo, 0.034, { bisel: 0.011, seg: 3, curvas: 10 }), { parte, color, acabado: ac, ao: (x, y) => lerp(0.78, 1, suave(y, 0, 0.035)) });
      e.pon(extruir(cabeza, 0.034, { bisel: 0.011, seg: 3, curvas: 12 }).translate(0, 0.146, 0), { parte, color, acabado: ac });
    };
    silueta(4, P.vino, A.terciopelo); silueta(5, P.olivo, A.terciopeloSuave);
    destello(e, 6);
    // lupa: aro de oro biselado, cordón grabado, virola de oro y mango de terciopelo vino
    const RL = 0.118, RA = RL + 0.032;
    e.pon(torno([[RL, -0.016], [RL + 0.004, -0.0205], [RA - 0.006, -0.0205], [RA, -0.015], [RA, 0.015], [RA - 0.006, 0.0205], [RL + 0.004, 0.0205], [RL, 0.016], [RL, -0.016]], S(60)).rotateX(Math.PI / 2),
      { parte: 1, color: P.oroMetal, acabado: A.oro });
    if (!movil) e.pon(new THREE.TorusGeometry(RL + 0.016, 0.0032, 4, S(48)).translate(0, 0, 0.0215), { parte: 1, color: P.laton, acabado: A.oroPulido });
    const ANG = -Math.PI / 4;   // el mango sale abajo a la derecha
    const alMango = new THREE.Matrix4().makeRotationZ(ANG - Math.PI / 2);
    const y0 = RA - 0.006;
    e.pon(torno([[0.0001, y0], [0.022, y0], [0.026, y0 + 0.008], [0.026, y0 + 0.03], [0.031, y0 + 0.034], [0.031, y0 + 0.044], [0.026, y0 + 0.048], [0.0001, y0 + 0.049]], S(28)),
      { parte: 1, m: alMango, color: P.oroMetal, acabado: A.oro });
    const y1 = y0 + 0.046;
    e.pon(torno([[0.0001, y1], [0.024, y1], [0.027, y1 + 0.02], [0.032, y1 + 0.09], [0.033, y1 + 0.14], [0.029, y1 + 0.18], [0.02, y1 + 0.196], [0.0001, y1 + 0.2]], S(28)),
      { parte: 1, m: alMango, color: P.vino, acabado: A.terciopelo });
    e.pon(torno([[0.0001, y1 + 0.188], [0.016, y1 + 0.19], [0.021, y1 + 0.198], [0.016, y1 + 0.208], [0.0001, y1 + 0.211]], S(20)),
      { parte: 1, m: alMango, color: P.oroMetal, acabado: A.oro });

    const mat = materialIcono('diagnostico', NP);
    const m = malla(e.construye(), mat);

    // lente: vidrio con shader propio (fresnel, brillo, aberración leve y aumento real de la gráfica dibujada detrás)
    const RECT = { x: -0.46, y: -0.5, w: 0.92, h: 0.92 };   // zona de la gráfica en el lienzo (coordenadas del ícono)
    const PLANO = -0.11;                                     // plano de la gráfica (frente de las barras)
    const uL = {
      uGrafica: { value: tGrafica }, uInv: { value: new THREE.Matrix4() }, uCentro: { value: new THREE.Vector3() },
      uMag: { value: 1.7 }, uRect: { value: new THREE.Vector4(RECT.x, RECT.y, RECT.w, RECT.h) }, uPlano: { value: PLANO },
      uLuz: { value: new THREE.Vector3(-0.4, 0.8, 0.5).normalize() }, uRL: { value: RL },
    };
    const vidrio = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), fog: true, transparent: true, depthWrite: false,
      vertexShader: VS_VIDRIO, fragmentShader: FS_VIDRIO,
    });
    Object.assign(vidrio.uniforms, uL);
    recursos.mats.push(vidrio);
    const lenteGeo = torno([[RL + 0.002, 0.0], [RL * 0.8, 0.004], [RL * 0.55, 0.0075], [RL * 0.28, 0.0095], [0.0001, 0.010]], S(48)).rotateX(Math.PI / 2);
    const lente = new THREE.Mesh(lenteGeo, vidrio);
    lente.matrixAutoUpdate = false; lente.renderOrder = 2;
    lenteGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.9);
    const _mi = new THREE.Matrix4();
    let pieza = null, inclinacion = null, luzVista = null;
    lente.onBeforeRender = (r, escena) => {
      if (!renderVisto) renderVisto = r;
      if (!pieza) return;
      // la gráfica vive en el marco del ícono inclinado: su inversa lleva el rayo de cámara a ese marco
      _mi.multiplyMatrices(pieza.matrixWorld, inclinacion).invert();
      uL.uInv.value.copy(_mi);
      uL.uCentro.value.setFromMatrixPosition(lente.matrixWorld);
      if (luzVista === null) { luzVista = false; escena.traverse((o) => { if (!luzVista && o.isDirectionalLight) luzVista = o; }); }
      if (luzVista) uL.uLuz.value.subVectors(luzVista.position, luzVista.target.position).normalize();
    };

    // gráfica dibujada (lo que se ve aumentado en la lente): se redibuja solo cuando cambia
    let firma = '';
    const g = lGrafica.getContext('2d');
    function pintaGrafica(ang, est, traz, popV, ladeo) {
      const f = ang.toFixed(3) + est.toFixed(3) + traz.toFixed(2) + popV.toFixed(2);
      if (f === firma) return; firma = f;
      dibujaGrafica(g, { RECT, BX, BH, BC, PIV, H0, ang, est, traz, popV, ladeo });
      tGrafica.needsUpdate = true;
    }

    const L = Array.from({ length: NP }, () => new THREE.Matrix4());
    const mLupa = new THREE.Matrix4();
    function anima(t, s, k) {
      // lupa: barre la gráfica de izquierda a derecha; activa: va a la barra caída, se acerca y luego se aparta
      const bx = -0.1 + 0.18 * Math.sin(t * 0.8), by = -0.11 + 0.03 * Math.sin(t * 1.6 + 0.6);
      const ir = sale3(tramo(s, 0, 0.8)) * k, aparta = entraSale(tramo(s, 1.5, 2.5)) * k;
      // (la lente debe quedar centrada sobre la barra caída: el aumento solo muestra lo que está cerca de su centro)
      const sigue = suave(s, 0.95, 1.5) * k;   // acompaña a la barra mientras se levanta
      let x = lerp(bx, lerp(0.27, 0.19, sigue), ir), y = lerp(by, lerp(-0.165, -0.09, sigue), ir), z = 0.17;
      let rx = lerp(-0.34, -0.46, ir), ry = lerp(0.2 * Math.cos(t * 0.8), 0.1, ir), rz = lerp(0.07 * Math.sin(t * 0.8 + 1.2), -0.3, ir);
      x = lerp(x, -0.17, aparta); y = lerp(y, -0.02 + 0.015 * Math.sin(t * 1.3), aparta); rz = lerp(rz, 0.12, aparta); rx = lerp(rx, -0.28, aparta);
      const zoom = 1 + 0.1 * suave(s, 0.5, 0.95) * (1 - aparta) * k;
      pose(mLupa, x, y, z, rx, ry, rz, zoom);
      L[1].copy(mLupa);
      // barra caída: se levanta con rebote y crece hasta ser la más alta
      const sube = resorte(s - 1.0, 9, 0.56) * k;
      const ang = lerp(-Math.PI / 2, 0, sube), est = ESTIRA * sale3(tramo(s, 1.1, 2.1)) * k, ladeo = lerp(0.5, 0, sat(sube));
      pose(L[2], PIV[0], PIV[1], PIV[2], 0, ladeo, ang);
      // marca de verificación: se dibuja y salta un poco
      const traz = sale3(tramo(s, 1.9, 2.6)) * k;
      const popV = traz > 0 ? 1 + 0.25 * Math.sin(Math.PI * tramo(s, 1.9, 2.4)) : 1;
      const flota = 0.012 * Math.sin(t * 1.7);
      pose(L[3], 0.21, -0.33 + H0 + ESTIRA + 0.125 + flota, -0.11, 0, -0.15, 0, 1.25 * popV * (traz > 0 ? 1 : 0.0001));
      // clientes: caminan hacia el borde y se encogen; activos: dan la vuelta y regresan junto a la gráfica
      const vuelta = suave(s, 2.0, 3.0) * k;
      for (let j = 0; j < 2; j++) {
        const u = frac(t / 4.6 + j * 0.5);
        const cx = lerp(-0.04, -0.37, u), cz = lerp(0.38, 0.17, u);   // se van hacia el fondo, a la izquierda
        const esc = suave(u, 0, 0.12) * (1 - suave(u, 0.62, 0.98));
        const paso = Math.abs(Math.sin(t * 7 + j * 1.7)) * 0.012;
        const rxv = j === 0 ? -0.06 : 0.12, rzv = j === 0 ? 0.33 : 0.38;
        const salto = 0.02 * Math.max(0, Math.sin(Math.PI * tramo(s, 2.75 + j * 0.1, 3.15 + j * 0.1)));
        pose(L[4 + j],
          lerp(cx, rxv, vuelta), -0.45 + lerp(paso, salto, vuelta), lerp(cz, rzv, vuelta),
          0, lerp(-0.5 + 0.08 * Math.sin(t * 7 + j), -0.2 + j * 0.3, vuelta), lerp(0.06 * Math.sin(t * 7 + j * 1.7), 0, vuelta),
          lerp(esc * (j === 0 ? 1 : 0.86), j === 0 ? 1 : 0.86, vuelta) + 1e-4);
      }
      chispa(L[6], mat.uDatos[6], t, s - 2.35, k, 0.37, 0.3, -0.06, 1.5);
      pintaGrafica(ang, est, traz, popV, ladeo);
      mat.uDatos[2].x = est;
      mat.uDatos[3].y = traz < 0.001 ? -1 : traz;
    }
    function coloca(mIncl) {
      for (let i = 0; i < NP; i++) mat.uPartes[i].multiplyMatrices(mIncl, L[i]);
      lente.matrix.multiplyMatrices(mIncl, mLupa);
      lente.matrixWorldNeedsUpdate = true;
      inclinacion = mIncl;
    }
    return { NP, mallas: [m, lente], anima, coloca, alPoner: (g2) => { pieza = g2; } };
  }

  // ============================================================
  // 2 · MARCA — abanico de 7 muestras de la paleta con cantos de oro y eje de latón; sello que imprime el CN en lacre
  // ============================================================
  function marca() {
    const NP = 11;   // 0 fijo · 1..7 láminas · 8 sello · 9 lacre · 10 destello
    const e = ensamble();
    zocalo(e);
    const COL = [P.olivoHondo, P.olivo, P.crema2, P.rosaClaro, P.rosa, P.vino, P.vinoHondo];
    const PIV = [-0.04, -0.33, -0.13], INCL = -0.14;
    // lámina: rectángulo redondo con agujero para el eje; caras del color, cantos (y bisel) de oro
    const forma = rect(0.118, 0.56, 0.032, 0, 0.235);
    const ag = new THREE.Path(); ag.absarc(0, 0, 0.017, 0, Math.PI * 2, true); forma.holes.push(ag);
    const lamina = extruir(forma, 0.0105, { bisel: 0.0032, seg: 2, curvas: 6, crease: 40 });
    const banda = extruir(rect(0.094, 0.062, 0.012, 0, 0.438), 0.0016, { bisel: 0, curvas: 4 });
    const linea = (l) => new THREE.CylinderGeometry(0.0021, 0.0021, l, 4).rotateZ(Math.PI / 2);
    COL.forEach((c, i) => {
      const z = (i - 3) * 0.0118;
      // la lámina se oscurece un poco junto al eje, donde las demás la tapan
      e.pon(lamina, { parte: 1 + i, m: new THREE.Matrix4().makeTranslation(0, 0, z), color: c, lados: P.oroMetal, acabado: A.mate, acabadoLados: A.oro,
        ao: (x, y) => lerp(0.78, 1, suave(y, -0.03, 0.24)) });
      // etiqueta de papel impresa: dos renglones vino hondo y un hilo de oro debajo
      e.pon(banda, { parte: 1 + i, m: new THREE.Matrix4().makeTranslation(0, 0, z + 0.0062), color: P.papel, acabado: A.papel });
      e.pon(linea(0.056).translate(-0.011, 0.451, z + 0.0072), { parte: 1 + i, color: P.vinoHondo, acabado: A.mate });
      if (!movil) e.pon(linea(0.034).translate(-0.022, 0.433, z + 0.0072), { parte: 1 + i, color: P.vinoHondo, acabado: A.mate });
      e.pon(linea(0.07).translate(0, 0.398, z + 0.0058), { parte: 1 + i, color: P.oroMetal, acabado: A.oro });
    });
    // eje de latón: remache con cabezas abombadas
    const mEje = pose(new THREE.Matrix4(), PIV[0], PIV[1], PIV[2], INCL, 0, 0);
    e.pon(torno([[0.0001, -0.06], [0.02, -0.058], [0.027, -0.05], [0.026, -0.046], [0.013, -0.045], [0.013, 0.045], [0.026, 0.046], [0.027, 0.05], [0.02, 0.058], [0.0001, 0.061]], S(28)).rotateX(Math.PI / 2),
      { m: mEje, color: P.laton, acabado: A.oroPulido });
    // papel crema con filete de oro
    const mPapel = pose(new THREE.Matrix4(), 0.19, -0.446, 0.2, -Math.PI / 2, 0, -0.32);
    e.pon(extruir(rect(0.34, 0.26, 0.012), 0.008, { bisel: 0.0025, seg: 2, curvas: 4 }), { m: mPapel, color: P.papel, acabado: A.papel });
    const filete = limpiaK(rect(0.3, 0.22, 0.006).getSpacedPoints(120));
    if (!movil) e.pon(tubo(filete.map((p) => V3(p.x, p.y, 0.0043)), 0.0016, S(64), 3, true), { m: mPapel, color: P.oroMetal, acabado: A.oro });
    // sello: base de oro, cuello y mango torneado de terciopelo vino, anillo y remate de oro
    e.pon(torno([[0.0001, 0], [0.058, 0], [0.064, 0.004], [0.064, 0.016], [0.058, 0.02], [0.045, 0.024], [0.04, 0.032], [0.046, 0.038], [0.042, 0.046], [0.0001, 0.047]], S(30)),
      { parte: 8, color: P.oroMetal, acabado: A.oro });
    e.pon(torno([[0.0001, 0.044], [0.026, 0.044], [0.022, 0.07], [0.03, 0.12], [0.041, 0.17], [0.036, 0.205], [0.024, 0.228], [0.0225, 0.236]], S(26)),
      { parte: 8, color: P.vino, acabado: A.terciopelo });
    e.pon(torno([[0.022, 0.232], [0.029, 0.234], [0.031, 0.242], [0.029, 0.25], [0.022, 0.252]], S(26)), { parte: 8, color: P.oroMetal, acabado: A.oro });
    e.pon(torno([[0.0225, 0.25], [0.03, 0.254], [0.038, 0.262], [0.044, 0.274], [0.047, 0.288], [0.046, 0.3], [0.042, 0.311], [0.034, 0.32], [0.024, 0.326], [0.012, 0.329], [0.0001, 0.33]], S(26)),
      { parte: 8, color: P.vino, acabado: A.terciopelo });
    e.pon(new THREE.SphereGeometry(0.011, S(12), S(8)).translate(0, 0.336, 0), { parte: 8, color: P.oroMetal, acabado: A.oroPulido });
    // lacre: charco de cera vino con borde irregular; su relieve (el CN) sale de la textura cuando el sello imprime
    const RW = 0.092;
    e.pon(lacreGeo(THREE, RW, 0.016, S(44), movil ? 5 : 8), {
      parte: 9, color: 0x5C0236, acabado: A.lacre, pantalla: 3,
      uv: (x, y, z) => [(x / RW * 0.52 + 0.5) * (192 / 512), 1 - (320 + (z / RW * 0.52 + 0.5) * 192) / 512],
    });

    destello(e, 10);
    const uS = { uSello: { value: 0 }, uOroSello: { value: new THREE.Color(P.oro).multiplyScalar(1.15) } };
    const mat = materialIcono('marca', NP, { uniforms: uS, params: { bumpMap: tMixta, bumpScale: 0 } });
    const m = malla(e.construye(), mat);

    const L = Array.from({ length: NP }, () => new THREE.Matrix4());
    const mFan = pose(new THREE.Matrix4(), PIV[0], PIV[1], PIV[2], INCL, 0.06, 0), _r = new THREE.Matrix4();
    function anima(t, s, k) {
      // abanico: respira; activo: se abre en 140° con un rebote por lámina
      const abre = 1 + 0.16 * Math.sin(t * 0.9);
      for (let i = 0; i < 7; i++) {
        const reposo = (-0.1 + (i - 3) * 0.155 * abre) + 0.025 * Math.sin(t * 1.1 + i * 0.4);
        const activo = (-0.03 + (i - 3) * (140 / 6) * Math.PI / 180);
        const a = lerp(reposo, activo, resorte(s - 0.04 * i, 10, 0.45) * k);
        L[1 + i].multiplyMatrices(mFan, _r.makeRotationZ(a));
      }
      // sello: flota; activo: baja, imprime (se aplasta) y sube dejando el CN
      const baja = entra2(tramo(s, 1.0, 1.36)), sube = sale3(tramo(s, 1.72, 2.45)), apoya = baja * (1 - sube);   // baja cuando el abanico ya se abrió
      const hReposo = -0.25 + 0.018 * Math.sin(t * 1.3), hArriba = -0.16;
      const hSello = -0.442 + 0.0165;
      let y = lerp(hReposo, hSello, apoya * k);
      y = lerp(y, lerp(hReposo, hArriba, 1 - suave(s, 3.2, 4.2)), sube * k);
      const aplasta = Math.sin(Math.PI * tramo(s, 1.34, 1.72)) * k;
      const inclina = (1 - apoya * k) * 0.1;
      pose(L[8], 0.19, y, 0.2, inclina * 0.6 + 0.02 * Math.sin(t * 1.1), 0.3 * Math.sin(t * 0.5), inclina, 1 + 0.03 * aplasta, 1 - 0.07 * aplasta, 1 + 0.03 * aplasta);
      // lacre: gota abombada que el sello aplasta en un disco; el relieve aparece al apoyar
      const plano = suave(s, 1.32, 1.42) * k;
      const ensancha = 1 + 0.06 * Math.sin(Math.PI * tramo(s, 1.36, 1.86)) * k;
      pose(L[9], 0.19, -0.442, 0.2, 0, 0.5, 0, lerp(0.72, 1, plano) * ensancha, lerp(2.2, 1, plano), lerp(0.72, 1, plano) * ensancha);
      const marcaCN = suave(s, 1.36, 1.56) * k;
      mat.m.bumpScale = 2.4 * marcaCN; uS.uSello.value = marcaCN;
      chispa(L[10], mat.uDatos[10], t, s - 1.9, k, 0.31, -0.22, 0.25, 1.5);
    }
    function coloca(mIncl) { for (let i = 0; i < NP; i++) mat.uPartes[i].multiplyMatrices(mIncl, L[i]); }
    return { NP, mallas: [m], anima, coloca };
  }

  // ============================================================
  // 3 · PÁGINA WEB — teléfono biselado con marco de oro rosado, isla de cámara y una página de Casa Núcleo que se
  //     desplaza sola; ventana de navegador detrás; un cursor toca el botón y salta un destello
  // ============================================================
  function web() {
    const NP = 5;   // 0 fijo · 1 teléfono · 2 navegador · 3 cursor · 4 destello
    const e = ensamble();
    zocalo(e);
    // teléfono: cuerpo extruido con bisel (frente y dorso de cristal vino hondo, cantos de oro rosado)
    const TW = 0.32, TH = 0.64, SW = 0.29, SH = 0.61;
    e.pon(extruir(rect(TW, TH, 0.056), 0.042, { bisel: 0.011, seg: 4, curvas: 10, crease: 40 }), { parte: 1, color: P.vinoHondo, lados: P.oroRosado, acabado: A.cristal, acabadoLados: A.oro });
    const pant = new THREE.ShapeGeometry(rect(SW, SH, 0.043), S(10));
    { const p = pant.attributes.position, uv = pant.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / SW + 0.5, p.getY(i) / SH + 0.5); }
    e.pon(pant.translate(0, 0, 0.0212), { parte: 1, color: 0xffffff, acabado: A.pantalla, pantalla: 1, uv: true });
    e.pon(extruir(rect(0.082, 0.024, 0.012), 0.004, { bisel: 0.0015, seg: 2, curvas: 6 }).translate(0, SH / 2 - 0.027, 0.0225), { parte: 1, color: P.vinoHondo, acabado: A.cristal });
    e.pon(new THREE.SphereGeometry(0.0055, 10, 8).scale(1, 1, 0.4).translate(0.024, SH / 2 - 0.027, 0.0245), { parte: 1, color: P.olivoHondo, acabado: A.cristal });
    for (const [yb, hb] of [[0.17, 0.05], [0.09, 0.07], [0.0, 0.07]]) {
      e.pon(extruir(rect(hb, 0.016, 0.008), 0.012, { bisel: 0.003, seg: 2, curvas: 4 }).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(-TW / 2 - 0.002, yb, 0), { parte: 1, color: P.oroRosado, acabado: A.oro });
    }
    // navegador: marco de cerámica papel, barra con tres puntos y dirección, y su pantalla
    const NW = 0.8, NH = 0.54;
    e.pon(extruir(rect(NW, NH, 0.035), 0.026, { bisel: 0.009, seg: 3, curvas: 6 }), { parte: 2, color: P.papel, acabado: A.ceramica });
    [P.vino, P.rosaClaro, P.olivo].forEach((c, i) => e.pon(new THREE.SphereGeometry(0.0095, 12, 8).scale(1, 1, 0.45).translate(-NW / 2 + 0.04 + i * 0.03, NH / 2 - 0.036, 0.0135), { parte: 2, color: c, acabado: A.ceramica }));
    e.pon(extruir(rect(0.34, 0.024, 0.012), 0.004, { bisel: 0.0014, seg: 2, curvas: 4 }).translate(0.03, NH / 2 - 0.036, 0.0135), { parte: 2, color: P.crema2, acabado: A.mate });
    const npant = new THREE.PlaneGeometry(NW - 0.04, NH - 0.09, 1, 1);
    e.pon(npant.translate(0, -0.03, 0.0134), { parte: 2, color: 0xffffff, acabado: A.pantalla, pantalla: 2, uv: true });
    // cursor: flecha de cerámica papel con canto de terciopelo vino
    const flecha = new THREE.Shape();
    [[0, 0], [0, -0.156], [0.037, -0.12], [0.061, -0.176], [0.084, -0.166], [0.06, -0.111], [0.109, -0.109]].forEach(([x, y], i) => (i ? flecha.lineTo(x, y) : flecha.moveTo(x, y)));
    flecha.lineTo(0, 0);
    e.pon(extruir(flecha, 0.026, { bisel: 0.0075, seg: 3, curvas: 2, crease: 40 }), { parte: 3, color: P.papel, lados: P.vino, acabado: A.ceramica, acabadoLados: A.terciopelo });
    // destello: estrella fina del logo (cuatro puntas cóncavas) que salta del botón
    e.pon(extruir(estrella4(0.075, 0.05), 0.012, { bisel: 0.004, seg: 2, curvas: 8 }), { parte: 4, color: P.oroMetal, acabado: A.oroPulido });
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      e.pon(new THREE.CylinderGeometry(0.0035, 0.0012, 0.05, 6).translate(0, 0.075, 0).rotateZ(a), { parte: 4, color: P.oroMetal, acabado: A.oroPulido });
    }

    const VISTA = 256 * SH / SW, TOQUE = new THREE.Vector2(128, 952), MAXS = 1024 - VISTA;
    const uW = {
      uNavegador: { value: tMixta }, uScroll: { value: 0 }, uVista: { value: VISTA },
      uToque: { value: new THREE.Vector4(TOQUE.x, TOQUE.y, 0, 0) }, uLuzPantalla: { value: 0.86 },
    };
    const mat = materialIcono('web', NP, { uniforms: uW, params: { map: tPantalla } });
    const m = malla(e.construye(), mat);

    const L = Array.from({ length: NP }, () => new THREE.Matrix4());
    const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
    const _rc = new THREE.Matrix4(), _ec = new THREE.Euler();
    function anima(t, s, k) {
      // navegador: flota despacio detrás
      pose(L[2], -0.13, 0.1 + 0.012 * Math.sin(t * 0.6 + 2), -0.25, -0.05, 0.36 + 0.03 * Math.sin(t * 0.4), 0.01 * Math.sin(t * 0.5));
      // teléfono: se mece; activo: gira 25° hacia el frente
      const gira = resorte(s, 7, 0.5) * k;
      pose(L[1], 0.12, -0.03 + 0.014 * Math.sin(t * 1.1), 0.08,
        -0.06 + 0.02 * Math.sin(t * 0.7), lerp(-0.26 + 0.07 * Math.sin(t * 0.7), -0.26 + 25 * Math.PI / 180, gira), 0.035 * Math.sin(t * 0.5 + 1) * (1 - gira));
      // página: baja y sube leyendo; activa: llega hasta el botón de "Agenda tu videollamada"
      const ida = 1 - Math.abs(2 * frac(t / 12) - 1);
      const lee = entraSale(tramo(ida, 0.12, 0.88)) * MAXS * 0.86;
      const scroll = lerp(lee, MAXS, entraSale(tramo(s, 0.15, 1.0)) * k);
      uW.uScroll.value = scroll;
      // punto del botón en la pantalla (coordenadas del teléfono) y su normal
      const vB = 1 - (TOQUE.y - scroll) / VISTA;
      _v.set(0, (vB - 0.5) * SH, 0.0215).applyMatrix4(L[1]);
      _n.set(0, 0, 1).applyMatrix3(_m3.setFromMatrix4(L[1])).normalize();
      L[1].decompose(_p, _q, _s);
      // cursor: flota junto al teléfono; activo: va al botón, toca y se retira un poco
      const va = entraSale(tramo(s, 0.8, 1.25)) * k;
      const toca = Math.sin(Math.PI * tramo(s, 1.25, 1.45)) * k;
      const lejos = lerp(0.075, 0.012, toca);
      const hx = 0.37 + 0.03 * Math.sin(t * 0.9), hy = -0.13 + 0.03 * Math.sin(t * 1.3 + 1), hz = 0.3 + 0.02 * Math.sin(t * 0.8);
      const cx = lerp(hx, _v.x + _n.x * lejos + 0.004, va), cy = lerp(hy, _v.y + _n.y * lejos + lejos * 0.3, va), cz = lerp(hz, _v.z + _n.z * lejos, va);
      L[3].compose(_p.set(cx, cy, cz), _q, _s.setScalar(1));
      _ec.set(lerp(0.25, 0.1, va), lerp(-0.35, 0.05, va), lerp(0.18, 0.12, va));
      L[3].multiply(_rc.makeRotationFromEuler(_ec));
      // destello: estrella de oro que salta del botón y se apaga; onda en la pantalla
      const u = tramo(s, 1.32, 2.05);
      const esc = (u > 0 && u < 1 ? Math.sin(Math.PI * Math.pow(u, 0.6)) : 0) * k;
      const sal = 0.03 + 0.14 * sale3(u);
      L[4].compose(_p.set(_v.x + _n.x * sal - 0.03, _v.y + _n.y * sal + 0.05 * sale3(u), _v.z + _n.z * sal), _q, _s.setScalar(esc * 1.25 + 1e-4));
      L[4].multiply(_rc.makeRotationZ(u * 1.4));
      mat.uDatos[4].z = 0.75 * esc;
      uW.uToque.value.set(TOQUE.x, TOQUE.y, tramo(s, 1.32, 2.1), (s > 1.32 ? 1 - tramo(s, 2.1, 3.1) * 0.85 : 0) * k);
    }
    function coloca(mIncl) { for (let i = 0; i < NP; i++) mat.uPartes[i].multiplyMatrices(mIncl, L[i]); }
    return { NP, mallas: [m], anima, coloca };
  }

  // ============================================================
  // 4 · GOOGLE, REDES Y ANUNCIOS — alfiler de terciopelo vino con hueco crema, anillos de pulso olivo,
  //     burbujas de chat y corazón, cinco estrellas de oro y un megáfono que lanza ondas
  // ============================================================
  function anuncios() {
    const NP = 19;   // 0 fijo · 1 alfiler · 2, 3 burbujas · 4 corazón · 5 tarjeta · 6..10 estrellas · 11 megáfono · 12..14 anillos · 15..17 ondas · 18 destello
    const e = ensamble();
    zocalo(e);
    // alfiler: gota extruida muy biselada (acolchada) con hueco; dentro, un botón de cerámica crema
    const RC = 0.135, HC = 0.325, phi = Math.asin(RC / HC);
    const gota = new THREE.Shape();
    gota.moveTo(0, 0); gota.lineTo(RC * Math.cos(phi), HC - RC * Math.sin(phi));
    gota.absarc(0, HC, RC, -phi, Math.PI + phi, false); gota.lineTo(0, 0);
    const hueco = new THREE.Path(); hueco.absarc(0, HC, 0.056, 0, Math.PI * 2, true); gota.holes.push(hueco);
    e.pon(extruir(gota, 0.12, { bisel: 0.036, seg: movil ? 3 : 4, curvas: 26, crease: 60 }), { parte: 1, color: P.vino, acabado: A.terciopelo });
    e.pon(torno([[0.0001, -0.03], [0.04, -0.028], [0.054, -0.02], [0.057, 0], [0.054, 0.02], [0.04, 0.03], [0.0001, 0.034]], S(32)).rotateX(Math.PI / 2).translate(0, HC, 0.016),
      { parte: 1, color: P.ceramica, acabado: A.mate });
    // anillos de pulso en el suelo (crecen desde el alfiler y se hunden en el zócalo)
    const anillo = torno([[1.0, 0], [0.985, 0.006], [0.94, 0.006], [0.925, 0]], S(44));
    for (let i = 0; i < 3; i++) e.pon(anillo, { parte: 12 + i, color: P.olivo, acabado: A.ceramica });
    // burbujas de chat: cerámica papel con tres puntos vino; cerámica olivo con dos líneas papel
    e.pon(extruir(burbuja(0.2, 0.13, 0.05, -0.045, -1), 0.046, { bisel: 0.012, seg: 3, curvas: 8, crease: 55 }), { parte: 2, color: P.papel, acabado: A.ceramica });
    for (let i = -1; i <= 1; i++) e.pon(new THREE.SphereGeometry(0.0135, 10, 6).scale(1, 1, 0.55).translate(i * 0.046, 0, 0.023), { parte: 2, color: P.vino, acabado: A.terciopelo });
    e.pon(extruir(burbuja(0.16, 0.105, 0.045, 0.035, 1), 0.04, { bisel: 0.011, seg: 3, curvas: 8, crease: 55 }), { parte: 3, color: P.olivo, acabado: A.ceramica });
    for (const [w, y] of [[0.09, 0.016], [0.06, -0.016]]) e.pon(extruir(rect(w, 0.013, 0.0065, (w - 0.09) / 2, y), 0.004, { bisel: 0.0015, seg: 1, curvas: 4 }).translate(0, 0, 0.02), { parte: 3, color: P.papel, acabado: A.mate });
    // corazón acolchado de terciopelo rosa
    e.pon(extruir(corazon(0.13), 0.05, { bisel: 0.02, seg: 4, curvas: 14, crease: 60 }), { parte: 4, color: P.rosa, acabado: A.terciopelo });
    // tarjeta de reseña: píldora de cerámica con cinco estrellas de oro
    e.pon(extruir(rect(0.5, 0.098, 0.049), 0.034, { bisel: 0.012, seg: 3, curvas: 10 }), { parte: 5, color: P.papel, acabado: A.ceramica });
    const est = extruir(estrella5(0.037, 0.017), 0.016, { bisel: 0.0055, seg: 2, curvas: 1, crease: 35 });
    for (let i = 0; i < 5; i++) e.pon(est, { parte: 6 + i, color: P.oroMetal, acabado: A.oroPulido });
    // megáfono: cuerpo de cerámica papel, interior de terciopelo vino, borde de oro y empuñadura vino
    e.pon(torno([[0.0001, -0.03], [0.02, -0.03], [0.026, -0.022], [0.028, 0.0], [0.032, 0.03], [0.05, 0.09], [0.07, 0.15], [0.077, 0.172]], S(30)), { parte: 11, color: P.papel, acabado: A.ceramica });
    e.pon(torno([[0.073, 0.174], [0.062, 0.15], [0.044, 0.095], [0.027, 0.035], [0.0001, 0.025]], S(30)), { parte: 11, color: P.vino, acabado: A.terciopelo });
    e.pon(new THREE.TorusGeometry(0.0755, 0.0065, 6, S(30)).rotateX(Math.PI / 2).translate(0, 0.174, 0), { parte: 11, color: P.oroMetal, acabado: A.oro });
    if (!movil) e.pon(new THREE.TorusGeometry(0.0295, 0.0045, 4, S(20)).rotateX(Math.PI / 2).translate(0, 0.01, 0), { parte: 11, color: P.oroMetal, acabado: A.oro });
    // empuñadura: sale del cuerpo hacia abajo, como la de un megáfono de mano
    e.pon(extruir(rect(0.075, 0.028, 0.014), 0.024, { bisel: 0.008, seg: 2, curvas: 4 }).translate(0.052, 0.0, 0).rotateZ(-0.35).translate(0, 0.05, 0), { parte: 11, color: P.vino, acabado: A.terciopelo });
    // ondas del megáfono: arcos de oro que se dibujan y se borran (trazo)
    const arco = new THREE.TorusGeometry(1, 0.05, 5, S(26), 1.5);
    { const n = arco.attributes.position.count, tr = new Float32Array(n), tub = S(26); for (let i = 0; i < n; i++) tr[i] = (i % (tub + 1)) / tub; arco.setAttribute('aTrazo', new THREE.BufferAttribute(tr, 1)); }
    arco.rotateZ(Math.PI / 2 - 0.75);
    for (let i = 0; i < 3; i++) e.pon(arco, { parte: 15 + i, color: P.oroMetal, acabado: A.oro });
    destello(e, 18);

    const mat = materialIcono('anuncios', NP);
    const m = malla(e.construye(), mat);

    const L = Array.from({ length: NP }, () => new THREE.Matrix4());
    const PIN = [0.03, -0.335, -0.03], _w = new THREE.Matrix4(), _w2 = new THREE.Matrix4(), _w3 = new THREE.Matrix4();
    function anima(t, s, k) {
      // alfiler: flota y late; activo: un salto con rebote
      const lat = latido(t, 1.6), salto = Math.sin(Math.PI * tramo(s, 0, 0.45)) * k;
      const esc = 1 + 0.045 * lat + 0.08 * salto;
      pose(L[1], PIN[0], PIN[1] + 0.022 * Math.sin(t * 1.5) + 0.05 * salto, PIN[2], 0, 0.32 * Math.sin(t * 0.45), 0.03 * Math.sin(t * 0.9), esc);
      // anillos de pulso olivo en el suelo
      for (let i = 0; i < 3; i++) {
        const u = frac(t / 2.4 + i / 3);
        const R = lerp(0.07, 0.4, sale3(u)), y = -0.45 - 0.008 * (1 - suave(u, 0, 0.12)) - 0.009 * suave(u, 0.72, 1);
        pose(L[12 + i], PIN[0], y, PIN[2], 0, 0, 0, R, 1, R);
      }
      // burbujas y corazón: guardados junto al alfiler; activos: suben y flotan
      const B = [
        { r: [0.21, 0.04, -0.1], a: [0.29, 0.29, 0.02], e0: 0.66, d: 0.2 },
        { r: [-0.18, -0.0, -0.12], a: [-0.3, 0.2, 0.04], e0: 0.62, d: 0.34 },
        { r: [0.05, 0.03, -0.16], a: [0.03, 0.39, 0.06], e0: 0.45, d: 0.48 },
      ];
      B.forEach((b, i) => {
        const q = resorte(s - b.d, 8, 0.5) * k, f = t * 1.2 + i * 2.1;
        pose(L[2 + i], lerp(b.r[0], b.a[0], q) + 0.01 * Math.sin(f * 0.7), lerp(b.r[1], b.a[1], q) + 0.018 * Math.sin(f), lerp(b.r[2], b.a[2], q),
          0.05 * Math.sin(f * 0.8), lerp(-0.3, -0.12, q) * (i === 1 ? -1 : 1) + 0.12 * Math.sin(f * 0.5), 0.06 * Math.sin(f * 0.6), lerp(b.e0, 1, q));
      });
      // reseña: cinco estrellas que se encienden una a una
      pose(L[5], 0.0, -0.36 + 0.008 * Math.sin(t * 1.2), 0.3, -0.42, 0, 0);
      for (let i = 0; i < 5; i++) {
        const u = s - (0.65 + i * 0.16);
        const enc = sat(u / 0.22) * k, pop = 1 + 0.35 * Math.sin(Math.PI * tramo(u, 0, 0.3)) * k;
        _w.makeTranslation(-0.18 + i * 0.09, 0, 0.02);
        L[6 + i].multiplyMatrices(L[5], _w).multiply(pose(_w2, 0, 0, 0, 0, 0, 0.1 * Math.sin(t * 0.8 + i) * (1 - enc), pop));
        mat.uDatos[6 + i].z = lerp(-0.4, 0.55, enc);
      }
      chispa(L[18], mat.uDatos[18], t, s - 1.5, k, 0.31, -0.21, 0.33, 1.4);
      // megáfono: tranquilo; activo: vibra y lanza ondas
      const vibra = suave(s, 1.2, 1.5) * k * 0.035 * Math.sin(t * 38);
      pose(L[11], -0.31, -0.25 + 0.012 * Math.sin(t * 1.1 + 2), 0.12, 0.2, 0.35, 0.72 + vibra);
      for (let i = 0; i < 3; i++) {
        const u = s < 1.25 ? -1 : frac((s - 1.25) / 1.3 + i / 3);
        const vis = u < 0 ? 0 : k;
        const R = lerp(0.07, 0.24, u);
        _w.makeTranslation(0, 0.17, 0).multiply(_w3.makeScale(R, R, R));
        L[15 + i].multiplyMatrices(L[11], _w);
        const ancho = vis * Math.sin(Math.PI * sat(u));
        mat.uDatos[15 + i].set(0, 0.5 + ancho / 2, 0, 0.5 - ancho / 2);
        if (vis === 0) mat.uDatos[15 + i].set(0, -1, 0, 2);
      }
    }
    function coloca(mIncl) { for (let i = 0; i < NP; i++) mat.uPartes[i].multiplyMatrices(mIncl, L[i]); }
    return { NP, mallas: [m], anima, coloca };
  }

  // ---------- montaje: un THREE.Group por ícono, todos dentro de grupo ----------
  const constructores = { diagnostico, marca, web, anuncios };
  const grupo = new THREE.Group(); grupo.name = 'iconos-servicios';
  const piezas = {}, internos = {}, estado = {};
  ICONOS.forEach((clave, i) => {
    const ic = constructores[clave]();
    const g = new THREE.Group(); g.name = 'icono-' + clave;
    ic.mallas.forEach((o) => g.add(o));
    if (ic.alPoner) ic.alPoner(g);
    g.position.x = (i - 1.5) * 1.3;   // fila de referencia; el integrador los coloca donde quiera
    grupo.add(g);
    piezas[clave] = g; internos[clave] = ic;
    estado[clave] = { on: false, tOn: -1e9, tOff: -1e9, incl: new THREE.Matrix4() };
  });

  // ---------- entorno pintado (crema arriba, vino tenue abajo, cajas de luz) → PMREM ----------
  function creaEntorno(r) {
    try {
      const c = lienzo(512, 256);
      dibujaEntorno(c);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
      const pm = new THREE.PMREMGenerator(r);
      const rt = pm.fromEquirectangular(t);
      pm.dispose(); t.dispose();
      ICONOS.forEach((k) => internos[k].mallas.forEach((o) => { if (o.material.isMeshPhysicalMaterial) { o.material.envMap = rt.texture; o.material.needsUpdate = true; } }));
      return rt;
    } catch (err) { return { dispose() {} }; }
  }

  // ---------- actualización por cuadro ----------
  const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _a = new THREE.Matrix4(), _b = new THREE.Matrix4();
  let primera = true;
  function actualiza({ t = 0, activo = null, puntero = null, tActivo = null } = {}) {
    if (!entorno && renderVisto) entorno = creaEntorno(renderVisto);
    const px = puntero ? Math.max(-1, Math.min(1, puntero.x || 0)) : 0, py = puntero ? Math.max(-1, Math.min(1, puntero.y || 0)) : 0;
    ICONOS.forEach((clave, i) => {
      const st = estado[clave], ic = internos[clave], debe = activo === clave;
      // instante de activación y de apagado (solo aquí vive el estado)
      if (debe && !st.on) { st.on = true; st.tOn = primera ? 0 : t; }
      else if (!debe && st.on) { st.on = false; st.tOff = t; }
      if (debe && tActivo != null) st.tOn = tActivo;
      let s, k;
      if (st.on) { s = t - st.tOn; k = reduce ? suave(s, 0, 0.35) : 1; }
      else { s = Math.max(0, st.tOff - st.tOn); k = 1 - suave(t - st.tOff, 0, reduce ? 0.35 : 0.9); }
      if (st.tOn < -1e8) { s = 0; k = 0; }
      // movimiento reducido: pose fija y bonita; activo = pose final, con un corte suave
      const tc = reduce ? 1.3 + i * 0.7 : t;
      if (reduce) s = 30;
      ic.anima(tc, s, k);
      // deriva del puntero: el ícono se inclina hacia el cursor (giro sobre la base)
      const yaw = reduce ? 0 : px * 0.34 + 0.05 * Math.sin(t * 0.37 + i * 1.7);
      const pitch = reduce ? 0 : -py * 0.07 + 0.012 * Math.sin(t * 0.5 + i);
      _e.set(pitch, yaw, 0); _q.setFromEuler(_e);
      st.incl.makeTranslation(0, -0.5, 0).multiply(_a.makeRotationFromQuaternion(_q)).multiply(_b.makeTranslation(0, 0.5, 0));
      ic.coloca(st.incl);
    });
    primera = false;
  }

  function dispose() {
    grupo.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    recursos.mats.forEach((m) => m.dispose());
    recursos.texs.forEach((t) => t.dispose());
    if (entorno) entorno.dispose();
    if (grupo.parent) grupo.parent.remove(grupo);
  }

  actualiza({ t: 0 });
  primera = true;
  return { grupo, piezas, actualiza, dispose };

  // ---------- lienzos ----------
  function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function textura(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  // estrella del logo: cuatro puntas con lados cóncavos
  function estrella4(alto, ancho) {
    const s = new THREE.Shape(), k = 0.1 * ancho;
    s.moveTo(0, alto / 2);
    s.quadraticCurveTo(k, k, ancho / 2, 0); s.quadraticCurveTo(k, -k, 0, -alto / 2);
    s.quadraticCurveTo(-k, -k, -ancho / 2, 0); s.quadraticCurveTo(-k, k, 0, alto / 2);
    return s;
  }
  function estrella5(R, r) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
    s.closePath(); return s;
  }
  function corazon(k) {
    const s = new THREE.Shape();
    s.moveTo(0, -0.5 * k);
    s.bezierCurveTo(-0.16 * k, -0.33 * k, -0.52 * k, -0.1 * k, -0.5 * k, 0.16 * k);
    s.bezierCurveTo(-0.48 * k, 0.44 * k, -0.16 * k, 0.56 * k, 0, 0.3 * k);
    s.bezierCurveTo(0.16 * k, 0.56 * k, 0.48 * k, 0.44 * k, 0.5 * k, 0.16 * k);
    s.bezierCurveTo(0.52 * k, -0.1 * k, 0.16 * k, -0.33 * k, 0, -0.5 * k);
    return s;
  }
  // burbuja de chat: rectángulo redondo con cola abajo (dir -1 a la izquierda, 1 a la derecha)
  function burbuja(w, h, r, colaX, dir) {
    const s = new THREE.Shape(), x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
    s.moveTo(x0 + r, y0);
    const a = colaX - 0.028, b = colaX + 0.028, px = colaX + dir * 0.034, py = y0 - 0.042;
    if (dir < 0) { s.lineTo(a, y0); s.quadraticCurveTo(a - 0.002, y0 - 0.022, px, py); s.quadraticCurveTo(a + 0.018, y0 - 0.016, b, y0); }
    else { s.lineTo(a, y0); s.quadraticCurveTo(b - 0.018, y0 - 0.016, px, py); s.quadraticCurveTo(b + 0.002, y0 - 0.022, b, y0); }
    s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
    s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }
}

// ============================================================
// Herramientas de geometría: formas, extrusión biselada con normales suaves, torno, tubo con trazo y ensamble
// ============================================================
function kit(THREE, movil) {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
  // compone una matriz desde posición, giro (Euler XYZ) y escala
  function pose(m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e);
    return m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  }
  // rectángulo de esquinas redondas centrado en (cx, cy)
  function rect(w, h, r, cx = 0, cy = 0) {
    const s = new THREE.Shape(), x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2;
    r = Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4));
    s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
    s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }
  // normales suaves con pliegue: promedia las caras que comparten vértice si el ángulo es menor que 'grados'
  // (ExtrudeGeometry trae normales planas por triángulo: así los biseles se ven redondos y las puntas siguen nítidas)
  function suaviza(geo, grados) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position, n = P.count, lim = Math.cos(grados * Math.PI / 180);
    const fn = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
      b.sub(a); c.sub(a); b.cross(c);
      for (let k = 0; k < 3; k++) { fn[(i + k) * 3] = b.x; fn[(i + k) * 3 + 1] = b.y; fn[(i + k) * 3 + 2] = b.z; }
    }
    const mapa = new Map(), q = (v) => Math.round(v * 2e4);
    for (let i = 0; i < n; i++) {
      const key = q(P.getX(i)) + ',' + q(P.getY(i)) + ',' + q(P.getZ(i));
      let l = mapa.get(key); if (!l) mapa.set(key, (l = [])); l.push(i);
    }
    const N = new Float32Array(n * 3);
    for (const l of mapa.values()) {
      for (const i of l) {
        const fx = fn[i * 3], fy = fn[i * 3 + 1], fz = fn[i * 3 + 2], li = Math.hypot(fx, fy, fz) || 1;
        let sx = 0, sy = 0, sz = 0;
        for (const j of l) {
          const gx = fn[j * 3], gy = fn[j * 3 + 1], gz = fn[j * 3 + 2], lj = Math.hypot(gx, gy, gz) || 1;
          if ((fx * gx + fy * gy + fz * gz) / (li * lj) >= lim) { sx += gx; sy += gy; sz += gz; }
        }
        const ls = Math.hypot(sx, sy, sz) || 1;
        N[i * 3] = sx / ls; N[i * 3 + 1] = sy / ls; N[i * 3 + 2] = sz / ls;
      }
    }
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    return g;
  }
  // contorno limpio: sin puntos repetidos (los arcos de three dejan puntos casi iguales que rompen el bisel)
  function limpia(pts) {
    const out = [];
    for (const p of pts) if (!out.length || out[out.length - 1].distanceTo(p) > 1e-5) out.push(p);
    if (out.length > 2 && out[0].distanceTo(out[out.length - 1]) < 1e-5) out.pop();
    return out;
  }
  // extrusión centrada en z con bisel hacia dentro (la forma conserva su tamaño exterior)
  function extruir(forma, grosor, { bisel = 0.01, seg = 3, curvas = 12, crease = 50 } = {}) {
    const prof = Math.max(0.0004, grosor - 2 * bisel);
    const segB = movil ? Math.max(1, Math.round(seg * 0.5)) : seg;
    const ext = forma.extractPoints(Math.max(2, Math.round(curvas * (movil ? 0.26 : 0.55))));
    const f = new THREE.Shape(limpia(ext.shape));
    f.holes = ext.holes.map((h) => new THREE.Path(limpia(h)));
    const g = new THREE.ExtrudeGeometry(f, {
      depth: prof, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.92, bevelOffset: -bisel * 0.92,
      bevelSegments: segB, curveSegments: 1,
    });
    g.translate(0, 0, -prof / 2);
    return suaviza(g, crease);
  }
  // torno alrededor de y (perfil de abajo hacia arriba por fuera: normales hacia fuera)
  function torno(perfil, seg) { return new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg); }
  // tubo por puntos con atributo aTrazo (0 al inicio, 1 al final) para dibujarlo poco a poco
  function tubo(puntos, radio, segs, radial, cerrado) {
    const curva = new THREE.CatmullRomCurve3(puntos, cerrado, 'catmullrom', 0.35);
    const g = new THREE.TubeGeometry(curva, segs, radio, radial, cerrado);
    const n = g.attributes.position.count, tr = new Float32Array(n);
    for (let i = 0; i < n; i++) tr[i] = Math.floor(i / (radial + 1)) / segs;
    if (!cerrado) g.setAttribute('aTrazo', new THREE.BufferAttribute(tr, 1));
    return g;
  }
  // ensamble: une todas las piezas de un ícono en una sola geometría con color, acabado, pieza y extras por vértice
  function ensamble() {
    const trozos = [];
    const api = {
      pon(geo, o = {}) { trozos.push(Object.assign({ geo }, o)); return api; },
      construye() {
        const lista = trozos.map((tr) => {
          let g = tr.geo.index ? tr.geo.toNonIndexed() : tr.geo.clone();
          if (!g.attributes.normal) g.computeVertexNormals();
          if (tr.m) g.applyMatrix4(tr.m);
          return { tr, g };
        });
        const n = lista.reduce((s, x) => s + x.g.attributes.position.count, 0);
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
        const mat = new Float32Array(n * 4), par = new Float32Array(n), ext = new Float32Array(n * 4);
        const c1 = new THREE.Color(), c2 = new THREE.Color();
        let o = 0;
        for (const { tr, g } of lista) {
          const Pp = g.attributes.position, Nn = g.attributes.normal, Uu = g.attributes.uv, Tt = g.attributes.aTrazo;
          c1.setHex(tr.color != null ? tr.color : 0xffffff); c2.setHex(tr.lados != null ? tr.lados : (tr.color != null ? tr.color : 0xffffff));
          const a1 = tr.acabado || [0.5, 0, 0, 0], a2 = tr.acabadoLados || a1;
          let li = 0, lf = 0;
          if (tr.lados != null || tr.acabadoLados) { const gr = g.groups.find((x) => x.materialIndex === 1); if (gr) { li = gr.start; lf = gr.start + gr.count; } }
          for (let i = 0; i < Pp.count; i++, o++) {
            const x = Pp.getX(i), y = Pp.getY(i), z = Pp.getZ(i);
            pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z;
            nor[o * 3] = Nn.getX(i); nor[o * 3 + 1] = Nn.getY(i); nor[o * 3 + 2] = Nn.getZ(i);
            const lado = i >= li && i < lf, c = lado ? c2 : c1, a = lado ? a2 : a1;
            const k = tr.ao ? tr.ao(x, y, z) : 1;
            col[o * 3] = c.r * k; col[o * 3 + 1] = c.g * k; col[o * 3 + 2] = c.b * k;
            mat[o * 4] = a[0]; mat[o * 4 + 1] = a[1]; mat[o * 4 + 2] = a[2]; mat[o * 4 + 3] = a[3];
            par[o] = tr.parte || 0;
            if (tr.uv === true && Uu) { uv[o * 2] = Uu.getX(i); uv[o * 2 + 1] = Uu.getY(i); }
            else if (typeof tr.uv === 'function') { const qv = tr.uv(x, y, z); uv[o * 2] = qv[0]; uv[o * 2 + 1] = qv[1]; }
            else { uv[o * 2] = UV0[0]; uv[o * 2 + 1] = UV0[1]; }
            ext[o * 4] = tr.estira != null && y > tr.estira ? 1 : 0;
            ext[o * 4 + 1] = Tt ? Tt.getX(i) : -1;
            ext[o * 4 + 2] = tr.pantalla || 0;
            ext[o * 4 + 3] = 0;
          }
          g.dispose();
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geo.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
        geo.setAttribute('aParte', new THREE.BufferAttribute(par, 1));
        geo.setAttribute('aExtra', new THREE.BufferAttribute(ext, 4));
        return geo;
      },
    };
    return api;
  }
  return { V3, pose, rect, suaviza, extruir, torno, tubo, ensamble, limpiaK: limpia };
}

// charco de lacre: disco de borde irregular con reborde, en el plano xz (y hacia arriba), con normales suaves
function lacreGeo(THREE, R, H, seg, anillos) {
  const pos = [], idx = [];
  const borde = (a) => R * (1 + 0.05 * Math.sin(3 * a + 0.7) + 0.035 * Math.sin(7 * a + 2.1) + 0.02 * Math.sin(13 * a + 0.4));
  const alto = (r) => H * (Math.sqrt(Math.max(0, 1 - Math.pow(r, 10))) * 0.82 + 0.28 * Math.exp(-Math.pow((r - 0.86) / 0.07, 2)) * (r < 1 ? 1 : 0));
  pos.push(0, alto(0), 0);
  for (let j = 1; j <= anillos; j++) {
    const r = Math.pow(j / anillos, 0.7);
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, rr = borde(a) * r; pos.push(Math.cos(a) * rr, j === anillos ? 0 : alto(r), Math.sin(a) * rr); }
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let j = 1; j < anillos; j++) {
    const a0 = 1 + (j - 1) * seg, a1 = 1 + j * seg;
    for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg;
      idx.push(a0 + i, a0 + i1, a1 + i); idx.push(a0 + i1, a1 + i1, a1 + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ============================================================
// Shaders
// ============================================================
function vsComun(NP) {
  return `attribute vec4 aMat; attribute float aParte; attribute vec4 aExtra;
uniform mat4 uPartes[ ${NP} ]; uniform vec4 uDatos[ ${NP} ];
varying vec4 vMat; varying float vTrazo; varying float vBrillo; varying float vPant;
mat3 cnCofactor( mat3 m ) { return mat3( cross( m[1], m[2] ), cross( m[2], m[0] ), cross( m[0], m[1] ) ); }`;
}
const FS_COMUN = `varying vec4 vMat; varying float vTrazo; varying float vBrillo; varying float vPant;
uniform float uEnvDifusa;
#ifdef ICONO_WEB
  uniform sampler2D uNavegador; uniform float uScroll; uniform float uVista; uniform vec4 uToque; uniform float uLuzPantalla;
#endif
#ifdef ICONO_MARCA
  uniform float uSello; uniform vec3 uOroSello;
#endif`;
// pantallas del ícono web: el teléfono lee la página (256 x 1024 en dos columnas de 512) desplazada por uScroll;
// el navegador lee la mitad de arriba de la textura mixta. Las demás piezas no usan mapa.
const FS_MAPA = `#ifdef ICONO_WEB
  vec3 cnPant = vec3( 0.0 );
  if ( vPant > 0.5 ) {
    vec2 st = vMapUv;
    if ( vPant < 1.5 ) {
      float py = uScroll + ( 1.0 - st.y ) * uVista;
      float col = floor( py / 512.0 );
      float yc = py - col * 512.0;
      vec2 uvA = vec2( ( col * 256.0 + clamp( st.x, 0.004, 0.996 ) * 256.0 ) / 512.0, 1.0 - yc / 512.0 );
      #if __VERSION__ >= 300
        vec2 uvC = vec2( st.x * 0.5, - py / 512.0 );
        cnPant = textureGrad( map, uvA, dFdx( uvC ), dFdy( uvC ) ).rgb;
      #else
        cnPant = texture2D( map, uvA ).rgb;
      #endif
      // pulsación: el botón se oscurece y una onda crema se abre desde el dedo
      vec2 pp = vec2( st.x * 256.0, py );
      vec2 dB = abs( pp - uToque.xy ) / vec2( 78.0, 15.0 );
      cnPant *= 1.0 - 0.22 * uToque.w * step( max( dB.x, dB.y ), 1.0 ) * ( 1.0 - uToque.z );
      float r = length( pp - uToque.xy ), R = uToque.z * 110.0;
      cnPant += vec3( 0.95, 0.75, 0.82 ) * uToque.w * ( 1.0 - uToque.z ) * smoothstep( 7.0, 0.0, abs( r - R ) ) * 0.55;
    } else {
      cnPant = texture2D( uNavegador, vec2( st.x, 0.375 + st.y * 0.625 ) ).rgb;
    }
    // reflejo: las esquinas de la pantalla se oscurecen un poco (vidrio)
    cnPant *= 1.0 - 0.12 * smoothstep( 0.35, 0.75, length( st - 0.5 ) );
    cnPant += vec3( 0.06, 0.055, 0.05 ) * smoothstep( 0.05, 0.0, abs( st.x * 0.8 + st.y - 1.25 ) ) * step( vPant, 1.5 );
    diffuseColor.rgb = cnPant * 0.14;
  }
#else
  #include <map_fragment>
#endif`;

const VS_VIDRIO = `#include <common>
#include <fog_pars_vertex>
uniform float uRL;
varying vec3 vMundo; varying vec3 vNormalM; varying vec2 vLocal;
void main() {
  vLocal = position.xy / uRL;
  vec4 mp = modelMatrix * vec4( position, 1.0 );
  vMundo = mp.xyz;
  vNormalM = normalize( mat3( modelMatrix ) * normal );
  vec4 mvPosition = viewMatrix * mp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
// vidrio: lleva el rayo de la cámara al plano de la gráfica, lo aumenta alrededor del centro de la lente
// (con una pizca de barril y aberración por canal), y suma fresnel, reflejo del entorno y brillo del sol
const FS_VIDRIO = `#include <common>
#include <fog_pars_fragment>
uniform sampler2D uGrafica; uniform mat4 uInv; uniform vec3 uCentro; uniform float uMag; uniform vec4 uRect; uniform float uPlano; uniform vec3 uLuz;
varying vec3 vMundo; varying vec3 vNormalM; varying vec2 vLocal;
vec2 alPlano( vec3 pm ) {
  vec3 p = ( uInv * vec4( pm, 1.0 ) ).xyz, c = ( uInv * vec4( cameraPosition, 1.0 ) ).xyz, d = p - c;
  return ( p + d * ( ( uPlano - p.z ) / d.z ) ).xy;
}
vec4 muestra( vec2 q ) {
  vec2 uv = ( q - uRect.xy ) / uRect.zw;
  float dentro = step( 0.0, uv.x ) * step( uv.x, 1.0 ) * step( 0.0, uv.y ) * step( uv.y, 1.0 );
  return texture2D( uGrafica, clamp( uv, 0.0, 1.0 ) ) * dentro;
}
void main() {
  vec2 h = alPlano( vMundo ), hc = alPlano( uCentro ), d = h - hc;
  float r = length( vLocal );
  float k = uMag * ( 1.0 + 0.16 * r * r );
  vec4 cR = muestra( hc + d / ( k * 1.016 ) ), cG = muestra( hc + d / k ), cB = muestra( hc + d / ( k * 0.984 ) );
  vec3 lente = vec3( cR.r, cG.g, cB.b ) * vec3( 1.0, 0.985, 0.965 );
  float a = cG.a;
  vec3 N = normalize( vNormalM ), V = normalize( cameraPosition - vMundo );
  float fres = pow( 1.0 - clamp( abs( dot( N, V ) ), 0.0, 1.0 ), 2.2 );
  vec3 R = reflect( -V, N );
  vec3 cielo = mix( vec3( 0.04, 0.006, 0.012 ), vec3( 1.0, 0.95, 0.9 ), smoothstep( -0.25, 0.55, R.y ) );
  float caja = smoothstep( 0.86, 0.975, dot( R, normalize( vec3( -0.5, 0.72, 0.48 ) ) ) );
  float sol = pow( max( dot( N, normalize( normalize( uLuz ) + V ) ), 0.0 ), 260.0 );
  float borde = smoothstep( 0.72, 1.0, r );
  vec3 col = lente * ( 1.0 - 0.4 * borde );
  col = mix( col, cielo, clamp( fres * 0.6 + borde * 0.12, 0.0, 1.0 ) );
  col += vec3( 1.0, 0.97, 0.92 ) * ( caja * 0.42 + sol * 1.6 );
  float alfa = clamp( max( mix( 0.1, 0.97, a ), fres * 0.7 + caja * 0.4 + sol + borde * 0.25 ), 0.0, 1.0 );
  gl_FragColor = vec4( col, alfa );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// ============================================================
// Dibujos en lienzo
// ============================================================
function redondo(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function espaciado(g, px) { if ('letterSpacing' in g) g.letterSpacing = px + 'px'; }
// hoja lanceolada con nervio (para las "fotos" de la página)
function hojaDibujo(g, x, y, largo, ang, ancho, c1, c2) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const gr = g.createLinearGradient(-ancho, 0, ancho, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(ancho, -largo * 0.25, ancho * 0.8, -largo * 0.75, 0, -largo);
  g.bezierCurveTo(-ancho * 0.8, -largo * 0.75, -ancho, -largo * 0.25, 0, 0); g.fill();
  g.strokeStyle = 'rgba(251,248,242,0.35)'; g.lineWidth = Math.max(0.6, ancho * 0.05);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(ancho * 0.1, -largo * 0.5, 0, -largo * 0.96); g.stroke();
  g.restore();
}
function arcoVentana(g, x, y, w, h) {
  const r = w / 2;
  g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + r); g.arc(x + r, y + r, r, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath();
}
// "foto" de la página: ventana en arco con hojas de la marca a contraluz
function fotoHojas(g, x, y, w, h) {
  g.save(); arcoVentana(g, x, y, w, h); g.clip();
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#F6EFE4'); gr.addColorStop(1, '#E6D6C8');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  const sol = g.createRadialGradient(x + w * 0.7, y + h * 0.25, 2, x + w * 0.7, y + h * 0.25, w * 0.7);
  sol.addColorStop(0, 'rgba(255,250,240,0.9)'); sol.addColorStop(1, 'rgba(255,250,240,0)'); g.fillStyle = sol; g.fillRect(x, y, w, h);
  const s = w / 224;
  hojaDibujo(g, x + w * 0.2, y + h * 1.02, 230 * s, 0.35, 50 * s, CSS.olivo, '#4F6129');
  hojaDibujo(g, x + w * 0.48, y + h * 1.04, 270 * s, -0.12, 62 * s, '#7B0F4A', CSS.vinoHondo);
  hojaDibujo(g, x + w * 0.85, y + h * 1.02, 210 * s, -0.5, 46 * s, '#84184F', CSS.vino);
  hojaDibujo(g, x + w * 0.05, y + h * 0.95, 150 * s, 0.9, 36 * s, '#758A44', CSS.olivoHondo);
  g.restore();
  g.strokeStyle = CSS.oro; g.lineWidth = 1; arcoVentana(g, x, y, w, h); g.stroke();
}

// página del teléfono: 256 x 1024 dibujada en dos columnas de 512 de alto (izquierda: arriba, derecha: abajo)
function dibujaPagina(lz, mono) {
  const pag = document.createElement('canvas'); pag.width = 256; pag.height = 1024;
  const g = pag.getContext('2d');
  g.fillStyle = CSS.crema; g.fillRect(0, 0, 256, 1024);
  // barra de estado (formas, sin datos)
  g.fillStyle = CSS.vinoHondo; redondo(g, 20, 12, 22, 8, 4); g.fill();
  for (let i = 0; i < 3; i++) g.fillRect(200 + i * 5, 18 - i * 2.5, 3, 3 + i * 2.5);
  g.strokeStyle = CSS.vinoHondo; g.lineWidth = 1; redondo(g, 219, 12.5, 17, 8, 2.5); g.stroke(); g.fillRect(221, 14.5, 11, 4);
  // cabecera
  if (mono) g.drawImage(mono, 0, 0, 693, 548, 16, 33, 32, 25.3);
  else { g.fillStyle = CSS.vino; g.font = `400 22px ${SERIF}`; g.fillText('CN', 16, 54); }
  g.font = `500 8px ${SANS}`; espaciado(g, 2.4); g.fillStyle = CSS.vino; g.fillText('CASA NÚCLEO', 54, 50); espaciado(g, 0);
  g.fillStyle = CSS.vino; for (let i = 0; i < 3; i++) g.fillRect(214, 39 + i * 5.5, 24, 1.5);
  g.fillStyle = CSS.oro; g.fillRect(16, 70, 224, 0.8);
  // portada
  g.font = `600 6.6px ${SANS}`; espaciado(g, 1.5); g.fillStyle = CSS.olivoTexto; g.fillText('ESTUDIO DE MARCA, WEB Y MARKETING', 16, 98); espaciado(g, 0);
  g.font = `400 25px ${SERIF}`; g.fillStyle = CSS.vino;
  ['Creamos marcas,', 'páginas web y campañas', 'para que te vean', 'y te elijan.'].forEach((l, i) => g.fillText(l, 16, 130 + i * 25));
  g.font = `italic 300 15px ${SERIF}`; g.fillStyle = CSS.olivoTexto; g.fillText('Ideas que habitan', 16, 236);
  g.fillStyle = CSS.vino; redondo(g, 16, 252, 150, 30, 15); g.fill();
  g.font = `600 6.8px ${SANS}`; espaciado(g, 1.3); g.fillStyle = CSS.crema; g.textAlign = 'center'; g.fillText('AGENDA TU VIDEOLLAMADA', 91, 269.5); g.textAlign = 'left'; espaciado(g, 0);
  g.font = `500 8px ${SANS}`; g.fillStyle = CSS.vino; g.fillText('Ver trabajos', 180, 270); g.fillRect(180, 273, 48, 0.8);
  fotoHojas(g, 16, 304, 224, 260);
  // trabajos
  g.font = `400 24px ${SERIF}`; g.fillStyle = CSS.vino; g.fillText('Trabajos', 16, 616);
  const fichas = [[CSS.vino, 'Univox'], [CSS.olivo, 'Gori Blooms'], [CSS.crema2, 'MotoPulse']];
  fichas.forEach(([c, n], i) => {
    const x = 16 + i * 78;
    g.fillStyle = c; redondo(g, x, 630, 68, 82, 3); g.fill();
    g.strokeStyle = CSS.oro; g.lineWidth = 0.8; redondo(g, x + 4, 634, 60, 74, 2); g.stroke();
    g.fillStyle = i === 2 ? CSS.vino : CSS.crema; g.font = `italic 400 11px ${SERIF}`; g.textAlign = 'center'; g.fillText(n, x + 34, 676); g.textAlign = 'left';
  });
  // qué hacemos
  g.font = `400 24px ${SERIF}`; g.fillStyle = CSS.vino; g.fillText('Qué hacemos', 16, 756);
  ['Diagnóstico', 'Marca', 'Página web', 'Google, redes y anuncios'].forEach((n, i) => {
    const y = 784 + i * 22;
    g.fillStyle = CSS.oro; g.fillRect(16, y + 7, 224, 0.6);
    g.fillStyle = CSS.olivo; g.beginPath(); g.arc(20, y - 3.5, 2, 0, Math.PI * 2); g.fill();
    g.font = `500 14px ${SERIF}`; g.fillStyle = CSS.vinoHondo; g.fillText(n, 30, y);
  });
  // cierre en vino con el botón
  g.fillStyle = CSS.vino; g.fillRect(0, 872, 256, 152);
  g.textAlign = 'center';
  g.font = `400 27px ${SERIF}`; g.fillStyle = CSS.crema; g.fillText('Conversemos', 128, 912);
  g.font = `500 7.4px ${SANS}`; g.fillStyle = CSS.rosaClaro; g.fillText('Primero conversamos.', 128, 929);
  g.fillStyle = CSS.crema; redondo(g, 50, 937, 156, 30, 15); g.fill();
  g.font = `600 6.8px ${SANS}`; espaciado(g, 1.3); g.fillStyle = CSS.vino; g.fillText('AGENDA TU VIDEOLLAMADA', 128, 954.5); espaciado(g, 0);
  g.font = `500 6.6px ${SANS}`; g.fillStyle = CSS.rosaClaro; g.fillText('hola@casanucleo.mx · @casanucleo', 128, 996);
  g.textAlign = 'left';
  const d = lz.getContext('2d');
  d.clearRect(0, 0, 512, 512);
  d.drawImage(pag, 0, 0, 256, 512, 0, 0, 256, 512);
  d.drawImage(pag, 0, 512, 256, 512, 256, 0, 256, 512);
}

// textura mixta: arriba (512 x 320) la página del navegador; abajo, el relieve del sello (192 x 192) en gris sobre negro
function dibujaMixta(lz, mono) {
  const g = lz.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  g.fillStyle = CSS.crema; g.fillRect(0, 0, 512, 320);
  // navegación
  if (mono) g.drawImage(mono, 0, 0, 693, 548, 20, 12, 28, 22);
  else { g.fillStyle = CSS.vino; g.font = `400 18px ${SERIF}`; g.fillText('CN', 20, 30); }
  g.font = `500 7px ${SANS}`; espaciado(g, 2); g.fillStyle = CSS.vino; g.fillText('CASA NÚCLEO', 54, 27);
  g.font = `500 6px ${SANS}`; espaciado(g, 1.6); g.fillStyle = CSS.vinoHondo;
  ['TRABAJOS', 'SERVICIOS', 'PAQUETES', 'CONTACTO'].forEach((t, i) => g.fillText(t, 222 + i * 52, 27));
  g.fillStyle = CSS.vino; redondo(g, 436, 14, 58, 19, 9.5); g.fill();
  g.fillStyle = CSS.crema; g.font = `600 5.6px ${SANS}`; g.textAlign = 'center'; g.fillText('HABLEMOS', 465, 26); g.textAlign = 'left'; espaciado(g, 0);
  g.fillStyle = CSS.oro; g.fillRect(20, 44, 472, 0.8);
  // portada
  g.font = `600 6px ${SANS}`; espaciado(g, 1.5); g.fillStyle = CSS.olivoTexto; g.fillText('ESTUDIO DE MARCA, WEB Y MARKETING', 28, 82); espaciado(g, 0);
  g.font = `400 25px ${SERIF}`; g.fillStyle = CSS.vino;
  ['Creamos marcas, páginas web', 'y campañas para que te', 'vean y te elijan.'].forEach((l, i) => g.fillText(l, 28, 114 + i * 27));
  g.font = `italic 300 13px ${SERIF}`; g.fillStyle = CSS.olivoTexto; g.fillText('Ideas que habitan', 28, 194);
  g.fillStyle = CSS.vino; redondo(g, 28, 208, 136, 26, 13); g.fill();
  g.font = `600 6px ${SANS}`; espaciado(g, 1.2); g.fillStyle = CSS.crema; g.textAlign = 'center'; g.fillText('AGENDA TU VIDEOLLAMADA', 96, 223.5); g.textAlign = 'left'; espaciado(g, 0);
  g.font = `500 7px ${SANS}`; g.fillStyle = CSS.vino; g.fillText('Ver trabajos', 178, 224); g.fillRect(178, 227, 42, 0.7);
  fotoHojas(g, 330, 62, 150, 250);
  // relieve del sello: aro y monograma en blanco difuminado sobre negro (altura)
  g.fillStyle = '#000'; g.fillRect(0, 320, 512, 192);
  const c = document.createElement('canvas'); c.width = 192; c.height = 192;
  const h = c.getContext('2d');
  h.fillStyle = '#000'; h.fillRect(0, 0, 192, 192);
  h.strokeStyle = '#fff'; h.lineWidth = 6; h.beginPath(); h.arc(96, 96, 80, 0, Math.PI * 2); h.stroke();
  h.lineWidth = 1.6; h.beginPath(); h.arc(96, 96, 70, 0, Math.PI * 2); h.stroke();
  if (mono) {
    const m = document.createElement('canvas'); m.width = 120; m.height = 95;
    const mg = m.getContext('2d'); mg.drawImage(mono, 0, 0, 693, 548, 0, 0, 120, 95);
    mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#fff'; mg.fillRect(0, 0, 120, 95);
    h.drawImage(m, 36, 50);
  } else {
    h.fillStyle = '#fff'; h.font = `400 92px ${SERIF}`; h.textAlign = 'center'; h.fillText('CN', 96, 128);
  }
  if ('filter' in g) { g.filter = 'blur(1.2px)'; g.drawImage(c, 0, 320); g.filter = 'none'; } else g.drawImage(c, 0, 320);
  g.fillStyle = '#000'; g.fillRect(480, 480, 32, 32);   // texel plano para las piezas sin relieve
}

// gráfica vista de frente (lo que la lente aumenta): tablero vino, base, barras, barra caída y marca de verificación
function dibujaGrafica(g, o) {
  const { RECT, BX, BH, BC, PIV, H0, ang, est, traz, popV, ladeo } = o;
  const E = 512 / RECT.w;
  const X = (x) => (x - RECT.x) * E, Y = (y) => (RECT.y + RECT.h - y) * E;
  g.clearRect(0, 0, 512, 512);
  // zócalo (debajo de la base)
  g.fillStyle = '#EFE8DE'; g.fillRect(0, Y(-0.45), 512, 512);
  // tablero de terciopelo con guías y filete de oro
  const tg = g.createLinearGradient(0, Y(0.15), 0, Y(-0.45)); tg.addColorStop(0, '#6E0640'); tg.addColorStop(1, '#4E0230');
  g.fillStyle = tg; redondo(g, X(-0.38), Y(0.15), 0.76 * E, 0.6 * E, 0.05 * E); g.fill();
  g.strokeStyle = '#C9A46A'; g.lineWidth = 0.0056 * E; redondo(g, X(-0.35), Y(0.12), 0.7 * E, 0.54 * E, 0.028 * E); g.stroke();
  g.fillStyle = '#C9A46A'; for (const gy of [-0.25, -0.15, -0.05]) g.fillRect(X(-0.31), Y(gy) - 0.8, 0.62 * E, 1.6);
  // marcas finas que solo se leen con la lente
  g.fillStyle = 'rgba(232,203,150,0.9)';
  for (let i = 0; i <= 24; i++) { const x = -0.31 + i * 0.62 / 24; g.fillRect(X(x) - 0.5, Y(-0.3) - (i % 4 ? 3 : 7), 1, i % 4 ? 3 : 7); }
  for (const gy of [-0.25, -0.15, -0.05]) { g.beginPath(); g.arc(X(-0.33), Y(gy), 2.2, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = 'rgba(247,198,209,0.8)'; g.lineWidth = 1.6; g.setLineDash([2, 4]);
  g.beginPath(); g.moveTo(X(-0.31), Y(-0.19)); g.bezierCurveTo(X(-0.15), Y(-0.08), X(0.0), Y(-0.13), X(0.13), Y(-0.02)); g.stroke(); g.setLineDash([]);
  // base de la gráfica
  g.fillStyle = '#F2ECE3'; redondo(g, X(-0.38), Y(-0.33), 0.8 * E, 0.12 * E, 0.016 * E); g.fill();
  g.fillStyle = '#C9A46A'; g.fillRect(X(-0.35), Y(-0.331) - 1.3, 0.74 * E, 2.6);
  // barras (sombreado de cerámica: luz por la izquierda)
  const tonos = { olivo: ['#7E934A', '#6A7F3A', '#566A2E'], rosa: ['#FBDCE3', '#F7C6D1', '#E2A9B7'], crema: ['#FFFDF9', '#F6F1E9', '#E3D8CB'] };
  const barra = (x0, y0, w, h, t) => {
    const gr = g.createLinearGradient(x0, 0, x0 + w, 0); gr.addColorStop(0, t[0]); gr.addColorStop(0.55, t[1]); gr.addColorStop(1, t[2]);
    g.fillStyle = gr; redondo(g, x0, y0, w, h, Math.min(0.018 * E, w / 2)); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x0 + w * 0.12, y0 + 3, w * 0.1, Math.max(0, h - 6));
  };
  BX.forEach((x, i) => barra(X(x - 0.0425), Y(-0.33 + BH[i]), 0.085 * E, BH[i] * E, BC[i] === P.olivo ? tonos.olivo : tonos.crema));
  // barra caída (gira sobre su arista inferior derecha y queda ladeada hacia la cámara)
  g.save(); g.translate(X(PIV[0]), Y(PIV[1])); g.scale(Math.cos(ladeo), 1); g.rotate(-ang);
  barra(-0.085 * E, -(H0 + est) * E, 0.085 * E, (H0 + est) * E, tonos.rosa);
  g.restore();
  // marca de verificación de oro, trazada hasta 'traz'
  if (traz > 0.001) {
    const cx = 0.21, cy = -0.33 + H0 + 0.26 + 0.125, k = 1.25 * popV;
    const pts = [[-0.07, 0.006], [-0.028, -0.04], [0.082, 0.078]].map(([x, y]) => [X(cx + x * k), Y(cy + y * k)]);
    const l1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), l2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
    const L = (l1 + l2) * traz;
    g.strokeStyle = '#D9B77E'; g.lineWidth = 0.026 * E * k; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    if (L <= l1) g.lineTo(pts[0][0] + (pts[1][0] - pts[0][0]) * L / l1, pts[0][1] + (pts[1][1] - pts[0][1]) * L / l1);
    else { g.lineTo(pts[1][0], pts[1][1]); const q = (L - l1) / l2; g.lineTo(pts[1][0] + (pts[2][0] - pts[1][0]) * q, pts[1][1] + (pts[2][1] - pts[1][1]) * q); }
    g.stroke();
  }
}

// entorno equirectangular (u = 0.75 mira hacia la cámara): estudio crema algo más hondo que el fondo, horizonte cálido,
// suelo vino hondo (sin tonos medios que den malva), cajas de luz papel y una franja de oro claro para el metal
function dibujaEntorno(c) {
  const g = c.getContext('2d'), W = c.width, H = c.height;
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#F2EBE1'); gr.addColorStop(0.32, '#E8DDD0'); gr.addColorStop(0.47, '#DCCAB8');
  gr.addColorStop(0.515, '#4A0E26'); gr.addColorStop(1, '#2A0410');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const caja = (cx, cy, w, h, color, a) => {
    for (let i = 6; i >= 0; i--) {
      const k = i / 6; g.globalAlpha = a * (1 - k) * 0.5 + (i === 0 ? a * 0.5 : 0);
      g.fillStyle = color; redondo(g, cx - w / 2 - k * 14, cy - h / 2 - k * 10, w + k * 28, h + k * 20, 6 + k * 10); g.fill();
    }
    g.globalAlpha = 1;
  };
  caja(W * 0.75, H * 0.22, 130, 52, '#FFFFFF', 1);
  caja(W * 0.9, H * 0.33, 34, 70, '#FFFCF6', 0.95);
  caja(W * 0.58, H * 0.3, 30, 80, '#FFFCF6', 0.85);
  caja(W * 0.25, H * 0.25, 90, 40, '#FFFDF8', 0.8);
  caja(W * 0.68, H * 0.44, 150, 9, '#F2DCB4', 0.85);
}
