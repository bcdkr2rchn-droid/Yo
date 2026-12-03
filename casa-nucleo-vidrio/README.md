# Casa Núcleo · la casa navegable

Sitio de una sola página para casanucleo.com. La casa no es el fondo de la página: es la interfaz.

## El recorrido (`casa.js`)

Un solo canvas WebGL y un único espacio 3D. Se recorre por pasos: cada gesto de rueda o trackpad, cada deslizamiento
(arriba o hacia la izquierda = adelante) y cada flecha del teclado lleva al espacio siguiente con un movimiento de cámara
de ~1 s; al deslizar, la cámara sigue al dedo y al soltar llega sola. Funciona igual con la ficha de un objeto abierta
(la cierra y sigue). La página no se desplaza: en el iPhone la barra de Safari no aparece y desaparece a mitad del
movimiento, que era lo que redimensionaba la escena y la trababa.

| Espacio | Lugar | Objeto (hecho a mano en `objetos.js`) y su animación |
| --- | --- | --- |
| Entrada | arco del corredor | CN de cristal |
| Diagnóstico | nicho del pedestal | lupa de aro champán y mango de travertino: sale hacia quien mira y amplía lo que hay detrás |
| Estrategia | arco del panel de vidrio | brújula armilar (esfera de travertino, aguja fina, órbitas de metal y un aro de cristal): la aguja busca el cursor con inercia; las órbitas giran cada una a su ritmo |
| Branding | mesa con la foto cenital de materiales | muestrario de tiras finas con los materiales reales de esa foto (travertino, papeles, mármol, cristal esmerilado): se abre en abanico y separa sus capas |
| Diseño web | arco del escritorio | monitor y teléfono finos con la portada del sitio en pantalla: los paneles de cristal esmerilado salen hacia quien mira |
| SEO | arco del estudio | binoculares de metal cepillado y piel granate: las lentes buscan el foco y amplían lo que miran |
| Marketing | pórtico | megáfono de latón con interior vino y empuñadura de travertino: ondas que se abren y anillos de cristal que viajan |
| Galería | muro con obras enmarcadas | trabajos propios: escenas de casanucleo.com |
| Terraza | arcada abierta al mar al atardecer | CN de cristal: abre el formulario de contacto |

- Tres muros transversales con un arco separan las salas; la cámara los atraviesa al pasar de una a otra.
- Cada arco del muro es un portal (stencil) hacia una foto de la casa reconstruida en profundidad (Depth Anything V2
  + relleno LaMa); de lado, unas paredes que siguen los rayos de la cámara de la foto tapan lo que la foto no muestra.
- Los cristales de los modelos refractan en pantalla lo que hay detrás (se ve la arquitectura a través de ellos).
- La información se abre solo al elegir un objeto, sin cajas: el texto aparece sobre la escena (número, titular
  editorial, párrafo y acciones) y cada punto de la lista queda anclado a una pieza del objeto con una línea fina que la
  sigue mientras se mueve (en el celular, números sobre el objeto y la lista numerada abajo). Una sombra suave detrás de
  la columna de notas las hace legibles sobre la pared clara. Si el objeto elegido no cabe entre la ficha y las notas, la
  cámara se aleja y se corre lo justo (en el celular, lo mismo sobre la ficha). Al cerrar, se sigue desde
  el mismo punto. «Ver más» abre un panel a sangre en el borde derecho con la escena velada detrás; el menú ocupa toda
  la pantalla con los lugares en tipografía grande. «Ver todo en texto» está en el menú. La línea de avance lleva
  directo a cualquier espacio.
- Sin desfase canvas–interfaz: todo lo que se pega al 3D se coloca en el mismo tick de GSAP que dibuja la escena.

### Imagen y fluidez

- Las caras que el mapa de profundidad estira (un borde cercano unido al fondo) se descartan cuando se ven de lado: sin
  rayas en los bordes de las fotos al pasar frente a otro arco.
- Pase final con FXAA (aros finos de metal, cantos de columnas y arcos sin dientes), gradación cálida, viñeta y grano.
- Polvo en la luz: motas finas que flotan por el pórtico y titilan; el desenfoque las vuelve destellos suaves.
- Antes de quitar la pantalla de carga se suben todas las texturas a la GPU y se compilan todos los sombreadores: no
  hay tirones la primera vez que aparece un objeto, una sala o la terraza.
- Calidad adaptativa: si el equipo no llega a ~40 cuadros por segundo, baja un escalón la resolución interna, las
  muestras del desenfoque y la frecuencia del reflejo del piso; si el escalón no mejora (p. ej. modo de bajo consumo
  con 30 cuadros fijos) vuelve atrás y se queda.

## En el celular y en la vista de escritorio

- En el celular se usa la misma casa en 3D: campo de visión más abierto, textos y panel reacomodados, y el objeto se
  elige tocándolo. Con un objeto elegido, el encuadre sube y lo centra encima del panel (que ocupa la parte de abajo).
- `?desktop=1` (o `#desktop`) muestra la composición de escritorio de 1920 × 1080 completa, a escala, en cualquier
  pantalla (por ejemplo, un iPhone en horizontal).
- Sin WebGL 2 (por ejemplo, con el Modo de aislamiento de iOS o en el visor integrado de algunas apps): alternativa ligera
  con todo el contenido sobre la foto del corredor, sin 3D, y una línea que dice por qué se ve esa versión.
- Si el navegador no decodifica WebP, la casa usa las copias JPEG / PNG de `assets/alt/`; una imagen que no carga no
  detiene el recorrido.

## Archivos

- `index.html` — página, estilos e interfaz de ambos modos; todo el contenido comercial vive aquí (tarjetas,
  formulario de Netlify, guía, preguntas) y se lee completo en «Toda la información».
- `casa.js` — la casa navegable; `casa-sombreadores.js` — sus sombreadores (muros, fotos en profundidad, cristal, cielo, mar).
- `objetos.js` — los seis objetos de los servicios, hechos a mano con el lenguaje de la primera lupa (metal champán fino, cristal
  que refracta la casa, travertino). Conservan los nombres de pieza que animan `casa.js`.
- `assets/modelos/` — los seis modelos GLB entregados (y su versión glTF `.json`). Se guardan como referencia; la página ya no los
  carga porque su acabado de juguete chocaba con las fotos.
- `assets/galeria/` — escenas de casanucleo.com para la galería.
- `assets/alt/` — las mismas imágenes en JPEG (opacas) y PNG con paleta (con transparencia), para navegadores sin WebP.
- `vidrio.js` y `piezas.js` — originales (en `piezas.js` solo cambia la ruta de `nucleo.js`). `nucleo.js` — puente de `THREE`.
- `assets/casa/` — capas de las fotos (frente con alfa, fondo rellenado, mapas de profundidad), hojas de primer plano
  y la máscara de sombra de hojas. `assets/escenas/`, `assets/objetos/` — fotos y objetos originales en WebP (las
  escenas que aún no tienen sala se guardan para las siguientes).
- `assets/lib/` — three r160 (módulo, con GLTFLoader) y GSAP 3.13 (solo el núcleo: el recorrido ya no usa ScrollTrigger ni ScrollToPlugin).
- `herramientas/` — `profundidad.py` y `capas.py`, para separar nuevas fotos en capas (necesitan los modelos ONNX
  `onnx-community/depth-anything-v2-base` y `Carve/LaMa-ONNX`, que no se guardan en el repositorio).

Con «reducir movimiento»
no hay flotación, ni balanceo de hojas, y los pasos entre espacios son inmediatos.

## Publicar en Netlify

Subir esta carpeta tal cual; no necesita compilación. Para un despliegue más liviano (~7.5 MB) basta con `index.html`,
`_headers`, los seis `.js` de la raíz y `assets/` sin `modelos/` ni `escenas/` (son referencia); `herramientas/`,
`referencia.mp4` y este README no se publican. `_headers` deja que el navegador guarde un año las librerías y las fuentes.

El formulario usa Netlify Forms (`name="contacto"`). En un sitio nuevo de Netlify la detección de formularios viene
apagada: activarla en *Site (o Project) configuration → Forms → Enable form detection* y volver a subir el zip. Se sabe que quedó
bien porque el HTML publicado ya no trae `data-netlify="true"` (Netlify lo quita al registrar el formulario) y porque
«contacto» aparece en la pestaña *Forms*. Hasta entonces el envío falla y la página pide escribir al correo.
