# Capri Ears V2 — auditoría y plan de trabajo

Fecha: 2026-12-07. Android: rama `next` (solo beta). PC: `feature/capri-ears-v2` desde la línea `claude/project-thread-5waosx`. Nada se publica en el canal normal.

## 1. Estado real de `next` (verificado en el código)
El trabajo de Codex (PR #49) ya está fusionado en `next`: es endurecimiento (tokens de sesión `RecognitionGate`, cancelación de `SecondOpinion`/`CloudEar`, métricas sintéticas) pero NO un motor nuevo. Se conserva solo lo útil (RecognitionGate, métricas `tools/ci/ears_metrics.py`); la arquitectura del motor se reescribe.

Cadena actual (Ears.kt / WakeWord.kt / SecondOpinion.kt):
1. `WakeWord` captura con `AudioRecord` y corre Vosk en el MISMO hilo que lee el micrófono (la captura se bloquea mientras Vosk infiere).
2. Fin de frase = amplitud (promedio |x| contra suelo de ruido), no VAD neuronal: música, TV o ruido alargan o cortan frases.
3. Vosk escribe (grammar solo de nombre + modelo libre) → `SecondOpinion` (reconocedor del teléfono, luego CloudEar si el usuario activó su clave) → `heard()`. Tres motores en serie: la latencia se suma.
4. Si Vosk devuelve texto vacío, el turno se pierde (`deliver()` sale con `text.isBlank()`).
5. `SpeechRecognizer` de Android sigue siendo el modo activo largo (Ears.start): se pelea con el micrófono de `WakeWord` (error 5), pausa los videos y se rinde con música.
6. Eco/ruido: solo efectos del sistema en modo conversación; no hay AEC propio ni cancelación contra la voz de Capri.
7. Sin búfer circular real: solo ~1 s previo en una cola de 10 bloques.

Línea base: `docs/ears-v2/metricas-sinteticas.json` (sintética, TTS; falta medir en teléfono real).

## 2. Hechos verificados sobre los motores (2026-12-07)
- **Moonshine streaming**: licencia MIT, pero los modelos streaming publicados son SOLO inglés. El español existe solo como modelo «legacy» Base bajo la Moonshine Community License (no comercial) → no distribuible. Conclusión: Moonshine solo para inglés; no sirve de base para el español latino.
- **Parakeet TDT 0.6B v3** (NVIDIA, CC-BY-4.0, 25 idiomas incl. español): WER español 3,45 % FLEURS, 4,39 % MLS. Disponible para sherpa-onnx en int8 (~640 MB). Muy preciso; pesado: solo para teléfonos con RAM alta, y no es streaming nativo (se decodifica por frase tras el VAD, frases de comando = 2–4 s).
- **Whisper.cpp** (MIT): Base/Small/Medium/Large‑v3‑Turbo cuantizados; ya hay una prueba en PC (PR #16 de Capri-Desktop). Multilingüe, fiable; Small Q5 es el escalón medio.
- **sherpa-onnx** (Apache‑2.0): Android arm64/arm32/x86_64, API Kotlin, VAD Silero, KWS de vocabulario abierto, identificación de hablante, Parakeet/Whisper/Moonshine. No publica AAR en Maven Central: se descarga el release de GitHub en CI (el contenedor no alcanza GitHub releases, CI sí).
- **KWS de sherpa-onnx**: modelos preentrenados solo zh/en (vocabulario abierto por tokens). «Oye Capri» se puede escribir fonéticamente con los tokens del modelo inglés; hay que medirlo. Plan B: la gramática de Vosk de 1.12 (12/12 en prueba, 1/12 falsas).
- **openWakeWord**: código Apache‑2.0 pero los modelos preentrenados son CC BY‑NC‑SA (datos de entrenamiento con licencia dudosa) → no se distribuyen. Solo sería viable entrenar uno propio con voces sintéticas permisivas; queda como fase 3, no bloqueante.
- **Silero VAD** (MIT): vía sherpa-onnx (`silero_vad.onnx`).

## 3. Arquitectura (misma en Android y PC)
Hilo de captura (solo lee y empuja a un búfer circular, nunca espera inferencia) → procesado (AEC/NS/AGC del sistema; PC: RNNoise opcional) → VAD Silero → detector de activación continuo → `SessionManager` (id de sesión monótono, cancelación, resultados tardíos descartados con `RecognitionGate`) → ASR por niveles → validación de confianza/intención → router local o IA.

Niveles de ASR por dispositivo (autodetectados, el usuario puede forzar):
- **Ligero (todos, ≥ Android 8)**: Vosk actual, siempre disponible como respaldo. Ya no bloquea a los demás.
- **Medio**: Whisper Small Q5 vía whisper.cpp (o Moonshine Tiny en inglés).
- **Máximo (RAM ≥ 8 GB, arm64)**: Parakeet v3 int8 vía sherpa-onnx. Whisper Large‑v3‑Turbo Q5 solo PC fuerte, nunca por defecto hasta medirlo.
Streaming «visible» mientras habla: Vosk parcial (inmediato) + ASR superior al cerrar la frase por VAD. Un resultado vacío de un nivel cae al siguiente en paralelo, no en serie.

Privacidad: ningún audio sale antes de confirmar la activación local; `CloudEar` sigue siendo opcional y solo tras la activación.

## 4. Fases
**F0 (hecho)**: auditoría, hechos de licencias, este plan.
**F1 (Haiku, sin dependencias nativas, compila local/CI)**: paquete `ears2/` en Kotlin puro: `CircularAudioBuffer`, `EarsSession`/`SessionManager`, interfaz `AsrEngine`, `EngineTier` + selector por RAM/ABI, `VadEvent` con histéresis, pruebas unitarias JVM. Cierra el hueco del texto vacío y desacopla la captura.
**F2**: sherpa-onnx en CI (descarga del release, `jniLibs`), `SileroVad`, `SherpaKws` (vocabulario abierto «oye capri», «hey capri», «hola capri», «capri») con pruebas TTS positivas/negativas; `ParakeetEngine`, `WhisperEngine`; gestor de paquetes de modelos (descarga bajo demanda, SHA256, almacenamiento) y ajustes.
**F3**: cambiar `WakeWord`/`Ears` a `ears2` tras un interruptor «Oídos V2» (beta, apagado por defecto → V1 como respaldo), AEC para la voz propia de Capri, música/Bluetooth, medición en teléfono (latencia, WER, falsas activaciones, CPU, temperatura) con `ears_metrics.py`.
**F4 PC**: mismo diseño en Rust (cpal + sherpa-onnx o whisper.cpp del PR #16), formato de configuración y métricas compartidos.
**F5 opcional**: modelo openWakeWord propio.

## 5. Riesgos
- No hay teléfono ni emulador de audio aquí: precisión/latencia reales solo se miden en CI (emulador sintético) y en el teléfono de Emma.
- Parakeet ocupa ~640 MB: descarga opcional, con aviso de espacio.
- El KWS inglés puede no captar bien «Oye Capri»; el plan B (Vosk gramática) queda activo.
