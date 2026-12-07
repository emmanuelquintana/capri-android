# Capri para iPhone y iPad — arquitectura y contrato de módulos

Rama de trabajo: `claude/project-thread-9rtfpl` (sale de `next`). No se mezcla con `main`/`next` ni toca Android/PC.
Todo texto de cara al usuario en español. Capri es app propia: nunca se llama «port».

## Decisiones (y alternativas descartadas)
- **Swift + SwiftUI + SpriteKit**, iOS 17+. Sin WebView, sin React Native.
  - El personaje en Android es un shader WebGL sobre `capri-full.png`. En iOS la Fase 1 usa SpriteKit con las hojas de animación reales (`anims/*.png`, tira horizontal de `n` cuadros de `w`×`h`, ver `anims.json`) y la silueta estática `capri-full.png` / trajes `wardrobe/outfit-*.png` con inclinación/respiración por `SKAction`. Fase 3: portar el shader a Metal (`.metal`) si el rendimiento y el parecido lo justifican.
- **XcodeGen** (`ios/project.yml`) en vez de un `.xcodeproj` escrito a mano: el proyecto se genera en CI (macOS) y en el Mac del usuario con `xcodegen generate`.
- **Recursos compartidos sin duplicar**: el proyecto referencia `app/src/main/assets/capri/assets/capri/**` como carpeta de recursos (folder reference). Nunca se copian PNG al directorio `ios/`.
- **Lógica en `CapriCore`** (Swift Package puro, Foundation + CryptoKit/swift-crypto + ZIPFoundation): compila y se prueba también en Linux (`swift test`). Todo lo que necesita UIKit/AVFoundation/Speech vive en el target `Capri`.
- **Voz**: mismos paquetes V8/9.x que Android (zip con `manifest.json` + clips Ogg Opus, descarga desde `CapriVoice.CHANNEL`, verificación SHA-256, solo `es-MX` y `en-US`). iOS no reproduce Ogg Opus nativamente: protocolo `AudioClipDecoder` con implementación basada en libopus/ogg vía SPM (evaluada en CI) y alternativa de conversión a PCM; no se regraban ni clonan voces.
- **Reconocimiento de voz**: protocolo `SpeechRecognizing` (parciales en streaming, fin de frase, cancelación). Implementación inicial `AppleSpeechRecognizer` (SFSpeechRecognizer on-device si está disponible); WhisperKit / sherpa-onnx quedan como implementaciones futuras (se enlazarán con el trabajo «Capri Ears V2»). Nunca micrófono sin consentimiento explícito; sin resultados simulados.
- **IA**: protocolo `ChatProvider` + cliente compatible con OpenAI (`/chat/completions`, SSE) con URL base configurable; por defecto Pollinations gratis. Claves en Keychain. Ninguna clave en el repo.
- **Dos variantes**: `Sideload` (prioridad, 0 USD, sin extensiones obligatorias, entitlements mínimos) y `Store` (futura, App Groups/extensiones; no se publica). Targets/esquemas separados en `project.yml`.

## Estructura
```
ios/
  project.yml                 XcodeGen (targets Capri, CapriWidgets[opcional], CapriTests, CapriUITests)
  CapriCore/                  Swift Package (lógica pura + pruebas)
  Capri/                      app SwiftUI + SpriteKit
  README.md
distribution/ios/source.json  catálogo SideStore/AltStore (lo genera scripts/ios/make_source.py)
scripts/ios/                  build_ipa.sh, validate_ipa.py, make_source.py, tests
.github/workflows/ios-ci.yml, ios-release.yml
docs/ios/*.md
```

## Contrato de `CapriCore` (nombres exactos; la app los usa tal cual)
Todos los tipos son `public`, `Sendable` cuando sea posible, sin dependencias de UIKit.

- `public struct AnimSpec: Codable, Equatable { name: String; n: Int; w: Int; h: Int; fps: Double; loop: Bool; kind: String }`
  `public enum AnimCatalog { static func decode(_ data: Data) throws -> [String: AnimSpec] }` — lee `anims.json` (clave = nombre; `name` se rellena con la clave). `AnimSpec.frameRect(index:) -> (x:Int,y:Int,w:Int,h:Int)` (tira horizontal).
- `public enum Sha256Hex { static func of(_ data: Data) -> String; static func ofFile(_ url: URL) throws -> String }`
- `public struct VoiceClip: Equatable { id, eventId, emotion, language, asset, bytes: Int, sha256, text: String, durationMs: Int, animationHint: String }`
- `public final class VoiceClipLibrary { init(directory: URL) throws; id, language, scope, version; clips: [VoiceClip]; func variants(eventId:) -> [VoiceClip]; func assetURL(_ clip: VoiceClip) throws -> URL /* verifica tamaño y sha256 */; func verify() throws }` — mismas reglas que `VoiceClips.kt` (`schemaVersion == 1`, `id == "capri-clips-<lang>-<scope>"`, ids únicos, sha únicos, `bytes` 1…límite, sin rutas con `..`).
- `public final class VoicePackManager { init(root: URL); func install(archive: URL, expectedSha256: String) throws -> VoiceClipLibrary; func installedPacks() -> [String]; func uninstall(id: String) throws }` — comprueba SHA del zip, extrae a carpeta temporal con ZIPFoundation, **rechaza** entradas con `..`, rutas absolutas, enlaces simbólicos y cualquier archivo que no esté en el manifest, valida y mueve atómicamente.
- `public struct VoicePack { lang, id, file, bytes, sha, clips, version }` y `public enum VoiceCatalog { static let packs: [VoicePack]; static let channel: String }` con los mismos valores de `CapriVoice.kt` (es-MX 5_085_493 bytes sha `a8a5f9eb…`, en-US 4_710_546 sha `7377e7c9…`, versión 9.2.0, channel `https://github.com/emmanuelquintana/capri-android/releases/download/capri-voz-9.2.0`).
- `public final class VoicePicker { init(cooldowns: [String: TimeInterval], now: @escaping () -> Date); func pick(from: [VoiceClip], eventId: String) -> VoiceClip? }` — respeta cooldown por evento y no repite el último clip del evento.
- `public enum CapriEvent: String { idle, pet, drag, move, anger, greeting, greetingReturn = "greeting.return", morning, goodbye, sleep, wake }`
- `public enum CapriMood: String { calm, happy, angry, sleepy, shy, surprised }`
- `public struct CharacterState: Equatable { mood: CapriMood; anim: String? ; outfit: String; asleep: Bool }`
  `public final class CharacterEngine { init(catalog: [String: AnimSpec], now: @escaping () -> Date); var state: CharacterState; func handle(_ e: CapriEvent) -> CharacterState; func tick(hour: Int) -> CharacterState }` — mapa evento→animación existente en `anims.json` (pet→`love`/`shy`, anger→`angry`, greeting→`wave`, goodbye→`bye`, sleep→`sleep`, wake→`wake`, morning→`yawn`/`stretch`, drag→`dizzy`), tras una animación no-loop vuelve a idle; de noche (hora ≥ 23 o < 6) duerme tras inactividad.
- `public struct CapriSettings: Codable, Equatable { language: String /* es|en|... */; outfit: String; voiceClips: Bool; micConsent: Bool; lowPower: Bool; provider: ProviderConfig }` + `public final class SettingsStore { init(defaults: UserDefaults); load() -> CapriSettings; save(_:) }`
- `public struct ProviderConfig: Codable, Equatable { baseURL: URL; model: String; keyName: String? }`
- `public protocol SecretStore { func get(_ name: String) throws -> String?; func set(_ name: String, _ value: String) throws; func delete(_ name: String) throws }`; `KeychainSecretStore` (`#if canImport(Security)`) y `InMemorySecretStore`.
- `public struct ChatMessage: Codable, Equatable { role: String; content: String }`; `public protocol ChatProvider { func stream(_ messages: [ChatMessage]) -> AsyncThrowingStream<String, Error> }`; `OpenAICompatibleProvider(config:, secrets:, session: URLSession)` — SSE `data: {...}` con `choices[0].delta.content`, `[DONE]`, cancelación con `Task.cancel`, reintento acotado (máx. 2) solo en 429/5xx/red.
- `public final class ChatHistory { init(fileURL: URL); append(_:), messages, clear() }` JSON en disco.
- `public protocol SpeechRecognizing: AnyObject { func start(language: String) async throws; func stop(); var events: AsyncStream<SpeechEvent> { get } }`, `public enum SpeechEvent { case partial(String), final(String), endOfSpeech, error(String) }`, más `FakeSpeechRecognizer` solo para pruebas (en el target de pruebas, no en la app).

## Contrato de la app `Capri` (SwiftUI + SpriteKit)
`CapriApp` (entrada) → `RootView` (TabView: Inicio, Chat, Trajes, Ajustes) · `HomeView` (SpriteView con `CapriScene`, toque = `pet`, arrastre = `drag`, háptica) · `CapriScene: SKScene` (carga hojas desde el bundle `capri/anims/<name>.png` en `SKTexture(rect:in:)`, caché de texturas, `kind` stand/sit/lie, respiración idle, FPS bajo en modo bajo consumo/Reduce Motion) · `AssetStore` (rutas del bundle, carga lazy) · `ChatView`+`ChatViewModel` (streaming, cancelar) · `ClosetView` (rejilla de `wardrobe/outfit-*.png` según `catalog.json`) · `SettingsView` (idioma, voz, IA con clave en Keychain, micrófono con consentimiento) · `VoiceService` (AVAudioPlayer/AVAudioEngine, prioridad e interrupciones, descarga de paquetes con URLSession, `AudioClipDecoder`) · `AppleSpeechRecognizer` · `Haptics`.
Info.plist: `NSMicrophoneUsageDescription` y `NSSpeechRecognitionUsageDescription` en español, `UIBackgroundModes` vacío, sin entitlements salvo los mínimos. `PrivacyInfo.xcprivacy` (UserDefaults CA92.1).

## Compilación y distribución
- `ios-ci.yml` (macOS, solo si cambian `ios/**`, `scripts/ios/**`, recursos compartidos de `app/src/main/assets/capri/assets/**` o el propio workflow): `swift test` de CapriCore, `xcodegen generate`, `xcodebuild` simulador + pruebas, `xcodebuild archive` sin firma `CODE_SIGNING_ALLOWED=NO`, empaqueta `Payload/Capri.app` → `Capri-iOS-Sideload.ipa` + `.sha256`, `scripts/ios/validate_ipa.py`, sube artefactos.
- `ios-release.yml` (solo `workflow_dispatch`): reconstruye, crea **borrador** de GitHub Release con etiqueta `ios-vX.Y.Z-alpha.N`, genera `distribution/ios/source.json` desde el IPA real (tamaño, sha256, URL real del asset, fecha, versión mínima) sin inventar URLs.
- Un IPA compilado **no** está probado en dispositivo hasta que se firme e instale; los documentos lo dicen así.
- xtool (Linux/WSL) como ruta experimental documentada en `XTOOL.md`; macOS es la referencia.

## Riesgos y bloqueos conocidos
Ogg Opus (decoder externo), caducidad de 7 días y 3 apps/10 App IDs con cuenta gratuita (SideStore), sin overlay global, widgets/Live Activities solo con extensión (consumen App IDs: variante Sideload sin ellas; `Store` las activa), sin escucha permanente en segundo plano.
