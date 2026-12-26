# Tu ánimo (1.18): frases pendientes de grabar

Anotación de las frases nuevas de «Tu ánimo» (mood-words.js, tabla T; mood.js). Ninguna se dice por voz: Capri las muestra solo como
burbujas y texto (Emma: ninguna frase fija suena sin su voz grabada). Esta lista es para la próxima grabación. Las frases con {}
(número, media, etiqueta, diferencia) no se graban tal cual. Los textos de la página (mood-page.js) son de pantalla, no de voz.

## 1. Frases fijas (sin {}), para grabar

| id | es | en |
|---|---|---|
| mood.gentle1 | Anotado. Gracias por decírmelo, choom. Aquí estoy. | Noted. Thanks for telling me, choom. I’m here. |
| mood.gentle2 | Anotado. Los días malos también cuentan. Aquí estoy. | Noted. Bad days count too. I’m here. |
| mood.neutral1 | Anotado: regular. Está bien que haya días así. | Noted: okay. Ordinary days count too. |
| mood.neutral2 | Anotado, regular. Un día normal también suma. | Noted: okay. Nothing wrong with an average day. |
| mood.happy1 | ¡Qué bien, choom! Anotado. | Nice, choom! Noted. |
| mood.happy2 | Anotado. ¡Me alegra leerlo! | Noted. Glad to read that! |
| mood.offer | ¿Quieres respirar un poco juntas? | Want to breathe together for a bit? |
| mood.yes | Vale, vamos. Respira conmigo. | Okay, let’s go. Breathe with me. |
| mood.no | Vale, lo dejamos. | Okay, we’ll skip it. |
| mood.open | Aquí tienes tu ánimo de hoy. | Here is your mood for today. |
| mood.none | Todavía no has marcado tu ánimo este mes. Empieza con cómo estás hoy. | You haven’t marked your mood this month yet. Start with how you are today. |
| mood.range | Dime un número del 1 al 5, choom. | Tell me a number from 1 to 5, choom. |

Notas: mood.gentle1/2 son las dos variantes de puntuaciones 1-2; mood.neutral1/2 de 3; mood.happy1/2 de 4-5. Hoy mood.js usa siempre la primera variante de cada grupo; la segunda queda para variar más adelante. mood.offer sale
después de una puntuación 1-2.

## 2. Plantillas con {} (no se graban tal cual; pendientes)

| id | es | en |
|---|---|---|
| mood.average | Este mes llevas {n} días marcados, con un ánimo medio de {avg} sobre 5. | This month you have {n} days marked, with an average mood of {avg} out of 5. |
| mood.insight | Los días que marcaste «{tag}», tu ánimo fue en promedio {diff} {dir}. Es solo una curiosidad, no un consejo. | On the days you marked “{tag}”, your mood was on average {diff} {dir}. Just a curiosity, not advice. |

{dir} es «más alto» / «más bajo» (es), «higher» / «lower» (en). {tag} es el nombre de la etiqueta (p. ej. «sueño», «sleep»).

## 3. Aviso de crisis

El aviso de crisis (careLine, wellbeing-core.js) es el mismo texto que ya está en pendientes-journal.md (wellbeing.care). Se graba
una sola vez para todas las funciones. Nunca con voz sintética.

Las otras 7 lenguas de cada frase están en mood-words.js (tabla T) y wellbeing-core.js (CARE).
