# Medición de Capri Ears

`ears_metrics.py` es un evaluador offline compartible: recibe observaciones JSON
generadas por cualquier motor o plataforma y produce un resumen sin guardar las
grabaciones. No ejecuta reconocimiento y no compara modelos por sí solo.

```sh
# El banco existente sintetiza audio con espeak-ng; requiere espeak-ng, sox,
# modelos y las dependencias opcionales mencionadas por asr_bench.py.
python tools/ci/asr_bench.py --engines whisper-base --out bench.json --summary metrics.json

# También acepta un JSON procedente de un dispositivo Android o PC.
python tools/ci/ears_metrics.py mediciones.json --output resumen.json
python -m unittest discover -s tools/ci -p 'test_ears_metrics.py'
```

Los resultados se agrupan por `engine`, `lang`, `condition` (o `cond`, legado) y
`dataset`. Use etiquetas distintas para audios sintéticos y humanos; el banco
actual utiliza `synthetic-espeak`. No es evidencia de precisión con música real,
Bluetooth, teléfonos físicos ni población con distintos acentos. Su «música»
es un tono sintético y su «ruido» es ruido marrón.

## Formato

La entrada es una lista JSON. Una fila representa una frase, sesión o segmento
negativo observado. Las propiedades ausentes **no** se cuentan como éxito y la
ausencia de datos produce `null`. No reutilice una medición para otro motor sin
ejecutarlo realmente. Ejemplo ilustrativo, con datos inventados:

```json
[
  {
    "engine": "ejemplo", "lang": "es-MX", "condition": "clean",
    "dataset": "ejemplo-ficticio", "said": "Oye Capri, pausa la música",
    "got": "oye Capri pausa la música", "want": "media:pause",
    "route": "media:pause", "expected_slots": {}, "actual_slots": {},
    "audio_seconds": 2.0, "inference_ms": 300, "partial_ms": 100,
    "wake_expected": true, "wake_detected": true, "wake_ms": 200,
    "transcription_ms": 400, "action_ms": 500, "action_count": 1,
    "peak_ram_mb": 200
  },
  {
    "engine": "ejemplo", "lang": "es-MX", "condition": "clean",
    "dataset": "ejemplo-ficticio", "wake_expected": false,
    "wake_detected": false, "negative_audio_seconds": 3600,
    "false_wake_count": 0
  }
]
```

`said` y `got` son transcripción de referencia y reconocida; `want` y `route`
son intención esperada y observada. `expected_slots` y `actual_slots` contienen
parámetros etiquetados; no se infieren desde el texto. `action_count` es el
número de ejecuciones observadas de la sesión. No incluya transcripciones o
grabaciones de usuarios sin consentimiento y elimine los archivos originales
cuando termine la prueba.

Los tiempos son duraciones **en milisegundos**, medidas con reloj monotónico:
`wake_ms` desde el fin de la palabra de activación a su detección; `partial_ms`
desde el fin de la palabra de activación al primer resultado parcial;
`transcription_ms` desde el fin de la frase al resultado final; `action_ms`
desde el fin de la frase a la ejecución; `inference_ms` es duración total de
inferencia. `audio_seconds` es la duración del audio procesado; RTF se calcula
como inferencia dividida por esa duración. Un resultado parcial obtenido antes
del fin de la palabra no encaja en este formato y no debe registrarse como cero.
Se reportan p50, p95 y p99 con interpolación lineal y el número de muestras.

WER y CER son distancias de edición agregadas divididas por el número total de
palabras y caracteres de referencia, respectivamente. Se normalizan texto NFKC,
mayúsculas/minúsculas y puntuación; CER incluye los espacios entre palabras.
Las inserciones en silencio cuentan, y el número de respuestas no vacías sobre
referencias vacías se informa aparte. Una referencia sin palabras no puede
producir WER individual. El valor puede superar 1 por inserciones.

Para falsas activaciones por hora, indique **ambos** `negative_audio_seconds` y
`false_wake_count` observados; se suman únicamente esos segmentos. Una decisión
booleana por fragmento es suficiente para FAR por fragmento, pero no para inferir
eventos por hora. Hay que incluir segmentos negativos prolongados para que la
métrica sea útil. FRR y recall solo usan ejemplos positivos etiquetados.

Opcionalmente registre `peak_ram_mb`, `peak_vram_mb`, `cpu_percent`,
`gpu_percent`, `temperature_c` y `battery_percent_used` cuando se hayan medido;
no infiera recursos de la duración ni compare consumo entre distintos dispositivos
sin condiciones homogéneas. Anote fuera del reporte modelo, licencia del corpus,
dispositivo, SO, versión, backend, condiciones acústicas y método de medición.
Los intervalos de confianza, consumo energético real, pruebas prolongadas y
audio real de teléfonos aún requieren un protocolo y datos independientes.
