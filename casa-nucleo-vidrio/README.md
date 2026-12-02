# Casa Núcleo · el recorrido por la casa

Sitio de una sola página para casanucleo.com. El contenido es el del sitio actual; la forma es un lugar:
fotografías reales de la casa por las que se camina deslizando. En cada parada flota un objeto real y
aparece su explicación, unida al objeto por un hilo de oro. En la entrada y en el cierre flota el CN de cristal.

## El recorrido

| Parada | Foto | Lo que flota |
| --- | --- | --- |
| Entrada | corredor | CN de cristal |
| ¿Te está pasando? · Dos cosas | vidrio (panel esmerilado, arco) | — |
| 01 Diagnóstico | pedestal | farol |
| 02 Plan de mejoras | pedestal (reflejada) | libros |
| 03 Marca | materiales | escultura de vidrio |
| 04 Página web | escritorio | lámpara |
| 05 Google y mapas | pedestal (reflejada) | olivo |
| 06 Redes y anuncios | pedestal | jarrón |
| Cómo trabajamos · pasos 1 a 3 | estudio (ventana, muestras, libro de marca) | — |
| Pasos 4 y 5 · Paquetes · Bitácora | escritorio (pantallas, ventana, celular) | — |
| Documentos · Medimos | materiales (reflejada) | — |
| Nosotros · Preguntas · Guía | corredor | — |
| Contacto | corredor, frente al arco del jardín | CN de cristal |

- Dentro de una foto, la cámara se acerca y recorre sus rincones; de una foto a otra se avanza con un fundido
  y un leve desenfoque, como al caminar.
- En el celular la foto llena la pantalla y se acomoda arriba de la tarjeta; en computadora la tarjeta va a la
  izquierda y la foto a su derecha, con la misma foto desenfocada alrededor.
- Rueda, flechas, deslizar o la barra de abajo para avanzar. «Ver todo en texto» muestra el contenido en una columna.

## Archivos

- `index.html` — página, estilos e interfaz (precarga, menú, tarjetas con su hilo, avance, guía y formulario).
- `escenas.js` — el recorrido: las paradas (foto, encuadre, objeto), la foto en WebGL, los objetos y el CN.
- `vidrio.js` y `piezas.js` — originales (en `piezas.js` solo cambia la ruta de `nucleo.js`).
- `nucleo.js` — puente que entrega `THREE` (three r160, `assets/lib/three.module.min.js`).
- `assets/escenas/` — las seis fotos de la casa (WebP, 941×1672).
- `assets/objetos/` — los seis objetos sin fondo (WebP con transparencia).
- `assets/fuentes/`, `assets/img/` — fuentes y favicon.
- `referencia.mp4` — el video de referencia del CN de cristal (no hace falta en el sitio publicado).

Para cambiar una parada (foto, punto que se mira, acercamiento u objeto) basta editar `PARADAS` en `escenas.js`.
Las coordenadas van de 0 a 1 sobre la foto.

Sin WebGL el sitio se lee completo en texto. Con «reducir movimiento» la foto no respira ni se desenfoca al pasar.

## Publicar en Netlify

Subir esta carpeta tal cual; no necesita compilación. El formulario usa Netlify Forms (`name="contacto"`).
