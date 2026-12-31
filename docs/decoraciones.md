# Decoraciones de la comunidad (1.18)

La gente dibuja objetos para el cuarto de Capri, los manda desde la web, Emma los aprueba y las apps los ofrecen en una tienda.

- **Web (capri-web):** `/decoraciones/subir` (formulario), panel › Decoraciones (aprobar/editar/ocultar/solo betas/quitar), `GET /api/decor`, imagen en `/api/decor/img/<id>.png`. Catálogo en R2 (`decor.json`, `decor/<id>.png`); los corazones son los de las skins (ids `dc-`), sin Upstash nuevo.
- **Formato** (el mismo del cuarto, `docs/room-format.md`): id `dc-<nombre>`; PNG transparente recortado a lo dibujado, lado mayor 64–512 px, ≤ 300 KB; `place` = `floor` | `wall` | `surface`; `size` = `s` | `m` | `l` (ancho natural 160 / 260 / 400 unidades del lienzo 1080×1920, alto por proporción, tope 700).
- **App:** `Decor.kt` guarda lo añadido en `files/decor/` (comprueba servidor, tamaño, SHA-256 y que sea un PNG de w×h) y lo sirve como `/decor/<id>.png` a las pantallas (`PageActivity`). `decor.html` + `decor-page.js` (tienda y «tus decoraciones»), `decor-core.js` (reglas, puras, con pruebas), `decor-words.js` (9 idiomas).
- **Puente (CapriPage):** `decorList()`, `decorAdd(json)` → `window.__capriDecorDone(id, error)`, `decorDrop(id)`, `decorDevice()`. La pantalla del cuarto lee `decorList()` y dibuja cada pieza desde `https://<host>/decor/<id>.png`; `openPage('decor')` abre la tienda.
- **Cuenta:** la lista (`decor`) viaja en la copia de la cuenta; las imágenes se piden de nuevo a la tienda.
- Seguridad: la lista se vuelve a validar al bajar (`decor-core.js`), una decoración es solo imagen y cuatro palabras, nunca código.
