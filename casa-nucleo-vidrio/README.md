# Casa Núcleo · la casa navegable

Sitio de una sola página para casanucleo.com. La casa no es el fondo de la página: es la interfaz.

## En ordenador (pantalla de 1024 px o más, con ratón o trackpad) — `casa.js`

Un solo canvas WebGL y un único espacio 3D continuo que se recorre con la rueda, el trackpad o el teclado.
Primera escena construida: **entrada → galería de arcos → Diagnóstico**.

- **Plano posterior.** Cada arco del muro abre a una fotografía de la casa reconstruida en profundidad:
  Depth Anything V2 estimó la profundidad de cada foto, se separó lo cercano (hojas, plantas) de la arquitectura y
  LaMa rellenó lo que quedaba detrás. Cada capa es una malla desplazada por su mapa de profundidad y proyectada desde
  la cámara original de la foto: al moverse la cámara, lo cercano se desplaza más que lo lejano. Cada arco es un
  portal (stencil): su foto solo se ve por él; las paredes del vano siguen los rayos de esa cámara.
- **Plano intermedio.** El muro de arcos con su espesor real, travertino pulido que refleja (espejo plano
  desenfocado), sol cálido con sombras de hojas reales que se mecen, una columna que barre la imagen al pasar
  (transición por oclusión), los objetos decorativos en el piso y el objeto del servicio.
- **Primer plano.** Hojas recortadas de las mismas fotos, muy cerca de la cámara y desenfocadas.
- **CN de cristal** (`vidrio.js`) suspendido frente al corredor: refracta la escena y refleja el propio corredor.
- **Cámara** en curvas 3D (Catmull-Rom) atadas al desplazamiento con GSAP ScrollTrigger (un solo timeline mueve la
  cámara y los textos), profundidad de campo que enfoca lo importante y respuesta discreta al cursor.
- **Interfaz** sin tarjetas grandes: titular con máscaras por línea, botón «Entrar» con imán, cursor propio, línea de
  avance por la casa, etiqueta al pasar sobre el objeto, panel de cristal al elegirlo (la cámara se acerca y vuelve
  al cerrar) y vista detallada con el contenido completo (incluido el formulario de contacto).
- **Sin desfase canvas–interfaz** (el problema que estudia WebGL-Scroll-Sync de Lusion): el canvas es fijo y todo lo
  que se pega al 3D se coloca en el mismo tick de GSAP que dibuja la escena.

El objeto del Diagnóstico es por ahora un **modelo 3D provisional** de lupa (cristal que amplía lo que hay detrás,
metal champán y mango de travertino): las imágenes PNG de los seis servicios todavía no están en el proyecto.

## En el celular y en la vista de escritorio

- En el celular se usa la misma casa en 3D: campo de visión más abierto, textos y panel reacomodados, y el objeto se
  elige tocándolo.
- `?desktop=1` (o `#desktop`) muestra la composición de escritorio de 1920 × 1080 completa, a escala, en cualquier
  pantalla (por ejemplo, un iPhone en horizontal).
- Sin WebGL 2: alternativa ligera con todo el contenido sobre el fondo de la casa, sin 3D.

## Archivos

- `index.html` — página, estilos e interfaz de ambos modos; todo el contenido comercial vive aquí (tarjetas,
  formulario de Netlify, guía, preguntas) y se lee completo en «Toda la información».
- `casa.js` — la casa navegable.
- `vidrio.js` y `piezas.js` — originales (en `piezas.js` solo cambia la ruta de `nucleo.js`). `nucleo.js` — puente de `THREE`.
- `assets/casa/` — capas de las fotos (frente con alfa, fondo rellenado, mapas de profundidad), hojas de primer plano
  y la máscara de sombra de hojas. `assets/escenas/`, `assets/objetos/` — fotos y objetos originales en WebP (las
  escenas que aún no tienen sala se guardan para las siguientes).
- `assets/lib/` — three r160 (módulo) y GSAP 3.13 (ScrollTrigger, ScrollToPlugin).
- `herramientas/` — `profundidad.py` y `capas.py`, para separar nuevas fotos en capas (necesitan los modelos ONNX
  `onnx-community/depth-anything-v2-base` y `Carve/LaMa-ONNX`, que no se guardan en el repositorio).

Con «reducir movimiento»
no hay flotación, ni balanceo de hojas, ni suavizado del desplazamiento.

## Publicar en Netlify

Subir esta carpeta tal cual; no necesita compilación. El formulario usa Netlify Forms (`name="contacto"`).
