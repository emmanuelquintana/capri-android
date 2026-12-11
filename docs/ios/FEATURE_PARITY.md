# Matriz de paridad: Capri Android → Capri iOS/iPadOS

Estado de referencia: **documento de Fase 0 (auditoría)**. Ninguna fila está implementada ni probada en iPhone o iPad.
Fuente de cada fila: los archivos Kotlin de `app/src/main/java/…/capri/` (paquete de la app Android) y los módulos de
`app/src/main/assets/android/`, tal como existen en el repositorio `capri-android` en el momento de escribir esto.

## Cómo leer la tabla

**Clasificación**

| Clasificación | Significado |
|---|---|
| Portable directo | Se reproduce con las mismas ideas y APIs equivalentes de iOS/iPadOS, sin cambiar el comportamiento visible. |
| Portable con adaptación | La función se puede hacer en iOS, pero con otro mecanismo, otros permisos o limitaciones (p. ej. solo dentro de la app). |
| Alternativa iOS | iOS no ofrece el mismo mecanismo; se cubre la necesidad con otra API o con otra forma de interacción. |
| No soportada por iOS | Depende de una capacidad que iOS no concede a apps de terceros (overlay global, accesibilidad sobre otras apps, escucha de notificaciones ajenas, etc.). |

**Estado**

| Estado | Significado |
|---|---|
| pendiente | No hay código iOS para esta función. |
| en curso (contrato) | Existe el contrato en la arquitectura y código en `ios/CapriCore/` (fuentes y pruebas en el árbol de trabajo, sin commit). Ese código no se ha compilado ni ejecutado para este documento; no equivale a funcionalidad probada. |

Ningún estado de esta tabla significa «funciona en iPhone». Para eso hace falta una instalación comprobada, descrita en
[TESTING.md](TESTING.md).

**Fases** (definidas en [ROADMAP.md](ROADMAP.md)): 0 Auditoría · 1 Primera app funcional · 2 Compañera inteligente ·
3 Integraciones iOS · 4 Distribución · 5 Beta.

## A. Personaje, motor visual e interacción

| # | Función | Origen Android (archivos) | Clasificación | Estado | Fase | Nota iOS |
|---|---|---|---|---|---|---|
| 1 | Personaje en pantalla (motor WebGL) | `gpu.js`, `Overlay.kt`, `MainActivity.kt` | Portable con adaptación | en curso (contrato) | 1 | SpriteKit con hojas de `anims/*.png`; shader a Metal solo en Fase 3 si rendimiento y parecido lo justifican. |
| 2 | Animaciones cuadro a cuadro | `arms.js`, `poses.js`, `tools/tidy-anims.py`, `tools/fit-assets.py` | Portable directo | en curso (contrato) | 1 | `AnimCatalog` lee `anims.json`; `SKTexture(rect:in:)` por cuadro. |
| 3 | Estados de ánimo y eventos (idle, pet, drag, anger, greeting, sleep, wake…) | `moods.js`, `reactmode.js`, `typing.js` | Portable directo | en curso (contrato) | 1 | `CapriEvent` / `CharacterEngine`; la tabla evento→animación está en ARCHITECTURE.md. |
| 4 | Caricias y toque | `touch.js`, `Overlay.kt` | Portable directo | pendiente | 1 | Gestos SwiftUI/SpriteKit dentro de la app, con háptica. |
| 5 | Lanzar y atrapar (arrastre con inercia) | `Overlay.kt` (`drop`, `finger`), README | Portable con adaptación | pendiente | 1 | Física de SpriteKit solo dentro de la pantalla de Capri, no sobre otras apps. |
| 6 | Sacudir el teléfono | `Shake.kt`, `shake.js` | Portable directo | pendiente | 1 | Movimiento por CoreMotion o `motionShake` de UIKit. Comportamiento a comprobar en dispositivo. |
| 7 | Gira contigo (recolocación al girar) | `Overlay.kt` (`turned`), README | Portable directo | pendiente | 1 | Layout adaptable a orientación; sin overlay. |
| 8 | Modos de rendimiento (lite, modest, veryModest, GPU) | `Perf.kt`, `gpu.js` | Portable con adaptación | pendiente | 1 | `ProcessInfo.isLowPowerModeEnabled`, Reduce Motion y FPS reducido. |
| 9 | Intro, teletransportes y caras | `tour.json`, `icon-faces.js`, `icon.js` | Portable directo | pendiente | 1 | `SKAction` y texturas del catálogo. |
| 10 | Efectos de vestuario | `wardrobe-fx.js`, `wardrobe.js` | Portable directo | pendiente | 1 | `SKAction` / `SKEmitterNode`. |
| 11 | Respiración y parpadeo en reposo | `look-interval.js`, `home-core.js`, `home.js` | Portable directo | pendiente | 1 | Acción idle en `CapriScene`. |
| 12 | Dormir y despertar (visual) | `sleep.js`, `Sleep.kt` | Portable directo | en curso (contrato) | 1 | Estado `asleep` en `CharacterEngine`. No detecta pantalla apagada en segundo plano. |
| 13 | Armario y trajes | `closet.js`, `closet.html`, `ClosetActivity.kt`, `wardrobe-catalog.mjs` | Portable directo | pendiente | 1 | `ClosetView` sobre `catalog.json` y `wardrobe/outfit-*.png`. |
| 14 | Vestido automático | `autodress.js` | Portable directo | pendiente | 2 | Reglas (hora, clima) en CapriCore cuando existan. |
| 15 | Skins (paquetes de aspecto) | `Skins.kt`, `skin-audit/`, `tools/skin-audit` | Portable con adaptación | pendiente | 3 | Importar solo paquetes validados (zip con SHA-256 y sin rutas peligrosas). |
| 16 | Tienda de skins | `store.js`, `Store.kt` | Alternativa iOS | pendiente | 3 | Catálogo estático o fuente de skins; sin compras integradas. |
| 17 | Idiomas de la interfaz y frases | `Lang.kt`, README | Portable directo | pendiente | 1 | Cadenas en español para la primera versión; el resto de idiomas queda para después. |
| 18 | Menú contextual (mantener pulsado) | `menu.js`, `Ui.kt` | Portable directo | pendiente | 1 | `contextMenu` de SwiftUI. |
| 19 | Tour de bienvenida | `Tour.kt`, `tour.json`, `tour-voz.json` | Portable directo | pendiente | 1 | Vistas SwiftUI; el texto se revisa en Fase 0. |
| 20 | Onboarding y permisos guiados | `OnboardingActivity.kt` (`Permissions`) | Portable con adaptación | pendiente | 1 | Pedir micrófono y notificaciones en el momento de uso, con UI nativa. Sin permisos de overlay ni de uso de apps. |
| 21 | Ajustes de la app | `CapriSettings.kt`, `setup.js`, `phone-tweaks.js` | Alternativa iOS | en curso (contrato) | 1 | `SettingsStore` y pantalla Ajustes de la app; no se tocan ajustes del sistema. |
| 22 | Perfil (foto/icono; exportar e importar) | `Profile.kt` | Portable directo | pendiente | 2 | `PhotosPicker`; exportación en JSON. |
| 23 | Sonidos de la app | README («sonidos»), `Lang.kt` | Portable directo | pendiente | 1 | `AVAudioPlayer`. |
| 24 | Fuentes (Chakra Petch, JetBrains Mono, OFL) | README, `assets/` | Portable directo | pendiente | 1 | Registrar en el bundle; licencia OFL conservada. |
| 25 | Pantalla principal y pestañas | `MainActivity.kt` (4 069 líneas), `Ui.kt` | Portable con adaptación | pendiente | 1 | Se reconstruye en SwiftUI (`RootView`: Inicio, Chat, Trajes, Ajustes). No se traduce pantalla a pantalla. |
| 26 | Páginas internas y visor | `PageActivity.kt` | Portable directo | pendiente | 2 | Vista SwiftUI o `WKWebView` según el contenido. |
| 27 | Puente JS ↔ Kotlin (WebView) | `HostBridge.kt`, `native.js`, `host.js` | Portable con adaptación | pendiente | 1 | No hay WebView en iOS. Se sustituye por protocolos Swift tipados. |
| 28 | Petición de red nativa (sin CORS) | `NativeFetch.kt`, `fetch.js` | Portable directo | pendiente | 2 | `URLSession`. |
| 29 | Vínculo y relación con el usuario | README («vínculo»), `moods.js` | Portable directo | pendiente | 2 | Modelo en CapriCore; sin datos de prueba inventados. |

## B. Voz, micrófono y reconocimiento

| # | Función | Origen Android (archivos) | Clasificación | Estado | Fase | Nota iOS |
|---|---|---|---|---|---|---|
| 30 | Paquetes de voz verificados (zip + `manifest.json` + clips Ogg Opus) | `CapriVoice.kt`, `voicelines.js`, `chatvoice.js`, `voz/` | Portable con adaptación | en curso (contrato) | 2 | `VoicePackManager` + `VoiceClipLibrary`. Reproducir Ogg Opus exige decodificador (`AudioClipDecoder`) aún no elegido. |
| 31 | Selección de clip sin repetir y con cooldown | `CapriVoice.kt`, `voicelines.js` | Portable directo | en curso (contrato) | 2 | `VoicePicker` en CapriCore. |
| 32 | Prueba automática de voz | `VoiceSelfTest.kt` | Portable con adaptación | pendiente | 5 | Solo cuenta si se ejecuta en dispositivo real; sin resultados simulados. |
| 33 | Motor de voz neuronal local (modelos, RAM, caché) | `CapriNeural.kt`, `Neuro.kt`, `neuro.js`, `neuro-page.js`, `neuro.html` | Alternativa iOS | pendiente | 3 | No se reproduce el motor tal cual. Evaluar CoreML o sherpa-onnx; requisitos de memoria por dispositivo, sin medir. |
| 34 | Voz de proveedor externo (TTS con clave) | `FishVoice.kt`, `Store.kt` (claves) | Portable con adaptación | pendiente | 2 | Cliente HTTP; claves en Keychain. |
| 35 | Voz en tiempo real (WebSocket) | `GptLive.kt` | Portable con adaptación | pendiente | 2 | `URLSessionWebSocketTask` + `AVAudioEngine`; solo con la app en primer plano. |
| 36 | Rutas de audio (auriculares, Bluetooth) | `AudioRoutes.kt` | Portable con adaptación | pendiente | 2 | `AVAudioSession` y rutas de salida. |
| 37 | Anti-eco del micrófono (no escuchar su propia voz) | `MicGuard.kt`, `VoiceAudioGuard.kt`, `ConversationEcho.kt`, `RecognitionGate.kt`, `VoiceSpace.kt` | Portable con adaptación | pendiente | 2 | Lógica pura en CapriCore; el aislamiento de voz de `AVAudioSession` se verifica en dispositivo. |
| 38 | Reconocimiento de voz (dictado en primer plano) | `Ears.kt`, `SpeechText.kt` | Portable con adaptación | en curso (contrato) | 2 | `SpeechRecognizing`; implementación inicial `AppleSpeechRecognizer` (on-device si el sistema lo permite). |
| 39 | Escucha continua o pasiva | `Ears.kt` (`passiveHeard`, `restartPassive`, `hush`) | No soportada por iOS | pendiente | 2 | Sin escucha en segundo plano. Solo mientras la app está activa y con consentimiento explícito. |
| 40 | Palabra de activación («Capri») | `WakeWord.kt` (`verbs`, `spotted`) | Alternativa iOS | pendiente | 3 | Botón, Siri o frase de atajo mediante App Intents. Sin detección continua. |
| 41 | Reconocimiento en la nube | `CloudEar.kt` | Alternativa iOS | pendiente | 2 | Solo con proveedor elegido y aviso antes de enviar audio. |
| 42 | Identificación de la voz del usuario | `VoiceId.kt` | Portable con adaptación | pendiente | 3 | Embeddings locales; almacenamiento cifrado; uso sujeto a consentimiento. |
| 43 | Escucha de la «segunda opinión» por voz | `SecondOpinion.kt` | Portable con adaptación | pendiente | 2 | Reutiliza `SpeechRecognizing` y `ChatProvider`. |
| 44 | Entrada de voz del asistente de Ears V2 | `docs/ears-v2/` (documentación) | Portable con adaptación | pendiente | 2 | Sigue el diseño de «Capri Ears V2»; tests equivalentes en `swift test` cuando existan. |

## C. Chat, IA, memoria y contenido

| # | Función | Origen Android (archivos) | Clasificación | Estado | Fase | Nota iOS |
|---|---|---|---|---|---|---|
| 45 | Chat con la IA (streaming SSE) | `ChatTab.kt`, `AppChat.kt`, `chatlog.js`, `appchat.js` | Portable directo | en curso (contrato) | 2 | `ChatProvider` y `OpenAICompatibleProvider`; cancelación por `Task.cancel`. |
| 46 | Proveedores de IA (Groq, Gemini, Ollama por HTTPS, URL propia) | `Account.kt`, `Vendor.kt`, README | Portable con adaptación | en curso (contrato) | 2 | `ProviderConfig` con URL base configurable; claves en Keychain. |
| 47 | Historial de chat | `ChatLog.kt`, `chatlog.html` | Portable directo | en curso (contrato) | 2 | `ChatHistory` en JSON. |
| 48 | Hilos de conversación | `Threads.kt` | Portable directo | pendiente | 2 | Modelo en CapriCore. |
| 49 | Memoria de la IA | `Store.kt` (`memory`), `memory.js` | Portable con adaptación | pendiente | 2 | Almacenamiento cifrado con CryptoKit; clave en Keychain. |
| 50 | Configuración cifrada de la app | `Store.kt` (`seal`, `open`) | Portable con adaptación | pendiente | 2 | CryptoKit (AES-GCM) con la clave en Keychain. |
| 51 | Traducción | `translate.js` | Portable directo | pendiente | 2 | Servicio configurable. |
| 52 | Noticias | `news.js` | Portable directo | pendiente | 2 | Fuentes RSS o API; sin datos de ejemplo. |
| 53 | Clima | `weather.js` | Portable con adaptación | pendiente | 2 | Ubicación con permiso de CoreLocation. |
| 54 | Notas | `notes.js` | Portable directo | pendiente | 2 | Almacenamiento local. |
| 55 | Chequeo diario y modo ausente | `checkin.js`, `away.js`, `quick.js` | Portable directo | pendiente | 2 | Lógica en CapriCore. |
| 56 | Cumpleaños, bodas y fechas especiales | `birthday.js`, `wedding.js`, `XmasView.kt` | Portable directo | pendiente | 2 | Contenido local. |
| 57 | Reacciones, guiños y láser | `react.js`, `wink.js`, `laser.js` | Portable directo | pendiente | 2 | `SKAction` en la escena. |
| 58 | Juegos dentro de Capri | `games.js`, `games.html` | Portable directo | pendiente | 2 | Juegos propios dentro de la app. |
| 59 | Informe de misión (compartir) | `Report.kt`, `share.js` | Portable con adaptación | pendiente | 2 | `ImageRenderer` y `ShareLink`. Revisar qué datos envía antes de implementar. |
| 60 | Envío de reporte de errores | `Report.kt` | Portable con adaptación | pendiente | 5 | Solo con consentimiento explícito. |
| 61 | Recordatorios y agenda (clases, eventos) | `Agenda.kt`, `agenda.js` | Portable con adaptación | pendiente | 2 | Notificaciones locales de `UNUserNotificationCenter`; la hora exacta no está garantizada. |
| 62 | Calendario del dispositivo | `Agenda.kt` (`calendarAllowed`, permiso `READ_CALENDAR`) | Portable con adaptación | pendiente | 3 | EventKit con permiso explícito. |
| 63 | Alarma y despertador | `Sleep.kt` (`SET_ALARM`, alarmas exactas), `sleep.js` | Alternativa iOS | pendiente | 2 | Notificación local. No hay alarma exacta de terceros sin verificar la API vigente. |
| 64 | Contactos y marcar con un toque | `Contacts.kt` | Portable con adaptación | pendiente | 3 | `CNContactStore` con permiso; marcar con `tel:`. |
| 65 | Control de llamadas y telefonía | `call-core.js`, `phone-lines.js`, `phone-care.js` | No soportada por iOS | pendiente | 3 | Sin acceso a llamadas de terceros fuera de CallKit. |

## D. Música y medios

| # | Función | Origen Android (archivos) | Clasificación | Estado | Fase | Nota iOS |
|---|---|---|---|---|---|---|
| 66 | Biblioteca de música local | `MusicLibrary.kt`, `MusicTab.kt`, `music.html` | Portable con adaptación | pendiente | 3 | Importar con el selector de documentos; no se leen las descargas del sistema. |
| 67 | Cola de reproducción | `MusicQueue.kt` | Portable directo | pendiente | 3 | Modelo en CapriCore. |
| 68 | Reproductor con ⏮ ⏯ ⏭ | `MusicService.kt`, `music-player.js`, `music-screen.js` | Portable con adaptación | pendiente | 3 | Seguir sonando con la app en segundo plano exige el modo de audio en `UIBackgroundModes`, que hoy ARCHITECTURE.md deja vacío. Decisión pendiente. |
| 69 | Tarjeta «sonando ahora» y controles del sistema | `CapriNotifications.kt` (media), `MusicService.kt` | Alternativa iOS | pendiente | 3 | `MPNowPlayingInfoCenter` y `MPRemoteCommandCenter`, solo con reproducción propia. |
| 70 | Spotify (conectar, buscar, reproducir) | `Spotify.kt`, `music-link.js` | Portable con adaptación | pendiente | 3 | Web API con PKCE y `ASWebAuthenticationSession`. Requiere app de desarrollador de Spotify del usuario. |
| 71 | TIDAL y Deezer (búsqueda desde su web) | `music.html`, `music-link.js`, README | Alternativa iOS | pendiente | 3 | Abrir sus páginas; sin integración por API. |
| 72 | Controlar la música de otras apps | `CapriNotifications.kt` (`controlMusicService`, sesiones ajenas) | No soportada por iOS | pendiente | 3 | iOS no expone las sesiones de reproducción de otras apps. |

## E. Integraciones con el sistema

| # | Función | Origen Android (archivos) | Clasificación | Estado | Fase | Nota iOS |
|---|---|---|---|---|---|---|
| 73 | Overlay flotante sobre otras apps | `Overlay.kt`, `CapriService.kt`, `SYSTEM_ALERT_WINDOW` | No soportada por iOS | pendiente | 3 | Sin ventana global. Ver [APPLE_LIMITATIONS.md](APPLE_LIMITATIONS.md). |
| 74 | Asomarse por el borde de la pantalla | `PeekService.kt`, `peek` | No soportada por iOS | pendiente | 3 | Requiere accesibilidad sobre otras apps. |
| 75 | Control de otras apps (tocar, escribir, desplazar) | `ControlService.kt` | No soportada por iOS | pendiente | 3 | Sin equivalente de `AccessibilityService`. |
| 76 | Lectura de notificaciones ajenas y respuesta | `CapriNotifications.kt`, `NoticePolicy.kt` | No soportada por iOS | pendiente | 3 | Sin escucha de notificaciones de terceros. |
| 77 | Guiños en el panel de notificaciones | `CapriNotifications.kt`, `react.js` | No soportada por iOS | pendiente | 3 | Solo se pueden personalizar las notificaciones propias (adjuntos). |
| 78 | Estado en vivo (barra, chip) | `LiveBar.kt`, `Hud.kt` | Alternativa iOS | pendiente | 3 | Live Activities de ActivityKit, que requieren extensión de widgets. |
| 79 | Servicio en primer plano que mantiene viva a Capri | `CapriService.kt` | No soportada por iOS | pendiente | 3 | Sin procesos persistentes en segundo plano. |
| 80 | Arranque automático al reiniciar | `BootReceiver.kt`, `UpdateJob.kt` | No soportada por iOS | pendiente | 3 | Sin autoarranque. |
| 81 | Widgets de pantalla de inicio (cara y día) | `CapriWidget.kt`, `MoreWidgets.kt` | Alternativa iOS | pendiente | 3 | WidgetKit con extensión; la variante Sideload no la incluye (consume App IDs). |
| 82 | Botón de control rápido | `CapriTile.kt` | Alternativa iOS | pendiente | 3 | Controles de Centro de control con App Intents, con extensión. |
| 83 | Acciones y atajos (lanzar acciones de Capri) | `Actions.kt` | Alternativa iOS | pendiente | 3 | App Intents y Atajos. |
| 84 | Abrir otras apps | `Actions.kt` | Alternativa iOS | pendiente | 3 | Esquemas de URL declarados en `LSApplicationQueriesSchemes` (lista fija). |
| 85 | Compartir hacia Capri (hoja de compartir) | `ShareActivity.kt`, `share.js` | Alternativa iOS | pendiente | 3 | Selector de documentos o `PhotosPicker`; una extensión de compartir no entra en la variante Sideload. |
| 86 | Escáner de archivos (hash, comprobación) | `Scanner.kt` (`scanFile`, `sha256`, `lookup`) | Portable con adaptación | pendiente | 3 | CryptoKit para SHA-256; consulta externa solo con consentimiento. |
| 87 | Escáner de apps instaladas | `Scanner.kt` (`scanApps`), `PACKAGE_USAGE_STATS` | No soportada por iOS | pendiente | 3 | iOS no lista las apps instaladas. |
| 88 | Vigilancia de juegos y de apps de banca | `GameWatch.kt` | No soportada por iOS | pendiente | 3 | No hay detección de la app en primer plano ajena. |
| 89 | Cámara y «mirada» (fotos para la IA) | `Eyes.kt`, `look-interval.js`, `LookActivity` | Alternativa iOS | pendiente | 3 | Cámara en primer plano con `AVCapturePhoto` o `PhotosPicker`. |
| 90 | Captura de la pantalla del teléfono | `Eyes.kt` (`snap`), `CastScreen.kt` (MediaProjection), `stream.js` | No soportada por iOS | pendiente | 3 | ReplayKit exige extensión de transmisión; fuera de alcance. |
| 91 | Transmitir a otra pantalla (cast) | `CastActivity.kt`, `CastScreen.kt`, `cast.js`, `cast.html` | No soportada por iOS | pendiente | 3 | Sin equivalente en la variante Sideload. |
| 92 | Modo escritorio (DeX) | `Overlay.kt` (`desktop`, `dex`) | No soportada por iOS | pendiente | 3 | Sin equivalente. |
| 93 | Domótica (Home Assistant por HTTPS en red local) | `HomeAssistant.kt` | Portable con adaptación | pendiente | 3 | `URLSession`; permiso de red local, a comprobar en dispositivo; token en Keychain. |
| 94 | Hooks de Claude Code, Codex y Antigravity (servidor local e instalador) | `HookServer.kt`, `assets/android/hooks/` | No soportada por iOS | pendiente | 3 | iOS no instala hooks ni ejecuta terminal. Alternativa posible: recibir eventos por red desde un equipo; no implementada. |
| 95 | Emparejamiento con Termux | `HookServer.kt` (`consumePairing`, `installCommand`), permiso `RUN_COMMAND` | No soportada por iOS | pendiente | 3 | Sin Termux en iOS. |
| 96 | Flotar y caer dentro de la pantalla de Capri | `Overlay.kt` (`drop`, `forward`), README | Portable con adaptación | pendiente | 1 | Solo dentro de la pantalla de Capri. |

## F. Actualización, distribución, diagnóstico y beta

| # | Función | Origen Android (archivos) | Clasificación | Estado | Fase | Nota iOS |
|---|---|---|---|---|---|---|
| 97 | Actualización automática (descarga e instalación de APK) | `Updater.kt`, `UpdateJob.kt`, `ApkProvider.kt`, `DownloadNote.kt` | Alternativa iOS | pendiente | 4 | Fuente de SideStore (`source.json`) y aviso de versión nueva. Instalar lo hace SideStore. |
| 98 | Canal beta con código de acceso | `Beta.kt` | Portable con adaptación | pendiente | 5 | Derivación de clave con PBKDF2 (CryptoKit o CommonCrypto). Ningún secreto dentro del IPA. |
| 99 | Diagnóstico y registro local | `Diag.kt`, `Perf.kt` | Portable directo | pendiente | 1 | `os.Logger` y archivo local; no se envía nada. |
| 100 | Estadísticas de uso | `Stats.kt` | Portable con adaptación | pendiente | 5 | Diseño previsto: solo con activación voluntaria. Hay que confirmar en `Stats.kt` qué envía y su valor por defecto. |
| 101 | Herramienta de auditoría de skins y de recursos | `tools/skin-audit`, `tools/oklch.mjs`, `tools/wardrobe-catalog.mjs` | Portable directo | pendiente | 0 | Se ejecuta en CI o en el equipo, no en la app. |

## G. Módulos JS sin fila propia (pendiente de clasificar en Fase 0)

Estos módulos de `app/src/main/assets/android/` no tienen todavía una fila propia. Se clasificarán antes de cerrar la Fase 0,
leyendo su código: `asks.js`, `coach.js`, `community.js`, `reading.js`, `listen.js`, `hearing.js`, `float.js`,
`circle.html`, `cjs.js`, `clock-core.js`, `compat.js`, `control.js`, `scroll-cue.js`, `saver.js`, `stream-link.js`,
`twin.js`, `turn.js`, `motion-page.js`, `setup.js` y `upstream.json`.

## Cobertura de archivos Kotlin

Cada archivo de `app/src/main/java/…/capri/` aparece en al menos una fila (83 archivos):
Account (46), Actions (83, 84), Agenda (61, 62), ApkProvider (97), AppChat (45), AudioRoutes (36), Beta (98),
BootReceiver (80), CapriNeural (33), CapriNotifications (69, 76, 77, 72), CapriService (73, 79), CapriSettings (21),
CapriTile (82), CapriVoice (30, 31), CapriWidget (81), CastActivity (91), CastScreen (90, 91), ChatLog (47), ChatTab (45),
ClosetActivity (13), CloudEar (41), Contacts (64), ControlService (75), ConversationEcho (37), Diag (99), DownloadNote (97),
Ears (38, 39), Eyes (89, 90), FishVoice (34), GameWatch (88), GptLive (35), HomeAssistant (93), HookServer (94, 95),
HostBridge (27), Hud (78), Lang (17), LiveBar (78), MainActivity (25), MicGuard (37), MoreWidgets (81), MusicLibrary (66),
MusicQueue (67), MusicService (68, 69), MusicTab (66), NativeFetch (28), Neuro (33), NoticePolicy (76), OnboardingActivity (20),
Overlay (5, 73, 96), PageActivity (26), PeekService (74), Perf (8, 99), Profile (22), RecognitionGate (37), Report (59, 60),
Scanner (86, 87), SecondOpinion (43), Shake (6), ShareActivity (85), Skins (15), Sleep (12, 63), SpeechText (38), Spotify (70),
Stats (100), Store (16, 49, 50), Threads (48), Tour (19), Ui (18), UpdateJob (80, 97), Updater (97), Vendor (46), VoiceAudioGuard (37),
VoiceId (42), VoiceSelfTest (32), VoiceSpace (37), WakeWord (40), XmasView (56).

## Resumen

| Clasificación | Filas |
|---|---|
| Portable directo | 34 |
| Portable con adaptación | 34 |
| Alternativa iOS | 16 |
| No soportada por iOS | 17 |
| **Total** | **101** |

Estado: 11 filas en curso (contrato), 90 pendientes. Ninguna fila está comprobada en un iPhone o iPad.
Los recuentos se obtienen contando las filas de las tablas A a F; hay que regenerarlos si cambia la tabla.
