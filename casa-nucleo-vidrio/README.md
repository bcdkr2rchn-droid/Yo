# Casa Núcleo · la casa navegable

Sitio de una sola página para casanucleo.com. La casa no es el fondo de la página: es la interfaz.

## El recorrido (`casa.js`)

Un solo canvas WebGL y un único espacio 3D. Se recorre con la rueda, el trackpad, el teclado o deslizando:

| Espacio | Lugar | Objeto (modelo GLB) y su animación |
| --- | --- | --- |
| Entrada | arco del corredor | CN de cristal |
| Diagnóstico | nicho del pedestal | lupa: sale hacia quien mira y amplía lo que hay detrás |
| Estrategia | arco del panel de vidrio | brújula: la aguja busca el cursor con inercia; los anillos giran cada uno a su ritmo |
| Branding | mesa con la foto cenital de materiales | muestrario: se abre en abanico y separa sus capas |
| Diseño web | arco del escritorio | computadora y teléfono: las interfaces de cristal salen de la pantalla |
| SEO | arco del estudio | binoculares: las lentes buscan el foco y amplían lo que miran |
| Marketing | pórtico | megáfono: ondas que se abren y anillos de cristal que viajan por el espacio |
| Galería | muro con obras enmarcadas | trabajos propios: escenas de casanucleo.com |
| Terraza | arcada abierta al mar al atardecer | CN de cristal: abre el formulario de contacto |

- Tres muros transversales con un arco separan las salas; la cámara los atraviesa al pasar de una a otra.
- Cada arco del muro es un portal (stencil) hacia una foto de la casa reconstruida en profundidad (Depth Anything V2
  + relleno LaMa); de lado, unas paredes que siguen los rayos de la cámara de la foto tapan lo que la foto no muestra.
- Los cristales de los modelos refractan en pantalla lo que hay detrás (se ve la arquitectura a través de ellos).
- La información se abre solo al elegir un objeto; al cerrar, se sigue desde el mismo punto. «Ver todo en texto» está
  en el menú. La línea de avance lleva directo a cualquier espacio.
- Sin desfase canvas–interfaz: todo lo que se pega al 3D se coloca en el mismo tick de GSAP que dibuja la escena.

## En el celular y en la vista de escritorio

- En el celular se usa la misma casa en 3D: campo de visión más abierto, textos y panel reacomodados, y el objeto se
  elige tocándolo.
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
- `assets/modelos/` — los seis modelos: `.glb` originales y la misma geometría en glTF con los datos dentro (`.json`), que es lo que carga la página.
- `assets/galeria/` — escenas de casanucleo.com para la galería.
- `assets/alt/` — las mismas imágenes en JPEG (opacas) y PNG con paleta (con transparencia), para navegadores sin WebP.
- `vidrio.js` y `piezas.js` — originales (en `piezas.js` solo cambia la ruta de `nucleo.js`). `nucleo.js` — puente de `THREE`.
- `assets/casa/` — capas de las fotos (frente con alfa, fondo rellenado, mapas de profundidad), hojas de primer plano
  y la máscara de sombra de hojas. `assets/escenas/`, `assets/objetos/` — fotos y objetos originales en WebP (las
  escenas que aún no tienen sala se guardan para las siguientes).
- `assets/lib/` — three r160 (módulo, con GLTFLoader) y GSAP 3.13 (ScrollTrigger, ScrollToPlugin).
- `herramientas/` — `profundidad.py` y `capas.py`, para separar nuevas fotos en capas (necesitan los modelos ONNX
  `onnx-community/depth-anything-v2-base` y `Carve/LaMa-ONNX`, que no se guardan en el repositorio).

Con «reducir movimiento»
no hay flotación, ni balanceo de hojas, ni suavizado del desplazamiento.

## Publicar en Netlify

Subir esta carpeta tal cual; no necesita compilación. El formulario usa Netlify Forms (`name="contacto"`).
