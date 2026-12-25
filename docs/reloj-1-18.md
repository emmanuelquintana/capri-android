# Capri en tu reloj (1.18, borrador)

Capri puede avisarte y charlar contigo desde **cualquier reloj** conectado al teléfono (Wear OS, Galaxy Watch, Amazfit, Huawei y similares). No hace falta instalar nada en el reloj: Android refleja las notificaciones del teléfono en el reloj, y también sus botones de respuesta.

Está **desactivado por defecto**. Se activa en Ajustes › Reloj.

## Qué hace

- **Aviso fijo «Habla con Capri»**: una notificación silenciosa y permanente con el botón «Dile algo a Capri». En el reloj aparece como respuesta rápida.
- **Tu respuesta** viaja como notificación y el texto va al chat de Capri, como si lo hubieras escrito en la app.
- **Su respuesta** vuelve como otra notificación («Capri»), con «Responder» para seguir la charla desde el reloj. Solo llegan respuestas a preguntas que hiciste desde el reloj.
- **Con el bloqueo de la app activado**, la respuesta se muestra en la pantalla bloqueada como «Capri te respondió», sin el texto.

## Cómo probarlo a mano

1. Empareja el reloj con el teléfono y comprueba que recibe las notificaciones del teléfono.
2. En Capri: Ajustes › Reloj, activa **Avisos y charla en tu reloj**. En Android 13 o superior, acepta el permiso de notificaciones.
3. Aparece «Habla con Capri» en el teléfono. Mira si también sale en el reloj.
4. Pulsa **Probar**: debe llegar «Hola, soy Capri en tu muñeca» al reloj, o al panel de notificaciones si el reloj no refleja avisos.
5. En el reloj, usa el botón de respuesta de «Habla con Capri» y escribe o dicta algo. Al cabo de unos segundos debe llegar la respuesta de Capri como notificación.
6. Desactiva el interruptor: el aviso fijo desaparece.

## Límites

- Depende del reloj y de su configuración: si el reloj no refleja las notificaciones del teléfono, no verás nada en él.
- **No dejes que No molestar silencie las notificaciones**: con el modo activo, ni el aviso ni la respuesta llegan al reloj.
- No hay palabra de activación en el reloj («Oye Capri» no funciona desde la muñeca). Para hablar hay que usar el botón de respuesta.
- Las respuestas largas se recortan a unos 300 caracteres en la notificación. La respuesta completa está en el chat de la app.
- Mientras el aviso fijo esté activo, aparece en el teléfono como una notificación permanente.

## Capa 2: app para Wear OS (borrador)

La capa 1 (avisos y charla por notificaciones, arriba) no cambia. La capa 2 es una app pequeña para el reloj, el módulo `:wear`, que habla directamente con Capri en el teléfono. Sirve para relojes **Wear OS** (los Galaxy Watch nuevos lo son). Los que no usan Wear OS (Tizen antiguos, Amazfit, Huawei) siguen con la capa 1.

### Cómo se hablan

- El teléfono y el reloj se comunican por la **Data Layer** de Google Play services (mensajes con una ruta, por ejemplo `/capri/ask`). Por eso las dos apps tienen el mismo nombre de paquete, `io.github.emmanuelquintana.capri`.
- **Reloj → teléfono**: `/capri/hello` (¿está Capri encendida?), `/capri/ask` (lo que dijiste, dictado en el reloj).
- **Teléfono → reloj**: `/capri/ready` (sí, Capri tiene activado «Capri en tu reloj»), `/capri/reply` (su respuesta, recortada a 400 caracteres).
- En el teléfono lo recibe `WearBridge.kt` (un `WearableListenerService`). Si Ajustes › Reloj está desactivado, ignora todo. La pregunta entra al chat de Capri (`AppChat.ask`) y se recuerda qué reloj la hizo (`WatchTalk.rememberNode`), para devolverle la respuesta a ese reloj y no como notificación.
- En el reloj, `WearReplyService` recibe `/capri/ready` y `/capri/reply`. Si la pantalla de la app está abierta, muestra la respuesta allí; si no, la pone como notificación «Capri» que abre la app.
- Si el teléfono no tiene Google Play services (algunos Huawei), las llamadas a la Data Layer fallan en silencio: la app no se cierra, y el reloj muestra «Sin celular cerca».

### Qué hace la app del reloj

- Un botón redondo «Hablar con Capri» que abre el dictado del reloj.
- Una línea de estado: «Capri lista», «Activa Ajustes › Reloj en Capri» (el teléfono no la tiene activada), «Sin celular cerca», «Capri está pensando…». Si no contesta en 60 segundos, lo dice.
- La respuesta de Capri, con desplazamiento, en la pantalla.
- Solo tiene textos en español por ahora. El control de idiomas (`tools/i18n-check.mjs`) no mira el módulo `:wear`.

### Instalar el APK del reloj (sin Play)

El build de GitHub (`.github/workflows/android.yml`, trabajo `wear`) deja `capri-wear-debug` como artefacto. Es un APK **de depuración**, sin firmar para publicar: se instala a mano con adb.

1. En el reloj: Ajustes › Información del reloj › pulsa 7 veces «Número de compilación»; luego Ajustes › Opciones de desarrollador › **Depuración por Wi-Fi** (o «Depuración ADB»), y anota la IP y el puerto.
2. En un ordenador con adb, en la misma red: `adb connect <ip:puerto>`.
3. `adb install -r capri-wear-debug.apk` (la ruta del APK descargado).
4. Abre «Capri» en el reloj y pulsa «Hablar con Capri».

El APK de la app del teléfono se instala como siempre (desde GitHub Releases o con el autoactualizador). La app del reloj no se actualiza sola.

### Requisitos

- Reloj y teléfono con **Google Play services** (y el reloj emparejado con ese teléfono).
- En el teléfono: Ajustes › Reloj › activar «Avisos y charla en tu reloj» (la capa 2 necesita ese mismo interruptor).

### Ruta a Google Play (más adelante)

La app del reloj irá en la misma ficha de Google Play que la del teléfono, como APK o AAB de Wear OS con el mismo nombre de paquete. Antes hace falta firmarla con la misma clave de subida, añadir sus textos en los 9 idiomas y probarla en un reloj real. Nada de eso está hecho todavía: esto es borrador.
