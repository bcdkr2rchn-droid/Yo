// Casa Núcleo · los seis objetos de los servicios, hechos a mano con el lenguaje de la primera lupa:
// metal champán de perfil fino, cristal que refracta la casa y acentos de travertino, vino y oliva
// (los del muestrario son recortes de la foto real de la mesa de materiales).
// Cada pieza conserva el nombre que usan las animaciones de casa.js (Lente, Aguja, Aro_interior, Muestra_0n, …).

export function creaObjetos(THREE, { entorno, vidrio, enSRGB, capaVidrio, mesa, portada, lienzoTravertino }) {
  // ---------- materiales ----------
  const std = (o) => enSRGB(new THREE.MeshStandardMaterial({ envMap: entorno, ...o }));
  const champan = std({ color: 0xd9c19a, metalness: 1, roughness: 0.2, envMapIntensity: 1.3 });
  const cepillado = std({ color: 0xcdb48c, metalness: 1, roughness: 0.34, envMapIntensity: 1.15 });
  const traver = std({ map: lienzoTravertino(), roughness: 0.55, envMapIntensity: 0.75 });
  const vino = std({ color: 0x5a1a2b, roughness: 0.3, metalness: 0.12, envMapIntensity: 0.9 });
  const bronce = std({ color: 0x8a8259, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.15 });
  const cuero = std({ color: 0x4b1d25, roughness: 0.8, bumpMap: lienzoGrano(THREE), bumpScale: 1.2, envMapIntensity: 0.45 });
  const negro = std({ color: 0x16120f, metalness: 0.3, roughness: 0.12, envMapIntensity: 1.0 });
  const hondo = std({ color: 0x1d1714, roughness: 0.6, side: THREE.DoubleSide });

  // ---------- utilidades ----------
  const malla = (geo, mat, nombre, pos, rot) => {
    const m = new THREE.Mesh(geo, mat); if (nombre) m.name = nombre;
    if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); return m;
  };
  const cristal = (geo, o, nombre, pos, rot) => { const m = malla(geo, vidrio(o), nombre, pos, rot); m.layers.set(capaVidrio); m.renderOrder = 10; return m; };
  const grupo = (nombre, pos, rot, ...hijos) => { const g = new THREE.Group(); if (nombre) g.name = nombre; if (pos) g.position.set(...pos); if (rot) g.rotation.set(...rot); hijos.forEach((h) => g.add(h)); return g; };
  const torno = (pts, seg = 72) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const tornoZ = (pts, seg = 72) => torno(pts, seg).rotateX(Math.PI / 2);          // eje del torno a lo largo de z
  const aro = (r, t, seg = 160) => new THREE.TorusGeometry(r, t, 20, seg);
  const rect = (w, h, r, cy = 0) => {
    const s = new THREE.Shape(), x = -w / 2, y = cy - h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  };
  // placa extruida centrada en z, con las coordenadas de textura repartidas sobre su contorno
  const placa = (forma, prof, bisel = 0) => {
    const g = new THREE.ExtrudeGeometry(forma, { depth: prof, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 3, curveSegments: 14 });
    g.translate(0, 0, -prof / 2); g.computeBoundingBox();
    const b = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
    uv.needsUpdate = true; return g;
  };
  // lente biconvexa poco abombada (la refracción y el brillo cambian a lo ancho)
  const lente = (r, abombe = 0.1) => {
    const th = 0.5, R = r / Math.sin(th);
    const g = new THREE.SphereGeometry(R, 72, 10, 0, Math.PI * 2, 0, th);
    g.translate(0, -R * Math.cos(th), 0); g.scale(1, (abombe * r) / (R * (1 - Math.cos(th))), 1); g.rotateX(Math.PI / 2);
    return g;
  };

  // ======================================================================
  // 1 · Diagnóstico — lupa (la de la primera versión: aro fino, mango de travertino)
  // ======================================================================
  const R = 0.36;
  const mangoL = grupo('Mango', [R * Math.cos(-0.82), R * Math.sin(-0.82), 0], [0, 0, -0.82 - Math.PI / 2],
    malla(torno([[0.0, 0], [0.034, 0], [0.04, 0.03], [0.034, 0.07], [0.04, 0.1], [0.036, 0.13]], 48), champan),
    malla(torno([[0, 0.13], [0.038, 0.13], [0.046, 0.3], [0.05, 0.48], [0.046, 0.6], [0.0, 0.63]], 48), traver),
    malla(new THREE.SphereGeometry(0.03, 24, 16), champan, null, [0, 0.62, 0]));
  const lupa = grupo('lupa', null, null,
    malla(aro(R, 0.032), champan, 'Aro'),
    malla(aro(R - 0.03, 0.011), champan, 'Bisel', [0, 0, 0.012]),
    malla(aro(R - 0.03, 0.008), champan, 'Bisel_trasero', [0, 0, -0.012]),
    mangoL,
    cristal(lente(R - 0.026, 0.12), { aum: 1.35, refr: 0.006 }, 'Lente'));

  // ======================================================================
  // 2 · Estrategia — brújula armilar: esfera de travertino con marcas, aguja fina, órbitas de metal
  // ======================================================================
  const esfera = new THREE.Shape(); esfera.absarc(0, 0, 0.74, 0, Math.PI * 2, false);
  const hueco = new THREE.Path(); hueco.absarc(0, 0, 0.5, 0, Math.PI * 2, true); esfera.holes.push(hueco);
  const dial = grupo('Aro_interior', [0, 0, -0.04], null, malla(placa(esfera, 0.026, 0.004), traver));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, mayor = i % 6 === 0, media = i % 2 === 0;
    const l = mayor ? 0.11 : media ? 0.07 : 0.04;
    dial.add(malla(new THREE.BoxGeometry(mayor ? 0.014 : 0.007, l, 0.006), mayor ? champan : cepillado, null, [Math.sin(a) * (0.715 - l / 2), Math.cos(a) * (0.715 - l / 2), 0.018], [0, 0, -a]));
  }
  dial.add(malla(aro(0.5, 0.006, 120), champan, null, [0, 0, 0.016]));
  dial.add(malla(aro(0.74, 0.006, 160), champan, null, [0, 0, 0.016]));
  const punta = (largo, ancho) => { const g = new THREE.ConeGeometry(ancho, largo, 4, 1); g.translate(0, largo / 2, 0); g.scale(1, 1, 0.35); return g; };
  const aguja = grupo('Aguja', [0, 0, 0.07], [0, 0, -0.65],
    malla(punta(0.46, 0.034), vino, 'Norte'),
    malla(punta(0.36, 0.03), champan, 'Sur', null, [0, 0, Math.PI]),
    malla(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 40), champan, 'Eje', [0, 0, 0.012], [Math.PI / 2, 0, 0]),
    malla(new THREE.SphereGeometry(0.022, 20, 12), champan, null, [0, 0, 0.03]));
  const brujula = grupo('brujula', null, null,
    grupo('Aro_exterior', null, null,
      malla(aro(0.84, 0.024), champan),
      malla(aro(0.795, 0.008), champan, null, [0, 0, 0.018]),
      malla(new THREE.CylinderGeometry(0.03, 0.034, 0.07, 28), champan, null, [0, 0.89, 0]),
      malla(aro(0.055, 0.011, 48), champan, null, [0, 0.975, 0], [0, Math.PI / 2, 0])),
    dial, aguja,
    cristal(aro(0.62, 0.026), { refr: 0.016, tinte: new THREE.Color(1.02, 1.0, 0.97) }, 'Aro_cristal', [0, 0, 0.06]),
    malla(aro(0.93, 0.008, 180), vino, 'Orbita_vino', null, [0.3, 0, 0]),
    malla(aro(0.99, 0.007, 180), bronce, 'Orbita_oliva', null, [-0.3, 0, 0]));

  // ======================================================================
  // 3 · Branding — muestrario: tiras finas con los materiales reales de la mesa, unidas por un remache
  // ======================================================================
  const recorte = (x, y, w, h) => {
    const t = mesa.clone(); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.repeat.set(w / 1672, h / 941); t.offset.set(x / 1672, 1 - (y + h) / 941); t.needsUpdate = true; return t;
  };
  const conMapa = (t, o = {}) => std({ map: t, roughness: 0.62, envMapIntensity: 0.55, ...o });
  const tiraF = rect(0.34, 1.2, 0.045, 0.5); const ojo = new THREE.Path(); ojo.absarc(0, 0, 0.036, 0, Math.PI * 2, true); tiraF.holes.push(ojo);
  const tiraG = placa(tiraF, 0.012, 0.003);
  const materialesTira = [
    conMapa(recorte(1430, 8, 130, 330)),                                 // travertino
    conMapa(recorte(1140, 420, 120, 300), { roughness: 0.75 }),          // papel crema
    conMapa(recorte(1080, 12, 150, 360), { roughness: 0.7 }),            // papel granate
    null,                                                                 // cristal esmerilado
    conMapa(recorte(430, 520, 140, 360), { roughness: 0.7 }),            // papel oliva
    conMapa(recorte(1085, 700, 100, 240), { roughness: 0.22, envMapIntensity: 0.9 }),   // mármol rojo pulido
  ];
  const giros = [-0.97, -0.66, -0.35, -0.03, 0.29, 0.61];
  const muestrario = grupo('muestrario');
  const abanico = grupo('Abanico'); muestrario.add(abanico);
  giros.forEach((g, i) => {
    const z = (i - 2.5) * 0.04;
    const tira = materialesTira[i] ? malla(tiraG, materialesTira[i]) : cristal(tiraG, { esm: 6, refr: 0.006, tinte: new THREE.Color(1.03, 1.01, 0.98) });
    abanico.add(grupo(`Muestra_0${i}`, [0, -0.52, z], [0, 0, g], tira));
  });
  muestrario.add(grupo('Pivote', [0, -0.52, 0], null,
    malla(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 32), champan, null, null, [Math.PI / 2, 0, 0]),
    malla(new THREE.CylinderGeometry(0.052, 0.052, 0.014, 40), champan, null, [0, 0, 0.13], [Math.PI / 2, 0, 0]),
    malla(new THREE.CylinderGeometry(0.052, 0.052, 0.014, 40), champan, null, [0, 0, -0.13], [Math.PI / 2, 0, 0])));

  // ======================================================================
  // 4 · Diseño web — monitor y teléfono finos con la portada del sitio; paneles de cristal esmerilado
  // ======================================================================
  const pantallaE = pantalla(THREE, 1280, 720, portada, false), pantallaM = pantalla(THREE, 540, 1080, portada, true);
  const brillo = (t) => enSRGB(new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.94, 0.93, 0.92) }));
  const monitor = grupo('Monitor', [0.09, 0.17, -0.1], [0, -0.12, 0],
    malla(placa(rect(1.5, 0.89, 0.032), 0.036, 0.005), cepillado, 'Carcasa', [0, 0, -0.024]),
    malla(placa(rect(1.468, 0.858, 0.024), 0.006), negro, 'Marco', [0, 0, 0.0]),
    malla(new THREE.PlaneGeometry(1.4, 0.7875), brillo(pantallaE), 'Display', [0, 0.008, 0.0045]),
    malla(new THREE.BoxGeometry(0.13, 0.66, 0.022), cepillado, 'Soporte', [0, -0.66, -0.1], [-0.16, 0, 0]),
    malla(placa(rect(0.48, 0.27, 0.05), 0.016, 0.003), cepillado, 'Base', [0, -0.965, 0.0], [-Math.PI / 2, 0, 0]));
  const telefono = grupo('Telefono', null, null, grupo('Telefono_cuerpo', [-0.66, -0.33, 0.32], [-0.02, 0.15, 0.13],
    malla(placa(rect(0.3, 0.6, 0.048), 0.03, 0.004), champan, 'Telefono_carcasa'),
    malla(placa(rect(0.29, 0.59, 0.044), 0.004), negro, null, [0, 0, 0.0175]),
    malla(new THREE.PlaneGeometry(0.266, 0.532), brillo(pantallaM), 'Telefono_pantalla', [0, 0, 0.0202])));
  const linea = (w, x, y) => malla(new THREE.BoxGeometry(w, 0.009, 0.004), champan, null, [x, y, 0.009]);
  const panel = (i, w, h, pos, extra) => grupo(`Panel_0${i}`, null, null, grupo(null, pos, [0, -0.13, 0],
    cristal(placa(rect(w, h, 0.03), 0.012, 0.002), { esm: 5, refr: 0.006, tinte: new THREE.Color(1.03, 1.01, 0.98) }, `Panel_0${i}_cristal`), ...extra(w, h)));
  const paneles = [
    panel(0, 0.56, 0.36, [0.4, 0.36, 0.32], (w, h) => [linea(w * 0.5, -w * 0.12, h * 0.28), linea(w * 0.62, -w * 0.06, h * 0.08), linea(w * 0.44, -w * 0.15, -h * 0.06),
      malla(aro(0.038, 0.005, 48), champan, null, [w * 0.33, -h * 0.22, 0.009])]),
    panel(1, 0.36, 0.22, [0.62, -0.08, 0.48], (w, h) => [linea(w * 0.6, -w * 0.08, h * 0.2), linea(w * 0.42, -w * 0.17, 0),
      malla(placa(rect(w * 0.34, 0.045, 0.022), 0.004), champan, null, [w * 0.18, -h * 0.26, 0.009])]),
    panel(2, 0.44, 0.15, [-0.25, 0.62, 0.24], (w) => [0, 1, 2].map((k) => malla(new THREE.CircleGeometry(0.012, 20), champan, null, [-w * 0.36 + k * 0.04, 0, 0.0075])).concat([linea(w * 0.36, w * 0.14, 0)])),
  ];
  const web = grupo('web', null, null, monitor, telefono, ...paneles);

  // ======================================================================
  // 5 · SEO — binoculares de metal cepillado y piel granate; las lentes buscan el foco
  // ======================================================================
  const tubo = (i, x) => {
    const lado = grupo(`Tubo_${i}`, [x, 0, 0]);
    lado.add(malla(tornoZ([[0.0, -0.735], [0.12, -0.735], [0.155, -0.72], [0.165, -0.66], [0.16, -0.6], [0.175, -0.57], [0.21, -0.55], [0.25, -0.51], [0.258, -0.47],
      [0.258, 0.2], [0.272, 0.23], [0.29, 0.3], [0.298, 0.5], [0.284, 0.52]]), cepillado, `Tubo_${i}_cuerpo`));
    lado.add(malla(tornoZ([[0.284, 0.52], [0.27, 0.5], [0.268, 0.3]], 72), hondo));
    lado.add(malla(new THREE.CircleGeometry(0.27, 64), std({ color: 0x0e0b0a, roughness: 0.35, metalness: 0.2, envMapIntensity: 0.6 }), null, [0, 0, 0.3]));   // el prisma, oscuro, detrás de la lente
    lado.add(malla(new THREE.CylinderGeometry(0.264, 0.264, 0.6, 72, 1, true).rotateX(Math.PI / 2), cuero, `Tubo_${i}_piel`, [0, 0, -0.14]));
    lado.add(malla(aro(0.293, 0.012), champan, `Tubo_${i}_aro_oro`, [0, 0, 0.5]));
    lado.add(malla(new THREE.CylinderGeometry(0.27, 0.27, 0.022, 72).rotateX(Math.PI / 2), champan, null, [0, 0, 0.175]));
    lado.add(malla(new THREE.CylinderGeometry(0.266, 0.266, 0.022, 72).rotateX(Math.PI / 2), champan, null, [0, 0, -0.45]));
    lado.add(cristal(lente(0.118, 0.1).rotateY(Math.PI), { refr: 0.01, tinte: new THREE.Color(1.0, 0.94, 0.95) }, `Tubo_${i}_lente_trasera`, [0, 0, -0.73]));
    lado.add(grupo(`Enfoque_${i}`, null, null,
      malla(aro(0.262, 0.01, 120), champan, null, [0, 0, 0.44]),
      cristal(lente(0.254, 0.14), { aum: 1.25, refr: 0.008 }, `Enfoque_${i}_lente`, [0, 0, 0.44])));
    return lado;
  };
  const moleteado = grupo('Rueda_enfoque', [0, 0.17, -0.12], null, malla(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 48).rotateX(Math.PI / 2), cepillado));
  for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; moleteado.add(malla(new THREE.BoxGeometry(0.008, 0.012, 0.066), champan, null, [Math.cos(a) * 0.087, Math.sin(a) * 0.087, 0], [0, 0, a])); }
  const bino = grupo('binoculares', null, null, tubo(0, -0.37), tubo(1, 0.37),
    grupo('Puente', null, null,
      malla(new THREE.CylinderGeometry(0.048, 0.048, 0.7, 40).rotateX(Math.PI / 2), champan, null, [0, 0.03, -0.12]),
      malla(new THREE.BoxGeometry(0.5, 0.05, 0.07), cepillado, null, [0, 0.07, 0.1]),
      malla(new THREE.BoxGeometry(0.5, 0.05, 0.07), cepillado, null, [0, 0.07, -0.36])),
    moleteado);

  // ======================================================================
  // 6 · Marketing — megáfono de latón cepillado con interior vino y empuñadura de travertino
  // ======================================================================
  const perfil = [[0.072, -0.42], [0.08, -0.3], [0.1, -0.12], [0.14, 0.06], [0.215, 0.24], [0.33, 0.39], [0.48, 0.51], [0.64, 0.6], [0.72, 0.625]];
  const bocinaG = tornoZ(perfil, 96);
  const ondas = [0, 1].map((i) => {
    const m = enSRGB(new THREE.MeshStandardMaterial({ color: 0xead7b4, metalness: 1, roughness: 0.25, envMap: entorno, envMapIntensity: 1.3, transparent: true, depthWrite: false }));
    return malla(aro(0.5 + i * 0.09, 0.007, 140), m, `Onda_${i}`, [0, 0, 0.8 + i * 0.13]);
  });
  const ondasV = [0, 1, 2, 3].map(() => { const m = cristal(aro(0.6, 0.02, 120), { tinte: new THREE.Color(1.04, 0.98, 0.9), refr: 0.02 }); m.renderOrder = 11; return m; });
  const mangoM = grupo('Mango', [0, -0.1, -0.24], [0.24, 0, 0],
    malla(torno([[0, 0], [0.04, 0], [0.046, -0.03], [0.04, -0.06]], 40), champan),
    malla(torno([[0.0, -0.06], [0.042, -0.06], [0.05, -0.2], [0.052, -0.34], [0.046, -0.44], [0, -0.46]].reverse(), 40), traver),
    malla(new THREE.SphereGeometry(0.03, 20, 12), champan, null, [0, -0.455, 0]));
  const bocina = grupo('Bocina', [0, 0.15, 0], [0, 1.3, 0],
    malla(bocinaG, cepillado, 'Cuerpo'),
    malla(bocinaG, enSRGB(new THREE.MeshStandardMaterial({ color: 0x5a1a2b, roughness: 0.42, metalness: 0.1, envMap: entorno, envMapIntensity: 0.7, side: THREE.BackSide })), 'Interior_vino'),
    malla(aro(0.72, 0.016, 180), champan, 'Borde', [0, 0, 0.625]),
    malla(aro(0.078, 0.012, 60), champan, null, [0, 0, -0.42]),
    malla(tornoZ([[0, -0.72], [0.12, -0.72], [0.15, -0.69], [0.16, -0.62], [0.16, -0.5], [0.12, -0.44], [0.074, -0.42]], 64), traver, 'Trasera'),
    malla(aro(0.158, 0.01, 80), champan, null, [0, 0, -0.62]),
    malla(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 40).rotateX(Math.PI / 2), champan, null, [0, 0, -0.725]),
    malla(new THREE.BoxGeometry(0.03, 0.06, 0.05), champan, 'Boton', [0, -0.13, -0.15], [0.3, 0, 0]),
    mangoM, ...ondas, ...ondasV);
  const mega = grupo('megafono', null, null, bocina);

  return { lupa, brujula, muestrario, web, bino, mega, ondas, ondasV };
}

// grano fino para la piel (relieve)
function lienzoGrano(THREE) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const d = x.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const v = 128 + (Math.random() - 0.5) * 120; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); x.globalAlpha = 0.5; x.filter = 'blur(1px)'; x.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3); return t;
}

// pantalla: la portada de casanucleo.com (foto del corredor, titular y botón), en escritorio o en móvil
function pantalla(THREE, ancho, alto, foto, movil) {
  const c = document.createElement('canvas'); c.width = ancho; c.height = alto; const x = c.getContext('2d');
  const u = movil ? ancho / 100 : alto / 100;
  x.fillStyle = '#3a2a20'; x.fillRect(0, 0, ancho, alto);
  const img = foto && (foto.naturalWidth || foto.width) > 8 ? foto : null;
  if (img) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const k = Math.max(ancho / iw, (movil ? alto * 0.72 : alto) / ih), w = iw * k, h = ih * k;
    x.drawImage(img, (ancho - w) / 2 + (movil ? 0 : ancho * 0.12), movil ? -h * 0.06 : (alto - h) * 0.42, w, h);
  }
  const g = movil ? x.createLinearGradient(0, alto * 0.3, 0, alto * 0.75) : x.createLinearGradient(0, 0, ancho * 0.72, 0);
  g.addColorStop(0, movil ? 'rgba(42,29,22,0)' : 'rgba(42,29,22,.82)'); g.addColorStop(1, movil ? 'rgba(42,29,22,.96)' : 'rgba(42,29,22,0)');
  x.fillStyle = g; x.fillRect(0, 0, ancho, alto);
  const espaciado = (t, px, py, sep) => { let cx = px; for (const ch of t) { x.fillText(ch, cx, py); cx += x.measureText(ch).width + sep; } };
  // barra superior
  x.fillStyle = 'rgba(251,248,242,.92)'; x.font = `500 ${(movil ? 3.3 : 2.1) * u}px Montserrat, Arial, sans-serif`; x.textBaseline = 'middle';
  espaciado('CASA NÚCLEO', (movil ? 6 : 4) * u, (movil ? 6 : 5) * u, (movil ? 0.9 : 0.55) * u);
  const pill = (px, py, w, h, fondo, borde) => { x.beginPath(); x.roundRect ? x.roundRect(px, py, w, h, h / 2) : x.rect(px, py, w, h); if (fondo) { x.fillStyle = fondo; x.fill(); } if (borde) { x.strokeStyle = borde; x.lineWidth = Math.max(1, u * 0.15); x.stroke(); } };
  pill(ancho - (movil ? 24 : 14) * u, (movil ? 2.6 : 2.6) * u, (movil ? 18 : 10) * u, (movil ? 7 : 4.8) * u, 'rgba(251,248,242,.85)');
  x.fillStyle = '#5a1a2b'; x.font = `500 ${(movil ? 3 : 1.9) * u}px Montserrat, Arial, sans-serif`; x.fillText('Menú', ancho - (movil ? 20 : 11.5) * u, (movil ? 6.1 : 5) * u);
  // titular
  const bx = (movil ? 7 : 7) * u, by = movil ? alto * 0.6 : alto * 0.36;
  x.fillStyle = '#c9a96e'; x.font = `500 ${(movil ? 2.6 : 1.7) * u}px Montserrat, Arial, sans-serif`;
  espaciado('ESTUDIO DE MARCA, WEB Y MARKETING', bx, by, (movil ? 0.5 : 0.45) * u);
  x.fillStyle = '#fbf8f2'; x.textBaseline = 'alphabetic';
  x.font = `400 ${(movil ? 13 : 13) * u}px "Cormorant Garamond", Georgia, serif`; x.fillText('Que te vean', bx, by + (movil ? 15 : 15) * u);
  x.fillStyle = '#efe1c8'; x.font = `italic 400 ${(movil ? 13 : 13) * u}px "Cormorant Garamond", Georgia, serif`; x.fillText('y te elijan', bx + (movil ? 3 : 4) * u, by + (movil ? 28 : 28) * u);
  x.fillStyle = 'rgba(251,248,242,.85)'; x.font = `400 ${(movil ? 3.2 : 2.2) * u}px Montserrat, Arial, sans-serif`;
  x.fillText('Creamos tu marca, tu página web y tu publicidad.', bx, by + (movil ? 36 : 35) * u);
  pill(bx, by + (movil ? 41 : 40) * u, (movil ? 52 : 30) * u, (movil ? 8 : 6) * u, '#fbf8f2');
  x.fillStyle = '#5a1a2b'; x.font = `500 ${(movil ? 3 : 2) * u}px Montserrat, Arial, sans-serif`; x.textBaseline = 'middle';
  x.fillText('Agenda tu videollamada  →', bx + (movil ? 5 : 3) * u, by + (movil ? 45 : 43) * u);
  // línea de avance
  x.fillStyle = 'rgba(251,248,242,.35)'; x.fillRect(bx, alto - (movil ? 5 : 6) * u, ancho - bx * 2, Math.max(1, u * 0.12));
  x.fillStyle = 'rgba(251,248,242,.9)'; x.fillRect(bx, alto - (movil ? 5 : 6) * u, (ancho - bx * 2) * 0.12, Math.max(1, u * 0.12));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
