# Casa Núcleo · recorrido con el CN de cristal (al estilo de lusion.co)

Sitio de una sola página para casanucleo.com. El contenido es el del sitio actual; la forma de recorrerlo
sigue a lusion.co: contador de precarga, menú en píldora, piezas 3D que se empujan con el cursor, la cámara
que se mete en la escena, un reel que crece hasta llenar la pantalla, tarjetas grandes con etiquetas,
un tramo que se recorre de lado y un cierre donde vuelve el 3D.

## El recorrido (lo que mueve el scroll)

1. **Portada** — el CN de cristal (`vidrio.js`) y piezas de vidrio y oro (`piezas.js`: cubo redondeado,
   arco, esferas, toro) con física: el cursor las empuja, chocan entre sí y contra las letras; un clic las sacude.
2. **Clavado** — al bajar, la cámara entra por la diagonal de la N (la `inmersion` de `vidrio.js`) y la tinta se vuelve noche.
3. **Pasillo** — "¿Te está pasando?": la cámara cruza una fila de arcos de vidrio con canto de oro.
4. **Ideas que habitan** — el reel de las escenas de mármol crece hasta toda la pantalla y pasa los seis servicios.
5. **Servicios, pasos (de lado), paquetes, bitácora, documentos, medición, nosotros, preguntas, guía.**
6. **Cierre** — vuelve el CN, tres órbitas de oro se dibujan con el scroll y las piezas giran alrededor.
7. **Contacto** — formulario de Netlify (`name="contacto"`, mismos campos que el sitio actual) y pie.

## Archivos

- `index.html` — página, estilos e interfaz (precarga, menú, cursor, reel, pasos de lado, guía y formulario).
- `recorrido.js` — la escena 3D atada al scroll: tinta, CN, piezas con física, pasillo, órbitas y cámara.
- `vidrio.js` y `piezas.js` — originales (en `piezas.js` solo cambia la ruta de `nucleo.js`).
- `nucleo.js` — puente que entrega `THREE` (three r160, `assets/lib/three.min.js`).
- `assets/` — imágenes, logo y fuentes del sitio actual.
- `referencia.mp4` — el video de referencia del CN de cristal (no hace falta en el sitio publicado).

Sin WebGL el sitio se lee completo sin el 3D. Con "reducir movimiento" no hay clavado ni pasillo: el CN se
desvanece al bajar y las secciones fijas (reel, pasos) se muestran en su lugar.

## Publicar en Netlify

Subir esta carpeta tal cual; no necesita compilación.
