# Casa Núcleo · rediseño con el CN de cristal

Sitio de una sola página para casanucleo.com con el contenido del sitio actual
(servicios, pasos, paquetes, muestra de la bitácora, documentos, medición, nosotros,
preguntas, guía de tres preguntas y formulario).

- `vidrio.js` y `piezas.js`: originales (en `piezas.js` solo cambia la ruta de `nucleo.js`).
- `nucleo.js`: puente que entrega `THREE` (three r160, `assets/lib/three.min.js`).
- Tinta de fondo y portada: reconstruidas a partir de `referencia.mp4`.
- Imágenes, logo y fuentes: los del sitio actual (`assets/`).
- Formulario: Netlify Forms (`name="contacto"`, mismo nombre y campos que el sitio actual).
- Sin WebGL o con movimiento reducido el sitio funciona igual, sin el 3D.

Para publicar en Netlify: subir esta carpeta tal cual (no necesita compilación).
`referencia.mp4` no hace falta en el sitio publicado.
