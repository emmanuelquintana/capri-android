# Pruebas de Capri para iOS/iPadOS

**Estado de todas las pruebas: pendiente.** Este documento no registra ningún resultado. Se rellena solo con lo que se
ejecute, con fecha, comando, plataforma y resultado literal. No se marca nada como «pasa» por suposición.

Tres niveles, según dónde se ejecutan:

| Nivel | Dónde corre | Qué prueba | Estado |
|---|---|---|---|
| 1. Paquete `CapriCore` | Linux, macOS, WSL (`swift test`) | Lógica pura: catálogos, verificación SHA-256, paquetes de voz, selección de clips, motor de personaje, proveedor de chat con respuestas grabadas | Pendiente de ejecución; hay pruebas sin commit en `ios/CapriCore/Tests/CapriCoreTests/` |
| 2. App en simulador | macOS con Xcode (`xcodebuild test`) | Arranque, navegación entre pestañas, ajustes, armario, escena SpriteKit sin dispositivo | Pendiente; no existe `ios/Capri/` |
| 3. App en dispositivo | iPhone o iPad real, instalada con SideStore | Micrófono, audio, háptica, rendimiento, renovación de 7 días, comportamiento al pasar a segundo plano | Pendiente; no hay IPA instalable |

Las pruebas de nivel 3 son las únicas que permiten decir «funciona en iPhone». Las de niveles 1 y 2 demuestran la lógica y
la compilación, no el comportamiento en dispositivo.

## Nivel 1: `swift test` en `ios/CapriCore`

Se ejecuta en Linux, WSL y macOS. En `ios/CapriCore/Tests/CapriCoreTests/` hay archivos de prueba (sin commit) para
`AnimCatalog`, SHA-256, bibliotecas y paquetes de voz, selector de voz, `CharacterEngine`, ajustes, almacén de secretos,
proveedor de chat e historial. **Ninguno se ha ejecutado para este documento.** Pruebas previstas (ver ARCHITECTURE.md):

| Prueba | Qué comprueba | Estado |
|---|---|---|
| `AnimCatalog` | Lee `anims.json`; la clave es el nombre; `frameRect(index:)` da el rectángulo de la tira horizontal | pendiente |
| `Sha256Hex` | Hash de bytes conocidos y de un archivo; coincide con los vectores de referencia del estándar | pendiente |
| `VoiceClipLibrary` | Rechaza `schemaVersion` distinto de 1, ids duplicados, SHA-256 duplicados, `bytes` fuera de límite y rutas con `..` | pendiente |
| `VoicePackManager` | Instala un zip válido; rechaza zip con `..`, ruta absoluta, enlace simbólico y archivo fuera del manifest; no deja restos si falla | pendiente |
| `VoicePicker` | No repite el último clip de un evento; respeta el cooldown con un reloj inyectado | pendiente |
| `CharacterEngine` | Mapa evento→animación; vuelta a idle tras una animación no cíclica; sueño de noche tras inactividad | pendiente |
| `SettingsStore` | Guardar y cargar con un `UserDefaults` de prueba | pendiente |
| `OpenAICompatibleProvider` | Streaming SSE con respuesta grabada; `[DONE]`; cancelación; reintento acotado solo en 429/5xx | pendiente |
| `ChatHistory` | Añadir, leer y borrar en JSON | pendiente |
| `RecognitionGate` y `ConversationEcho` | Lógica anti-eco pura | pendiente |

Ninguna prueba usa red real. Las respuestas del proveedor de IA se graban en el repositorio como fixtures pequeños, sin claves.

**Comando previsto:**

```sh
swift test --package-path ios/CapriCore
```

## Nivel 2: simulador en macOS

Requiere Xcode, XcodeGen y el proyecto generado (ver [BUILD.md](BUILD.md)). Pruebas previstas (`CapriTests`, `CapriUITests`):

| Prueba | Estado |
|---|---|
| La app arranca en el simulador de iPhone y de iPad sin errores de consola | pendiente |
| Las cuatro pestañas (Inicio, Chat, Trajes, Ajustes) se abren | pendiente |
| El toque sobre el personaje dispara la animación `pet` | pendiente |
| El modo bajo consumo reduce el FPS de la escena (valor a medir) | pendiente |
| Ajustes: idioma, voz, IA y micrófono guardan correctamente | pendiente |

**Comando previsto:**

```sh
xcodebuild -scheme Capri -destination 'platform=iOS Simulator,name=<modelo>' test   # pendiente
```

El simulador no reproduce con fidelidad el micrófono, la sesión de audio con auriculares ni el consumo de batería.

## Nivel 3: dispositivo físico

Requiere iPhone o iPad real, cuenta Apple gratuita y SideStore ([SIDELOAD_INSTALLATION.md](SIDELOAD_INSTALLATION.md)).
Pruebas previstas:

| Prueba | Resultado |
|---|---|
| Instalación con SideStore desde la fuente de Capri | pendiente |
| Arranque y primer uso sin permisos al abrir | pendiente |
| Micrófono tras consentimiento; reconocimiento de voz en español | pendiente |
| Reproducción de un paquete de voz (Ogg Opus) | pendiente |
| Háptica al tocar al personaje | pendiente |
| Rendimiento de la escena: FPS y temperatura en un modelo concreto | pendiente (no medido) |
| Renovación a los 7 días con LocalDevVPN y Wi-Fi | pendiente |
| Comportamiento al pasar la app a segundo plano y al volver | pendiente |
| Permiso de red local para Home Assistant | pendiente (fase 3) |

Cada prueba de este nivel debe anotarse con: modelo de dispositivo, versión de iOS/iPadOS, versión de la app
(`CFBundleShortVersionString` y `CFBundleVersion`), fecha y qué se vio. Si falla, se anota el fallo tal cual.

## Registro de ejecuciones

| Fecha | Nivel | Plataforma | Comando o procedimiento | Resultado literal | Responsable |
|---|---|---|---|---|---|
| — | — | — | — | Ninguna ejecución registrada | — |

## Qué no se debe afirmar

- «Funciona en iPhone» sin una fila de nivel 3 con resultado.
- Cifras de rendimiento, de batería o de tamaño de memoria sin medirlas en un dispositivo concreto.
- Que una prueba pasa si no se ha ejecutado.
