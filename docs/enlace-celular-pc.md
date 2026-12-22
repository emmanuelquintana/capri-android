# Enlace celular ↔ PC (1.17)

«Capri, manda esto a mi compu» / «manda esto a mi celular»: fotos, enlaces, textos y archivos entre el teléfono y la PC por la
red local, sin servidor de por medio.

## Quién hace qué

- **La PC escucha** (`link.rs`, `link_proto.rs` en Capri-Desktop), en el puerto 47631 (o el siguiente libre hasta 47635), y
  **solo** mientras haya un celular vinculado o un código de vinculación abierto. Sin eso, el puerto está cerrado.
- **El teléfono pregunta** (`Link.kt`, `LinkCrypto.kt`): nunca abre un puerto. Lo que la PC le manda al celular espera en la
  PC (24 horas, máximo 20 cosas / 100 MB) y el teléfono lo recoge cada ~45 s mientras Capri está activa y hay Wi-Fi.
- Las palabras («manda esto a mi compu», «vincula mi compu», «¿está conectada mi compu?») están en `link-core.js` (9 idiomas)
  y la lógica de cada orden en `link.js`; el mismo archivo corre en el teléfono y en la PC.

## Vincular

1. En la PC: Ajustes › Celular › «Vincular un celular». Muestra un código de 24 letras (120 bits, base32 de Crockford),
   válido 3 minutos, una sola vez, con 5 intentos.
2. En el teléfono: «Capri, vincula mi compu» y se le escribe el código en el chat.
3. El teléfono busca en su Wi-Fi (su /24, puertos 47631–47635) una PC con una vinculación abierta y le manda su nombre cifrado
   con `HMAC-SHA256("capri-link/1 pair", código)`. La PC contesta con la llave del enlace (32 bytes al azar), cifrada igual.
4. La llave se guarda sellada (Keystore en Android; llavero/DPAPI en la PC). Hasta aquí nadie en el Wi-Fi vio nada útil.

## Cada mensaje

`POST /send?id=<dispositivo>`, `POST /pull?id=…`, `POST /bye?id=…`: el cuerpo es `nonce(12) ‖ AES-256-GCM(llave, AAD, marco)`,
con AAD `"send|<id>"`, `"pull|<id>"`, `"sent|<id>|<m>"`, `"item|<id>|<m>"`… (cada uno vale solo en su ruta y su dispositivo),
marco = `u32 BE largo ‖ encabezado JSON ‖ datos`. El encabezado lleva la hora (±10 min) y un identificador de un solo uso; un
mensaje repetido se contesta «sí» pero no se guarda otra vez. Un dispositivo desconocido, un mensaje alterado o viejo, o un
pedido con cabecera `Origin` (una página web) se rechaza sin contestar nada útil; 20 fallos en un minuto bloquean todo un minuto.
`GET /hello` solo dice «aquí hay un Capri» y, si el teléfono ya está vinculado, una etiqueta con la que comprueba que es SU PC.

## Lo que llega

Nunca se abre ni se ejecuta solo. Los archivos van a Descargas/Capri con un nombre limpio (sin rutas, sin caracteres de control
ni de Windows, sin nombres reservados) y lo que podría ejecutarse (`.exe`, `.bat`, `.apk`, `.sh`…) queda con `.bloqueado` al final.
Los enlaces solo abren cuando los tocas (y solo http/https); los textos se copian al tocarlos. Máximo 25 MB por archivo.

## Pruebas

`tools/tests/link-core.test.mjs`, `link.test.mjs`, `link-proto.test.mjs` (los mismos vectores de cifrado que `link_proto.rs` y
`LinkCrypto.kt`). La PC además prueba el servidor de verdad por TCP (`cargo test link`).

## Pendiente

Sin compilar en este entorno: `Link.kt`, `LinkShareActivity.kt` y la pantalla de la PC (Android SDK y WebKitGTK no están aquí).
Android 17 pide el permiso «red local» (`ACCESS_LOCAL_NETWORK`) para targetSdk nuevos: hay que añadirlo al subir el targetSdk.
