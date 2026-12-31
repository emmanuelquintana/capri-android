# Limitaciones de iOS/iPadOS que afectan a Capri

Este documento recoge las restricciones de iOS y iPadOS que cambian el diseño de Capri frente a Android. Cada punto
indica si la fuente se ha leído, o si es un criterio de diseño que se verificará en dispositivo.

Regla de redacción: si una función no existe en iOS, se dice; no se presenta una aproximación como si fuera la misma.

## Resumen

| Función de Android | Estado en iOS/iPadOS | Alternativa en Capri |
|---|---|---|
| Overlay flotante sobre otras apps | No disponible | Capri vive solo dentro de su propia app |
| Escucha en segundo plano y micrófono permanente | No disponible | Escucha solo con la app activa y con consentimiento |
| Estado en vivo (barra, chip) | Live Activities; requieren extensión de widgets | Variante `Store` (futura); no en `Sideload` |
| Widgets de pantalla de inicio | WidgetKit; requiere extensión | Variante `Store`; no en `Sideload` |
| Control rápido (tile) | Controles con App Intents; requieren extensión | Variante `Store`; no en `Sideload` |
| Acciones y atajos | App Intents y Atajos | Fase 3 |
| Imagen en imagen (PiP) | Pensada para vídeo | No se usa para el personaje |

## Overlay global

Android permite a Capri dibujarse sobre otras apps (`SYSTEM_ALERT_WINDOW`, en `Overlay.kt`). iOS no ofrece una
ventana global que flote sobre apps de terceros. Capri solo puede mostrarse dentro de su propia interfaz.

- **Fuente:** criterio de diseño de [ARCHITECTURE.md](ARCHITECTURE.md) («sin overlay global»). No es una función que se haya
  comprobado con una prueba; se verifica en la Fase 1.
- **Consecuencia:** las funciones «asomarse», «flotar sobre la pantalla», «controlar otras apps» y «guiños en el panel
  de notificaciones» pasan a *No soportada por iOS* en la matriz (ver [FEATURE_PARITY.md](FEATURE_PARITY.md)).

## Segundo plano y micrófono

- Capri **no escucha en segundo plano** ni mantiene un servicio persistente como `CapriService.kt`.
- El micrófono solo se usa con la app en primer plano y tras consentimiento explícito. El permiso se pide en el momento de uso.
- `UIBackgroundModes` está **vacío** en el diseño de ARCHITECTURE.md. Eso significa que la música no sigue sonando con la app
  en segundo plano salvo que se decida lo contrario (decisión pendiente, ver fila 68 de la matriz).
- **Fuente:** criterio de diseño de ARCHITECTURE.md. Comportamiento exacto del micrófono y de la sesión de audio a comprobar en dispositivo.

## Micrófono y reconocimiento de voz

- Se necesitan `NSMicrophoneUsageDescription` y `NSSpeechRecognitionUsageDescription` en el `Info.plist`, con texto en
  español (ARCHITECTURE.md).
- El reconocimiento en el dispositivo (`SFSpeechRecognizer` con `requiresOnDeviceRecognition`) depende del idioma y del
  hardware; el resultado se comprobará en dispositivo antes de prometerlo.
- Capri no reconoce voz sin una acción del usuario que la inicie.

## Dynamic Island y Live Activities

- Las Live Activities se presentan con ActivityKit. La documentación de Apple las describe como parte de la extensión de
  widgets ([Displaying live data with Live Activities](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities)).
  **No se ha leído el texto que exige la extensión**; se confirmará antes de la Fase 3.
- Consecuencia para Capri: la variante `Sideload` no las incluye. Cada extensión consume un App ID
  (ver [SIDESTORE.md](SIDESTORE.md)).

## Imagen en imagen (PiP)

- AVKit ofrece Picture in Picture para contenido de vídeo ([AVKit](https://developer.apple.com/documentation/avkit),
  [PiP para videollamadas](https://developer.apple.com/documentation/AVKit/adopting-picture-in-picture-for-video-calls)).
- **No se ha verificado** si iOS permite un PiP con un personaje animado. Criterio de diseño: no se usa PiP para Capri; el personaje
  no se presenta como vídeo.

## Widgets

- WidgetKit requiere una extensión de widgets; la variante `Sideload` no la incluye por el coste en App IDs.
- Los widgets previstos (equivalentes a `CapriWidget.kt` y `MoreWidgets.kt`) se construirán en la variante `Store` en Fase 3, cuando exista la extensión.

## App Intents, atajos y Siri

- App Intents permite exponer acciones de Capri a Atajos y a Siri. Sustituye a la pestaña de «acciones» de Android
  (`Actions.kt`), pero sin lanzar otras apps arbitrarias.
- (1.18) Hecho: «Hablar con Capri» y «Preguntarle a Capri» (Siri, Atajos, botón de acción), ver `docs/ios/SIRI.md`. Sin probar en dispositivo.
- **Criterio de diseño:** no se documenta un comportamiento de Siri que no se haya probado en dispositivo.

## Compartir hacia Capri

- Android permite recibir contenido de otras apps desde la hoja de compartir (`ShareActivity.kt`). En iOS eso requiere una
  extensión de compartir. La variante `Sideload` no la incluye; la alternativa en Fase 3 es el selector de documentos
  y `PhotosPicker`.

## Permisos

- Los permisos de Android de uso de apps, de accesibilidad y de sobreposición (`PACKAGE_USAGE_STATS`, servicios de accesibilidad,
  `SYSTEM_ALERT_WINDOW`) no tienen equivalente en iOS para este tipo de función.
- Calendario, contactos, ubicación, fotos y notificaciones se piden con diálogos del sistema, en el momento de uso.

## Limitaciones de distribución

- Con cuenta gratuita, la app caduca a los 7 días y el número de apps y App IDs está limitado. Ver
  [SIDESTORE.md](SIDESTORE.md).
- Una app instalada con SideStore no aparece en la App Store ni recibe actualizaciones de Apple; las actualizaciones
  llegan por la fuente de SideStore (ver [RELEASE.md](RELEASE.md)).

## Pendiente de verificar en dispositivo

- Comportamiento del micrófono y de la sesión de audio al cambiar de app.
- Si la escena de SpriteKit mantiene 60 FPS en los modelos que se elijan (no medido).
- Si el permiso de red local es necesario para Home Assistant (a comprobar al implementar la fila 93).
