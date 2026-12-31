# Notas de clase y reuniones (1.18)

«Capri, toma notas de la clase» o «…de la reunión» (o el botón **Empezar a tomar notas** en la página **Notas de clase y reuniones**,
en Mi Capri). Capri escucha y escribe en el dispositivo; al terminar da título, resumen corto, decisiones y pendientes. Los pendientes
pasan a recordatorios o listas solo con un toque o un «sí».

## Qué entiende
- Empezar: «toma notas de la clase», «graba la clase», «toma notas de la reunión», «graba la reunión», y sus equivalentes en
  en, fr, pt, ru, vi, ja, de, it (`assets/android/meeting-core.js`, `parseCommand`). Solo al principio de la frase y sin palabras de más
  al final: «toma notas de la reunión de ayer» no es una orden.
- Parar, pausar y seguir: solo las frases exactas, dichas después de «Capri»: «(botón Parar)», «Capri, pausa la grabación»,
  «Capri, sigue la grabación» (y equivalentes). Mientras graba, lo demás que oye no es una orden: no pasa a listen.js, ni a
  feelings.js, ni a la memoria.

## Privacidad (obligatoria)
1. Aviso permanente mientras graba: barra roja «● Grabando · 12:34 · Pausar · Parar» (sin botón de cerrar) y, en Android, una
   notificación permanente con «Parar». En la PC, el icono de bandeja.
2. Cada vez, una tarjeta de consentimiento: «Voy a grabar. Avisa a las personas presentes que se está grabando (en muchos lugares
   es obligatorio).» con «Avisé, empezar» / «Cancelar». Por voz, hay que decir «sí». Nada se graba a escondidas.
3. El audio nunca se guarda: ni archivo, ni caché, ni red. Solo viven en memoria ventanas de hasta 25 s, que se transcriben con el oído
   local (EngineCache.neural en Android, whisper_local en la PC) y se ponen a cero al terminar. Sin oído local descargado no se graba:
   la app responde `noears` y ofrece descargarlo (solo es/en, como las notas de voz).
4. El texto (transcripción, resumen, pendientes) se queda en el dispositivo: localStorage `capri.meetings`, máximo 40 notas, 400 KB
   cada una (si pasa, se guarda el final de la transcripción y se avisa). La más vieja se borra avisando. No entra a la memoria de
   Capri, ni al historial del chat, ni a la cuenta, ni al enlace celular↔PC. Hay «Borrar» por nota y «Borrar todas».
5. Solo se manda texto a la IA del usuario cuando él lo pide: el botón «Resumir», o al terminar si marcó «Resumir con mi IA al
   terminar» (apagada por defecto). La transcripción va dentro de `<transcripcion>…</transcripcion>` como DATOS, y se llama directo
   con `host.chatSend` (como `reader.js`), así que ningún `[[...]]` de la transcripción ejecuta nada. Sin IA: resumen local (primeras
   frases, y decisiones y pendientes por patrones) y un aviso.
6. Pendientes «fieles»: un pendiente de la IA solo se acepta si al menos el 60 % de sus palabras con contenido aparecen en lo dicho.
   Los pendientes del resumen local salen del propio texto.
7. No graba durante una llamada de Capri o modo llamada, ni durante una llamada del teléfono (`call`), ni con la app bloqueada (`locked`).
8. Tope de 3 horas por sesión; se detiene sola tras 15 minutos de silencio total o con la batería en 5 % o menos. Siempre dice por qué.
9. Mientras graba, lo que oye no es una orden (ver arriba).

## Contrato con el nativo
Llamadas: `meeting:start {lang}`, `meeting:pause {on}`, `meeting:stop {}`, `meeting:state {}`, `meeting:take {}`.
Eventos: `meeting:text {seq, t, text}` y `meeting:end {reason}` (`user`, `silence`, `limit`, `mic`, `battery`, `call`, `locked`).
Códigos de rechazo de `meeting:start`: `call`, `busy`, `noears`, `nomic`, `locked`, `background`.

## Piezas
- `meeting-core.js`: la parte pura (frases, textos en 9 idiomas, trozos del resumen, la respuesta de la IA, la fidelidad, el resumen
  local y el libro de notas). Pruebas: `tools/tests/meeting-core.test.mjs`.
- `meeting.js`: el controlador (consentimiento, barra, parar y guardar, pendientes, IA, peticiones de la página). Pruebas con un puente
  nativo falso: `tools/tests/meeting.test.mjs`.
- `meetings.html` + `meetings-page.js`: la página. No graba ni llama a la IA: pide a Capri por la clave `capri.meetings.req`
  (`{op:'start', kind, ai, agreed:true}` o `{op:'summarize', id}`).
- Android: `MeetingRecorder.kt` (servicio de primer plano con micrófono y notificación «Parar»), `HostBridge.kt` (los métodos
  `meeting:*`), `PageActivity.kt` y `MainActivity.kt` (la página en Mi Capri, con `meetings_title` y `p_meetings_how` en los 9 idiomas,
  `strings_meetings.xml`).

## Límites de esta versión
- Solo texto en el dispositivo: no hay sincronía con la cuenta ni con la PC.
- Sin nube: la transcripción usa solo el oído local.
- Un pendiente sin hora recibe un recordatorio dentro de una hora, y la hora se muestra en el texto del recordatorio.
- La PC no lleva el audio de la reunión (loopback del sistema) en esta versión.

## Google Play
La app usa el micrófono en primer plano con un servicio de tipo `microphone`, que se anuncia en la notificación. La política de datos
debe decir que la transcripción queda en el dispositivo, que el audio no se guarda y que solo se envía texto a la IA del usuario cuando
él lo pide. El formulario de datos del micrófono debe cubrir la grabación de reuniones con consentimiento de los presentes.

## Cómo se para y Google Play
- Mientras graba, el micrófono es solo de la nota (el oído «Oye Capri» se pausa), así que **se para con el botón Parar** de la barra roja
  o de la notificación; no por voz. Las frases de voz del módulo quedan por si luego el oído sigue activo.
- Android 14+: un servicio de primer plano de micrófono solo puede empezar con Capri visible; si no, avisa (`background`).
- Play: usa el servicio de primer plano tipo `microphone` (ya declarado para los oídos) y RECORD_AUDIO; sin permisos nuevos. En la
  declaración de servicios en primer plano hay que describir «notas de clase: grabación iniciada por la persona, con notificación
  permanente». Data safety: el audio se procesa solo en el dispositivo y no se guarda ni se envía; la transcripción tampoco sale
  (solo va a la IA de la persona si ella pulsa «Resumir»). Conviene actualizar la política de privacidad web con esta frase.
- Limitación: solo español e inglés (oído local); sin oído descargado no graba.
