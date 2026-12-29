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
- **Reloj → teléfono**: `/capri/hello` (¿está Capri encendida?), `/capri/ask` (lo que dijiste, dictado en el reloj), `/capri/music` (un texto en UTF-8: `play`, `pause`, `toggle`, `next` o `previous`).
- **Teléfono → reloj**: `/capri/ready` (sí, Capri tiene activado «Capri en tu reloj»), `/capri/reply` (JSON `{"text":"...","face":"smug"}`: su respuesta, recortada a 400 caracteres, y la cara con la que la dice).
- Las respuestas de error (por ejemplo «Abre Capri en el teléfono») también van como JSON, con la cara `sad`. Los botones de música que no pueden actuar responden con la cara `aside`.
- En el teléfono lo recibe `WearBridge.kt` (un `WearableListenerService`). Si Ajustes › Reloj está desactivado, ignora todo. La pregunta entra al chat de Capri (`AppChat.ask`) y se recuerda qué reloj la hizo (`WatchTalk.rememberNode`), para devolverle la respuesta a ese reloj y no como notificación.
- En el reloj, `WearReplyService` recibe `/capri/ready` y `/capri/reply`. Si la pantalla de la app está abierta, muestra la respuesta allí; si no, la pone como notificación «Capri» que abre la app.
- Si el teléfono no tiene Google Play services (algunos Huawei), las llamadas a la Data Layer fallan en silencio: la app no se cierra, y el reloj muestra «Sin celular cerca».

### Qué hace la app del reloj

- **La cara de Capri**: el reloj dibuja la cara que llega con cada respuesta (`face`: smug, aside, wide, thinking, sad, love, laugh, wink, surprised, sleepy, look, calm, grin). Si llega una cara que no conoce, usa smug.
- **Botones de atajo** para hablar con ella sin escribir: «Hablar con Capri» (abre el dictado del reloj) y los de música.
- **Música**: play/pausa, siguiente y anterior, a través del acceso a notificaciones de Capri (ver abajo). Responde «Listo» cuando lo hace. Si Capri no tiene ese acceso, responde con la cara `aside` y te dice cómo activarlo.
- Una línea de estado: «Capri lista», «Activa Ajustes › Reloj en Capri» (el teléfono no la tiene activada), «Sin celular cerca», «Capri está pensando…». Si no contesta en 60 segundos, lo dice.
- La respuesta de Capri, con desplazamiento, en la pantalla.

### Música: acceso a notificaciones

Los botones de música usan el mismo permiso que Capri ya pide para leer avisos. En el teléfono: Ajustes › Notificaciones › Acceso a notificaciones, y activa **Capri**. Sin ese permiso, el reloj no puede mandar órdenes a la música y te lo dice. Controla la reproducción que esté activa en el teléfono.

### Cómo instalar la app en el reloj

Hay tres caminos, del más fácil al más técnico. Los tres exigen lo mismo: la app del reloj tiene que llevar **el mismo nombre de paquete y la misma firma** que la del teléfono (la clave de publicación de Capri). Por eso el build de publicación (`.github/workflows/android.yml`) firma `:wear` con la misma clave que `:app`. Un APK de depuración, o firmado con otra clave, no se comunica con el teléfono.

1. **Google Play (lo más fácil, cuando esté preparado).** La app del reloj va en la misma ficha de Play que la del teléfono, como formato Wear OS. Pasos para Emma en Play Console:
   - Ficha de Capri › Configuración de la app (o «Formatos de dispositivo») › añadir el formato **Wear OS**.
   - Subir `Capri-Wear-<versión>.aab` (sale en cada versión de GitHub y en el artefacto `Capri-Wear` del build) a la misma versión que el AAB del teléfono, o a una versión de prueba.
   - Rellenar los textos de la ficha para Wear OS en los 9 idiomas y probar en un reloj real con la pista interna.
   - Al publicar, el reloj descarga la app de Play como cualquier otra. El reloj tiene que estar con la cuenta de Google que usa en el teléfono.

2. **El botón «Instalar en el reloj» (sin ordenador).** En el teléfono: Ajustes › Reloj, con el reloj emparejado y conectado. La línea de estado dice si hay reloj y si Capri ya está en él. Si no está, aparece **Instalar en el reloj**: abre la página de Capri en la tienda del reloj, y desde allí se instala. Solo funciona con relojes Wear OS con Google Play services; si el reloj no lo acepta, sale un aviso que remite a este documento.

3. **Con adb (el de siempre, para pruebas o si lo anterior no sirve).** Usa el `Capri-Wear-<versión>.apk` firmado de la misma versión que el teléfono (no el `capri-wear-debug` del trabajo `wear`, que va con otra firma y no se comunica con el teléfono):
   1. En el reloj: Ajustes › Información del reloj › pulsa 7 veces «Número de compilación»; luego Ajustes › Opciones de desarrollador › **Depuración por Wi-Fi** (o «Depuración ADB»), y anota la IP y el puerto.
   2. En un ordenador con adb, en la misma red: `adb connect <ip:puerto>`.
   3. `adb install -r Capri-Wear-<versión>.apk` (la ruta del APK descargado).
   4. Abre «Capri» en el reloj y pulsa «Hablar con Capri».

4. **Galaxy Watch 4, sin ordenador (con Wear Installer 2).** La misma app de la opción 3, pero instalada desde el propio teléfono. Está también en Ajustes › Reloj, con el botón **Descargar app del reloj** (abre la última versión en GitHub, donde está `Capri-Wear-<versión>.apk`):
   1. En el reloj: Ajustes › Acerca del reloj › Información del software, y toca 7 veces «Versión de software».
   2. Ajustes › Opciones de desarrollador: activa **Depuración ADB** y **Depuración por Wi-Fi**.
   3. El reloj y el teléfono en la misma red Wi-Fi (no en la de «invitados»).
   4. En el teléfono instala **Wear Installer 2** (Play Store), toca «Pair new», escribe la IP, y el código y el puerto de vinculación que muestra el reloj.
   5. Abre el APK de Capri para reloj con Wear Installer 2 y instálalo.

El APK del teléfono se instala como siempre (desde GitHub Releases o con el autoactualizador). La app del reloj no se actualiza sola en el reloj: con Play se actualiza con Play; con adb, vuelve a instalar la versión nueva con `adb install -r`. Versiones de firma distintas no se actualizan entre sí: si una instalación falla por firma, desinstala la app del reloj y vuelve a instalar.

### Requisitos

- Reloj y teléfono con **Google Play services** (y el reloj emparejado con ese teléfono).
- En el teléfono: Ajustes › Reloj › activar «Avisos y charla en tu reloj» (la capa 2 necesita ese mismo interruptor).

### Límites

- **Sin juegos** en el reloj.
- **No ve la pantalla ni la cámara**: no sabe qué hay en el teléfono ni en el mundo que la rodea.
- **No genera imágenes.**
- **No muestra listas largas**: las respuestas se recortan a 400 caracteres y se leen en pantalla pequeña.
- **La voz** necesita el teclado del reloj o su entrada de voz (dictado).
- **Todo necesita el teléfono cerca**, con Capri instalada y Ajustes › Reloj activado en él. Sin teléfono cerca, el reloj muestra «Sin celular cerca».

### Estado de la ruta a Google Play

La app del reloj se publica en la misma ficha que la del teléfono (ver el primer camino de arriba). El build ya genera `Capri-Wear-<versión>.aab` y `Capri-Wear-<versión>.apk`, firmados con la clave de Capri. Lo que falta es que Emma añada el formato Wear OS en Play Console, los textos en los 9 idiomas y una prueba en un reloj real.
