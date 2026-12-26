# Cuentos para dormir (1.18): frases pendientes de grabar

Anotación de las frases fijas de «Cuentos para dormir» (stories-words.js, tabla T). Ninguna se dice por voz sintética: Capri las
muestra solo como burbujas y texto (Emma: ninguna frase fija suena sin su voz grabada). Los cuentos en sí los lee Capri con la
voz configurada (chatvoice.js, voice:say), porque son texto de la historia, no frases fijas. Esta lista es para la próxima grabación.

## 1. Frases fijas (sin {}), para grabar

| id | es | en |
|---|---|---|
| stories.start | Vale. Acomódate, que te cuento uno. | Okay. Get comfy, I’ll tell you one. |
| stories.offline | Ahora no puedo inventar uno nuevo: te leo uno guardado. | I can’t make up a new one right now, so I’ll read you a saved one. |
| stories.stop | Listo, paramos el cuento. Buenas noches. | Okay, we stop the story. Good night. |
| stories.end | Fin. Buenas noches. | The end. Good night. |
| stories.timeUp | Se acabó el tiempo. Buenas noches. | Time’s up. Good night. |
| stories.call | Estás en una llamada, así que no leo cuentos ahora. | You’re on a call, so I won’t read a story now. |
| stories.saved | Guardado. Lo encuentras en tus cuentos. | Saved. You’ll find it in your stories. |
| stories.full | Ya tienes 10 cuentos guardados. Borra uno para guardar otro. | You already have 10 saved stories. Delete one to save another. |

Nota: «stories.saved» y «stories.full» hoy solo aparecen como texto en la página (stories-page.js lo dice en su propio I18N),
así que se pueden grabar o dejar solo como texto.

## 2. Frases de la página (texto, no se graban)

Los títulos, chips, botones y avisos de stories-page.js (9 idiomas) no son frases de Capri: van solo como texto.

## 3. Los cuentos de respaldo (sin IA)

Los tres cuentos guardados (stories-core.js, BUILTIN) son texto largo que se lee con la voz configurada. No se graban.

Las otras 7 lenguas de cada frase están en stories-words.js (tabla T).
