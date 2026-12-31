# El cuarto de Capri: formato de las piezas (1.18)

Todo está en `app/src/main/assets/android/room-core.js` (las reglas), `room-art.js` (el dibujo) y `room-page.js` (la pantalla).

## El lienzo
- El cuarto es un lienzo **vertical de 1080 × 1920** unidades. La `x` y la `y` de una pieza son **porciones de 0 a 1** de ese lienzo.
- Piso: de `y = 0.75` a `0.97`. La ventana del fondo es un recorte transparente en `x 0.31–0.69`, `y 0.17–0.41`; lo que se ve por ella (la vista) se dibuja detrás del fondo.
- Capri está en la capa 25. Una pieza con capa mayor queda delante de ella.

## Una pieza colocada
`{ u, id, x, y, s, r, f, z }`: id único `u`, de qué cosa es (`id`), posición del punto de apoyo, escala `s` (0.3 a 3), giro `r` en grados (−180 a 180), espejo `f` y capa `z` (−20 a 40; por omisión alfombra 5, pared 10, piso 20, «sobre un mueble» 30). Hasta **40** piezas. Se guarda en `localStorage capri.room` (versión 2; la primera versión, una cosa por lugar, se pasa sola).

## Una cosa del catálogo (`ITEMS`)
`{ id, group, kind, w, h, days, art?, file? }`
- `kind`: `floor` (el punto de apoyo es el **centro de abajo**), `rug` (plana en el piso, punto de apoyo en el centro), `wall` (en el centro), `view` (lo de la ventana; una sola).
- `w`, `h`: tamaño natural en unidades del lienzo, con escala 1.
- `days`: días juntas para tenerla (0 = desde el primer día; lo que ya existía nunca se bloquea).
- `art: true`: solo aparece cuando existe su dibujo. Las demás se dibujan con formas del código mientras falta el PNG.
- El dibujo va en `assets/capri/assets/capri/room/<file>.png` (`file` = `room-<id>` salvo que se diga otro) y la lista de los que existen en `room/index.json`. PNG transparente **recortado a lo dibujado, sin márgenes**, lado mayor hasta 512. `tools/fit-room-assets.py` corta las hojas de ChatGPT y escribe todo eso.
- Fondos: `room-day.png`, `room-dusk.png`, `room-night.png` de **1080 × 1920** exactos. Vistas: `room-view-*.png` de 1024 × 1024, opacas. Poses: `pose-room-*.png`.

## Decoraciones de la comunidad (`validateDecoration`)
```
{ id: 'dc-<nombre>',            // [a-z0-9-], 3 a 40 letras tras «dc-»
  name: 'texto' | { es:'…', en:'…' },   // hasta 40 caracteres cada uno
  support: 'floor' | 'surface' | 'wall',  // floor: apoyo abajo al centro · surface: igual pero por delante de los muebles (capa 30) · wall: centro
  size: 's' | 'm' | 'l',                // ancho natural 160 / 260 / 400 unidades; el alto sale de la proporción, tope 700
  src: 'https://…' | 'data:image/png;base64,…',  // URL https (hasta 260) o data URL de hasta 80 KB
  px: { w, h },                           // opcional: píxeles del PNG; lado mayor entre 64 y 512
  bytes: 123456 }                         // opcional: peso del PNG, máximo 300 KB
```
`validateDecoration(d)` devuelve `{ ok, error?, item? }`; `addCustom(state, raw)` la guarda en `state.customs` (hasta 20) y `removeCustom` la quita con sus piezas. El PNG debe venir transparente y recortado a lo dibujado.

## Editar
`addPiece`, `updatePiece` (mueve, escala, gira, espejo, capa; todo se mantiene dentro de los límites), `layer` (delante o detrás, nunca en la capa exacta de Capri), `removePiece`, `resetRoom` (primer cuarto; no borra lo que ya abriste). Todo son funciones puras que devuelven un estado nuevo.

## Decoraciones de la tienda de la comunidad (`store: true`)

Las que la persona ya tiene de la tienda (las aprueba Emma) entran al cuarto con `store: true`: no llevan `src` (la pantalla pide la imagen al dibujar: `https://<host>/decor/<id>.png` en Android, `CapriPage.decorPicture(id)` en PC) y su imagen puede pesar hasta 300 KB. Se sincronizan con `syncStore(state, lista)` al abrir el cuarto y al volver a él; las que ya no están en la tienda se quitan con sus piezas. Las demás reglas (id, apoyo, tamaño, lado del PNG) no cambian.
