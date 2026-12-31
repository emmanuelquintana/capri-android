# Respirar juntas (1.18): frases pendientes de grabar

Anotación de las frases nuevas de «Respirar juntas» (breathe-words.js, tabla T; breathe.js). Ninguna se dice por voz: Capri las
muestra solo como burbujas y texto (Emma: ninguna frase fija suena sin su voz grabada). La página (breathe.html) tampoco habla:
no hay texto a voz. Esta lista es para la próxima grabación. Las frases con {} (nombre del ejercicio) no se graban tal cual.

## 1. Frases fijas (sin {}), para grabar

| id | es | en |
|---|---|---|
| breathe.open1 | Vale, respiremos juntas. Aquí tienes la pantalla. | Okay, let’s breathe together. Here’s the screen. |
| breathe.open2 | Ven, respiramos un ratito. Te espero en la pantalla. | Come on, a little breathing time. I’m waiting on the screen. |
| breathe.offer1 | ¿Quieres respirar un poco juntas? | Want to breathe together for a bit? |
| breathe.offer2 | ¿Respiramos un poco juntas? | Shall we breathe for a moment, choom? |
| breathe.yes1 | Vale, vamos. Respiramos. | Okay, let’s go. Breathe with me. |
| breathe.yes2 | Genial, vamos juntas. | Great, let’s do it together. |
| breathe.no1 | Vale, aquí estoy si me necesitas. | Okay, I’m here if you need me. |
| breathe.no2 | Vale. Cuando quieras, respiramos. | Okay. Whenever you want, we breathe. |

Notas de voz: «breathe.offer» es una pregunta que espera un sí o un no; «breathe.yes» y «breathe.no» son la respuesta.
«breathe.open» abre la pantalla sin elegir ejercicio.

## 2. Plantillas con {} (no se graban tal cual; pendientes)

| id | es | en |
|---|---|---|
| breathe.openPick1 | Vamos con «{name}». Aquí estoy. | Going with “{name}”. I’m here. |
| breathe.openPick2 | Buena elección: «{name}». Respiramos juntas. | Good pick: “{name}”. Let’s breathe together. |

{name} es el nombre del ejercicio (Caja, 4-7-8, Suspiro, Coherente, Relajar los hombros); se graban como nombres sueltos
en tools/voz/pendientes-plantillas.md si se quiere voz para ellos. Los nombres de ejercicio por idioma están en breathe-words.js (NAMES).

## 3. En pantalla, no se dicen

La página de respiración (breathe-page.js, tabla I18N, 9 idiomas) muestra texto escrito: «Inhala», «Sostén», «Exhala»,
la cuenta de segundos, el cierre «Bien hecho. Respiraste N minutos conmigo.» y los consejos de cada ejercicio. Nada de eso
necesita voz.

Las otras 7 lenguas de cada frase están en breathe-words.js (tabla T).
