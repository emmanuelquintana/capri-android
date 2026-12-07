# Hoja de ruta: Capri para iPhone y iPad

Estado actual: **Fase 0 en curso.** En el árbol de trabajo (sin commit) hay código del paquete `ios/CapriCore/` con sus
pruebas, los workflows de CI de iOS y `scripts/ios/`. Nada de eso se ha ejecutado para esta documentación. No hay app
(`ios/Capri/`, `ios/project.yml`) ni IPA compilado. Ninguna fase posterior se da por iniciada hasta cerrar la anterior.

Regla común a todas las fases: lo que no se haya **ejecutado** en la fecha indicada se marca como pendiente.
«Compilación generada» (el IPA sale de CI) y «instalación comprobada en iPhone o iPad» (la app se ha instalado con
SideStore y se ha abierto en un dispositivo real) son cosas distintas, y el documento las distingue siempre.

## Fase 0 — Auditoría

**Objetivo:** tener claro qué hace Capri en Android, qué se puede llevar a iOS y qué no, antes de escribir la app.

Entregables:
- [FEATURE_PARITY.md](FEATURE_PARITY.md) con todas las funciones clasificadas y referenciadas a su código.
- [APPLE_LIMITATIONS.md](APPLE_LIMITATIONS.md), con las restricciones de iOS que afectan al diseño.
- [ARCHITECTURE.md](ARCHITECTURE.md) como contrato de módulos (no se modifica en esta fase).
- Documentos de compilación, pruebas, distribución y seguridad: [BUILD.md](BUILD.md), [TESTING.md](TESTING.md),
  [RELEASE.md](RELEASE.md), [SECURITY.md](SECURITY.md), [SIDESTORE.md](SIDESTORE.md), [XTOOL.md](XTOOL.md),
  [SIDELOAD_INSTALLATION.md](SIDELOAD_INSTALLATION.md).

**Criterios de salida:**
1. Cada archivo `.kt` de la app Android aparece en al menos una fila de la matriz (la cobertura está en FEATURE_PARITY.md).
2. Los módulos JS listados en la sección G de la matriz tienen clasificación propia.
3. Las fuentes de terceros (SideStore, AltStore, xtool, Apple) citadas tienen URL y fecha de consulta.
4. Hay decisión registrada sobre el modo de audio en segundo plano (`UIBackgroundModes`), que hoy condiciona la reproducción de música.

## Fase 1 — Primera app funcional

**Objetivo:** una app SwiftUI + SpriteKit que se compila, arranca y muestra a Capri con sus animaciones, toques,
armario básico, ajustes y chat sin IA real.

Alcance (filas de la matriz con fase 1): personaje y animaciones, caricias, lanzar y atrapar dentro de la app, sacudir,
giro, modos de rendimiento, intro, armario, idiomas, menú contextual, tour, onboarding, ajustes, pantalla principal y
diagnóstico local.

**Criterios de salida:**
1. `swift test` pasa en `ios/CapriCore/` (en macOS y en Linux) con pruebas reales para `AnimCatalog`, `Sha256Hex`,
   `VoiceClipLibrary`, `VoicePicker` y `CharacterEngine`.
2. `xcodegen generate` y `xcodebuild` para simulador terminan sin errores en macOS (ejecución comprobada en CI o en un Mac).
3. Estado registrado en [TESTING.md](TESTING.md): cada prueba marcada como ejecutada o pendiente, con fecha.
4. Al menos una instalación en iPhone o iPad real, con el resultado anotado (qué se ve, qué falla). Hasta entonces la
   app se describe como **compilación generada, no probada en dispositivo**.

## Fase 2 — Compañera inteligente

**Objetivo:** chat con una IA compatible con OpenAI, memoria, voz, reconocimiento de voz en primer plano y recordatorios.

Alcance: chat con streaming, proveedores configurables, historial, memoria cifrada, paquetes de voz verificados,
reconocimiento de voz con consentimiento, anti-eco, agenda con notificaciones locales, clima, noticias, traducción.

**Criterios de salida:**
1. `OpenAICompatibleProvider` tiene pruebas con respuestas grabadas (sin red en CI) y pruebas de cancelación y reintento acotado.
2. Las claves de API se guardan en Keychain; una búsqueda en el IPA y en el repositorio no encuentra ninguna clave.
3. El micrófono solo se activa tras consentimiento explícito; la prueba en dispositivo de ese flujo está anotada.
4. Decisión registrada sobre el decodificador Ogg Opus (`AudioClipDecoder`), con prueba de reproducción en dispositivo.

## Fase 3 — Integraciones iOS

**Objetivo:** cubrir con mecanismos de iOS lo que Android hace con permisos amplios, sin fingir funciones que iOS no permite.

Alcance: App Intents y Atajos, widgets y Live Activities (solo en la variante con extensiones), música local y
Spotify, calendario y contactos con permiso, Home Assistant, cámara en primer plano, importación de skins, motor de voz
neuronal evaluado (no necesariamente reproducido tal cual).

**Criterios de salida:**
1. Cada integración tiene su fila en FEATURE_PARITY.md con estado «comprobada en dispositivo» solo tras la prueba.
2. Las funciones clasificadas como **No soportada por iOS** aparecen en [APPLE_LIMITATIONS.md](APPLE_LIMITATIONS.md) con su alternativa, si la hay.
3. La variante `Store` (con extensiones) se describe como no publicada, y su consumo de App IDs queda documentado.
4. Se revisa el consumo de App IDs de cada integración frente al límite de SideStore (ver [SIDESTORE.md](SIDESTORE.md)).

## Fase 4 — Distribución

**Objetivo:** publicar un IPA firmable y un catálogo de SideStore sin inventar URLs ni tamaños.

Alcance: workflow `ios-release.yml` (solo `workflow_dispatch`) que crea un **borrador** de GitHub Release, fichero
`distribution/ios/source.json` generado desde el IPA real, y validación del IPA con `scripts/ios/validate_ipa.py`.

**Criterios de salida:**
1. El borrador de release contiene el IPA, su `.sha256` y su etiqueta `ios-vX.Y.Z-alpha.N`.
2. `source.json` tiene tamaño, SHA-256, URL del asset y fecha leídos del IPA real; no hay valores escritos a mano.
3. Una instalación desde la fuente de SideStore se ha probado en un dispositivo, o queda anotado como pendiente.
4. El IPA y el repositorio no contienen secretos (ver [SECURITY.md](SECURITY.md)).

## Fase 5 — Beta

**Objetivo:** usuarios reales prueban la app en sus dispositivos y reportan fallos con un canal definido.

Alcance: canal beta (código de acceso), informe de errores con consentimiento, estadísticas voluntarias, prueba de voz
en dispositivo (`VoiceSelfTest` equivalente), ajuste de rendimiento con datos reales.

**Criterios de salida:**
1. Al menos un ciclo de beta documentado con versiones `alpha` publicadas como borrador y revisadas.
2. Registro de los fallos encontrados en dispositivos reales, con modelo, versión de iOS/iPadOS y pasos para reproducir.
3. Auditoría de seguridad profunda hecha solo si hay un cambio MAJOR (ver [SECURITY.md](SECURITY.md)).
4. Ninguna métrica se publica sin medirse; las cifras de rendimiento se citan con su dispositivo y su fecha.
