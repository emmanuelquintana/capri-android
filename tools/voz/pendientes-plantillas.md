# Frases pendientes y ya grabadas (paquete 9.13.0)

Anotación de la auditoría de frases fijas de la app. Nada de esto se graba en 9.13.0 salvo las 6 frases fijas nuevas
de `frases_9_13_0.py` (ids `say.n1713-01` a `say.n1713-06`).

Origen: app/src/main/assets/android (Android). La auditoría de PC (`web/`) del mismo repo NO se completó: no se revisó
su ruta de voz de punta a punta.

## 1. Plantillas con {} (no se graban; pendientes)

Son textos que cambian según el momento. Un clip grabado con un valor fijo sonaría mal; haría falta una grabación por
cada valor, o grabar solo las partes fijas y componerlas.

- `sleep.js` (T.es / T.en, se dicen con `aloud` = voz del sistema):
  - `night`: «Buenas noches, {name}. Aquí me quedo, cuidándote.» / «Good night, {name}. I’ll stay right here, watching over you.»
  - `alarmSet`: «Te despierto a las {time}. Duerme ya.» / «I’ll wake you at {time}. Sleep now.»
  - `peek`: «¿Qué haces despierta/o? Son las {time}. A dormir.», «{n}ª vez que prendes la pantalla… suelta el celular, {name}.»
  - `ring`: «¡Arriba, {name}! ¡Ya es hora!» / «Up, {name}! It’s time!» (aloud al sonar la alarma)
  - `report`: «Buenos días. {summary}» / «Good morning. {summary}» (aloud, con el resumen de la noche)
  - `bad`: «Hay que dormir más, {name}. Lo digo en serio.» / «You need more sleep, {name}. I mean it.»
  - `screen`: «Prendiste la pantalla {n} veces.» / «You turned on the screen {n} times.»
  - `slept`: «Dormiste {h} h {m} min.» / «You slept {h} h {m} min.»
- `listen.js` (WORDS, voz del sistema por voice:say):
  - `time`: «Son las {time}.», «Son las {time}, choom.», «Mi reloj dice {time}.»
  - `date`: «Hoy es {date}.»
- `moods.js` (noticia del día): el texto viene de la red; no es una frase fija.

## 2. Frases fijas que ya estaban grabadas (no se tocan)

Estas frases de voz del sistema ya tienen clip en es-MX y en-US (se comprobó contra recorded-es-MX.txt y
recorded-en-US.txt, con el mismo plegado que la app: minúsculas, sin acentos, todo lo que no es letra o número pasa a
espacio, así que «I'm» es «i m»):

- `sleep.js` (T.es y T.en, todas las frases sin {}): «Cinco minutos. Ni uno más.», «Ok… cinco. Te estoy contando.»,
  «Dormiste bien. Eso me gusta.», «Así se duerme. Preem.», «Dormiste poquito… hoy tómalo con calma.»,
  «No prendiste la pantalla en toda la noche.», «Listo, ya despertaste. Buenos días.», «No estábamos en modo sueño…
  pero buenos días.», «A dormir. Yo vigilo la pantalla… y a ti.», «Apago luces. Si prendes el celular, me entero.»,
  «Shh. Es de noche. Ciérralo y duerme.», «Vamos, vamos, ¡fuera de la cama!», «¡Despierta! Apaga la alarma, que no me
  voy a callar.» (y sus equivalentes en inglés).
- `listen.js` (WORDS): «Aquí estoy.», «¿Qué se te ofrece, choom?», «Este teléfono no me deja usar la linterna.»,
  «Me hago ícono. Desde aquí te sigo hablando.», «Déjame pensarlo…», «Ya es tarde, ¿no deberías dormir?», «¡Ya salí!»,
  «Me escondo. Dime «Capri, ven» y regreso.», «Dejo de escuchar. Lo vuelves a activar en Ajustes.», «¡A bailar!»,
  «¡Ya desperté!», «Te abro el clima de hoy.», «Te abro mi vestuario. ¿Qué me pongo?», «Eso no lo pude hacer en tu
  teléfono.», «No pude contestarte ahora.» (y sus equivalentes en inglés, todos grabados).
- `callmode-core.js` (LINES, llamadas): todas las frases de es y en («¿Sigues ahí?», «¿Hola? ¿Me escuchas?»,
  «Va, cuídate mucho. ¡Hasta luego!», «Mmm, déjame pensar…», etc.).

Frases nuevas de 9.13.0 (ya en la tabla, no en este archivo): «¿Sí?», «Dime.», «¡Ahí va!», «Sonido normal otra
vez.», «No pude cambiarlo.», «Listo, en vibración.» (y sus equivalentes en inglés).

## 3. Textos de panel (no se graban)

Estos textos se muestran en el panel (`panel.say`) y no pasan por `voice:say`: no los dice la voz del sistema y no
se graban en este paquete. Quedan para una auditoría de la ruta de voz si se quiere que suenen:

- `moods.js` (morning «Arriba, choom. Nuevo día, nuevos encargos.», night «A esta hora solo los netrunners siguen
  despiertos… y tú.»), `phone-care.js` (pausa: «Ve. Aquí te espero.», «Tómate tu tiempo, yo vigilo.»),
  `checkin.js` («Pregunta rápida: ¿cómo te sientes hoy?», «Hablemos»), `feelings.js`, `neuro.js`, `wedding.js`,
  `twin.js`, `zen.js`, `notes.js` («¿Qué escuchas? Súbele.», «Buen tema. Me quedo aquí arriba.»), `brain.js`,
  `games.js`, `rpg-text.js`.
- `routines-core.js`, `lists-core.js`, `bills-core.js`, `habits-words.js`, `expenses-core.js`: respuestas de
  comandos en texto; algunas son frases fijas («Va.», «Vale, lo dejo como estaba.») que sí podrían ir por voz si
  pasaran por `voice:say` en el futuro.

## 4. Plantillas del asistente y de PC: pendiente

No se auditó `desktop/words.js`, `capri/src/renderer/js/` ni `app/` de PC con la misma regla (ruta de voz).

## 5. Auditoría de la PC (web/, 9.13.0): plantillas con {} que se dicen con voz (no se graban)

Ruta comprobada: solo lo que llega a `voice:say` (host.js, android/chatvoice.js, android/listen.js, link.js) se dice.
Lo que va solo a `panel.say` o a la burbuja del chat (words.js, pc-orders.js, chat.js, bridge.js avisos de Fish,
lines.js, custom.js, GAMER/BATTERY/UPDATE/CIRCLE) NO se dice con voz y no entra en la lista.

- `desktop/host.js` NOTICE_SAY (avisos de notificaciones, con `noticesSay`, chatVoice): «{app}: {title}» (who) y
  «Te llegó algo en {app}.» / «You got something on {app}.» (app).
- `desktop/mail-core.js` MAIL_LINES (correo importante, chatVoice): «Correo importante de {who}.» / «Important mail
  from {who}.» y su forma con asunto «Correo importante de {who}: {subject}».
- `desktop/link-call-core.js` WORDS (llamada entrante, callWhoLine): «Es {name}.» / «It’s {name}.», dicho con la voz del sistema tras la línea de la llamada. Hay que grabar el nombre con su clip (nombre), no la frase con un nombre fijo.
- `desktop/host.js` 2147 gamerMode, 2487 battery, 2647 update: solo panel (no se dicen); con {p} y {v}. No se graban.
