# Capri Ears V2 — investigación de motores, 2026-12-03

Esta investigación contrasta documentación y artefactos oficiales; no es un benchmark de Capri ni demuestra precisión o latencia en hardware real.

## Moonshine Voice

- SDK/código MIT, salvo componentes de `core/third-party`, que mantienen sus propias licencias. Los modelos streaming son MIT; el modelo español Base legado no streaming tiene Moonshine Community License no comercial. Modelos de español Tiny Streaming (34 M de parámetros) y Small Streaming (123 M) figuran en el catálogo oficial; lo que publica el fabricante sobre WER en sus conjuntos de datos no es resultado de Capri. Fuentes: https://github.com/moonshine-ai/moonshine/blob/v0.1.6/docs/models/available-models.md y https://github.com/moonshine-ai/moonshine/blob/v0.1.6/docs/license.md .
- Versión 0.1.6 en releases y Maven Central: https://github.com/moonshine-ai/moonshine/releases/tag/v0.1.6 y https://repo.maven.apache.org/maven2/ai/moonshine/moonshine-voice/0.1.6/ . AAR de 24.520.197 bytes; SHA-256 calculado sobre descarga Maven: `65282ac1a1381ee99ecf1190f9059c9ef41684e8afb3fea90db8ca150865b52d`. El manifest del AAR declara minSdk 26 y añade permisos INTERNET, ACCESS_NETWORK_STATE y RECORD_AUDIO y una Activity no exportada. Incluye bibliotecas arm64-v8a, armeabi-v7a y x86_64; falta x86 32 bits, que debe conservar otro motor. No se verificó ejecución en Huawei ni en teléfonos reales.
- Inspección readelf de este AAR: todos los segmentos LOAD de las tres bibliotecas arm64 y x86_64 tienen alineación `0x4000`; `libmoonshine-jni.so` y `libmoonshine.so` armeabi-v7a muestran `0x1000`, aunque su `libonnxruntime.so` muestra `0x4000`. Esto no prueba la conformidad completa del APK para páginas de 16 KB ni el funcionamiento en el dispositivo; hace falta revisar empaquetado, dependencias y hardware real.
- `Transcriber.loadFromFiles`, `createStream`, `startStream`, `addAudioToStream`, `stopStream`, `freeStream` y listeners permiten alimentar PCM capturado por Capri. `addAudioToStream` puede realizar inferencia síncrona y `stopStream` la fuerza, por lo que deben ejecutarse en un trabajador, nunca en la captura. `MicTranscriber` abre su propio micrófono y no se debe combinar con otra captura activa. Fuente: https://github.com/moonshine-ai/moonshine/blob/v0.1.6/language-bindings/android/java/main/java/ai/moonshine/voice/Transcriber.java .
- El downloader oficial usa `.part`, reanuda por Range y revisa espacio, pero su implementación 0.1.6 no valida los campos checksum que describe el catálogo: solo copia nombre, URL y tamaño, y borra el destino anterior antes de mover el nuevo. Por tanto no satisface por sí mismo la integridad SHA-256 ni la conservación de una versión funcional durante la actualización. Se requiere validación y promoción propia, transaccional. Fuente: https://github.com/moonshine-ai/moonshine/blob/v0.1.6/language-bindings/android/java/main/java/ai/moonshine/voice/AssetDownloader.java .
- En PC los binarios oficiales 0.1.6 publicados son Linux x86_64/arm64, Windows x86_64 y macOS arm64; no se constató artefacto macOS Intel en esa release. La API C++ puede recibir audio sin abrir micrófonos o sockets; requiere empaquetar correctamente biblioteca y ONNX Runtime. Fuente: https://github.com/moonshine-ai/moonshine/blob/v0.1.6/examples/c%2B%2B/README.md y https://github.com/moonshine-ai/moonshine/releases/tag/v0.1.6 .

### Tiny streaming español: archivos y SHA-256 calculados

Base fija: `https://download.moonshine.ai/model/tiny-streaming-es/quantized_26_08_24/`. Se descargaron por HTTPS los ocho objetos y se calculó SHA-256 en streaming el 2026-12-03. Son hashes observados de ese origen, no firmas ni hashes SHA-256 publicados por el proveedor; su catálogo versionado declara tamaños y CRC32c. Hay que fijarlos en un manifiesto autenticado y comprobar cada objeto antes de instalar. Total según catálogo: 32.316.573 bytes.

| Archivo | Bytes según catálogo | SHA-256 calculado |
|---|---:|---|
| adapter.ort | 1318472 | 2efd97cd2ee7d89578dd1d429a849be9fe37ac81dd9c4e1d31c8a2e7f85d43e6 |
| cross_kv.ort | 1288120 | 9e268b1b3bb0f9ff79bca6e76055d41298de0a5ba52505ee04907a2642efa3ae |
| decoder_kv.ort | 19717336 | 7adf56b982df98e385d71823b9a40cf9296ae3a746efcf03f3d7bb4604032db0 |
| encoder.ort | 7772792 | ec9eb43a01fbfe242a2c6a86050cffe4a31050e1c9f084e98560d6c100004505 |
| frontend.model.ort | 23176 | 9d19434b861de0c1d2aff52556911ae565cf3212ebe6d7f797c76c5c5066c2fc |
| frontend.weights.ort | 2093280 | 5e4d5471cd5d984d4b94a603d861539ebf1dc72de11b0cf13f38316725d5ce48 |
| streaming_config.json | 509 | d31afd7c2dd5ee9ae3fa232312c5b42cb3e4fe1c6e9c53d885f2bea63023790a |
| tokenizer.bin | 102888 | 5fbb7d4314dcb18e03c5f975609e4a4cd572b22b01d2b2accb1b3e6830696f36 |

El catálogo de Small español fija `https://download.moonshine.ai/model/small-streaming-es/quantized_26_08_24/` y los mismos ocho nombres, total 121.800.392 bytes. No se descargaron ni calcularon SHA-256 de Small. El catálogo con tamaños y CRC32c está en https://github.com/moonshine-ai/moonshine/blob/v0.1.6/core/moonshine-model-file-metadata.generated.cpp .

## Whisper.cpp

- Código MIT: https://github.com/ggml-org/whisper.cpp/blob/master/LICENSE . El repositorio oficial de archivos GGML indica MIT para los modelos: https://huggingface.co/ggerganov/whisper.cpp . Utilizar los nombres reales sin `.en` para reconocimiento multilingüe: `base-q5_1`, `small-q5_1`, `medium-q5_0`, `large-v3-q5_0`, `large-v3-turbo-q5_0` y `large-v3-turbo-q8_0`. Referencia: https://github.com/ggml-org/whisper.cpp/blob/master/models/download-ggml-model.sh . No existe prueba aquí de que el mayor modelo sea más rápido o más preciso para Capri.
- SHA-256 y bytes obtenidos del OID LFS del árbol oficial: https://huggingface.co/api/models/ggerganov/whisper.cpp/tree/main?recursive=0&expand=1 . No se descargaron y verificaron los modelos completos en esta auditoría.

| Archivo | Bytes | SHA-256 LFS publicado |
|---|---:|---|
| ggml-base-q5_1.bin | 59707625 | 422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898 |
| ggml-small-q5_1.bin | 190085487 | ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb |
| ggml-medium-q5_0.bin | 539212467 | 19fea4b380c3a618ec4723c3eef2eb785ffba0d0538cf43f8f235e7b3b34220f |
| ggml-large-v3-q5_0.bin | 1081140203 | d75795ecff3f83b5faa89d1900604ad8c780abd5739fae406de19f23ecd98ad1 |
| ggml-large-v3-turbo-q5_0.bin | 574041195 | 394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2 |
| ggml-large-v3-turbo-q8_0.bin | 874188075 | 317eb69c11673c9de1e1f0d459b253999804ec71ac4c23c17ecf5fbe24e259a1 |

## Sherpa, VAD y activación

- Sherpa-ONNX es Apache 2.0 y soporta Android, escritorio, ONNX, ASR, VAD y KWS: https://github.com/k2-fsa/sherpa-onnx . Su KWS de vocabulario abierto permite seleccionar palabras sin entrenar desde cero, pero los modelos oficiales listados allí son inglés/chino: no se demuestra detección fiable de español o «Oye Capri». https://k2-fsa.github.io/sherpa/onnx/kws/index.html . Cada modelo distribuido tiene que auditarse por separado.
- Silero VAD es MIT y soporta 8/16 kHz y ONNX; puede ayudar a segmentación, pero no identifica hablante ni cancela eco: https://github.com/snakers4/silero-vad . Es necesario comprobar la licencia y hash del archivo exacto y medir el dispositivo.
- openWakeWord: código Apache 2.0; pesos preentrenados incluidos CC BY-NC-SA 4.0, con restricciones de no comercial y compartir igual. No asumir que permisos de código cubren pesos ni que exista modelo «Capri». No se ha establecido compatibilidad legal integral con la licencia PolyForm Noncommercial de Capri ni con los datos de entrenamiento; requiere revisión de distribución. https://github.com/dscripka/openWakeWord#license .
- RNNoise: código BSD-3-Clause, pero hay una consulta abierta sobre la licencia de los pesos distribuidos por separado; no afirmar que estos pesos quedan cubiertos sin aclaración. https://github.com/xiph/rnnoise y https://github.com/xiph/rnnoise/issues/284 .

## Falta por verificar

Compatibilidad exacta de paquetes y dependencias para todas las ABI de Capri, distribución y firma de cada modelo, páginas de memoria en APK final, consumo/temperatura, latencia, precisión multilingüe con música y TV, eco, interferencias de Bluetooth, activaciones falsas por hora, y resultados de voz humana en teléfonos/PC. No seleccionar modelos por datos promocionales ajenos ni tratar Voice ID o VAD como autenticación. No hay pruebas acústicas ni benchmarks obtenidos en esta investigación.
