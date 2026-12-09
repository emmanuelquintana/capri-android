# Línea base sintética de reconocimiento — 2026-12-03

Esta línea base **no es una medición en Capri, Android o un dispositivo físico**, ni demuestra mejora, detección de activación, cancelación de eco o desempeño con música real. Se recuperaron los resultados ya generados por el job `bench` de [GitHub Actions, ejecución 47197976002](https://github.com/emmanuelquintana/capri-android/actions/runs/47197976002), commit `00c41a055fe0072a00f38ae65c7bf917062e7939`. El ejecutor era Ubuntu 26.04.1 en GitHub Actions; no se cuenta con modelo exacto de CPU ni cargas térmicas o de batería. El artefacto original es `asr-bench/bench.json` (930 observaciones, que incluyen motores, dos idiomas y condiciones).

## Método

`tools/ci/asr_bench.py` sintetizó mediante `espeak-ng` 23 frases españolas con voz `es-419` y 10 inglesas con voz `en-us`, cada una a dos velocidades (140 y 175 palabras por minuto). Por cada frase se generaron tres condiciones con SoX: voz limpia; voz con ruido marrón artificial; voz con acordes sinusoidales y trémolo. La condición llamada `music` en el archivo es **un conjunto de tonos, no música grabada ni voces cantadas**. Ninguna muestra es voz humana. Se ejecutaron Vosk small en español/inglés y faster-whisper Base CPU int8, con varias políticas de sugerencias. Los tiempos miden inferencia por clip en el runner, no latencia desde la palabra de activación ni tiempo de respuesta del producto. Las pruebas de intención utilizan el router de comandos del repositorio sobre las transcripciones; no prueban ejecución real ni slots.

Los números siguientes se calcularon de nuevo a partir del artefacto original con `tools/ci/ears_metrics.py` del mismo trabajo. Son solo los 46 clips **en español** por motor y condición; WER y CER son microagregados (errores totales / palabras o caracteres de referencia), normalización NFKC y minúsculas; CER incluye espacios entre palabras. WER puede superar 1 si hay muchas inserciones. La exactitud de intención indicada incluye todas las muestras con etiqueta, incluidas las que piden IA. Los percentiles usan interpolación lineal y la unidad es milisegundos.

| Motor | Condición sintética | N | WER | CER | Intención correcta | Inferencia p50 / p95 / p99 (ms) | RTF p50 |
|---|---|---:|---:|---:|---:|---:|---:|
| Vosk small | limpia | 46 | 0,365 | 0,199 | 67,4 % | 443 / 647 / 690 | 0,201 |
| Vosk small | ruido marrón | 46 | 0,688 | 0,520 | 28,3 % | 558 / 836 / 855 | 0,203 |
| Vosk small | tonos | 46 | 0,606 | 0,428 | 47,8 % | 567 / 809 / 863 | 0,210 |
| Whisper Base int8 | limpia | 46 | 0,827 | 0,309 | 26,1 % | 1198 / 3891 / 4759 | 0,596 |
| Whisper Base int8 | ruido marrón | 46 | 1,279 | 0,675 | 15,2 % | 2802 / 8193 / 9066 | 1,001 |
| Whisper Base int8 | tonos | 46 | 1,010 | 0,429 | 23,9 % | 2511 / 5058 / 5764 | 0,880 |

Estas cifras **no son directamente comparables** con la tabla resumen antigua del propio `asr_bench.py`: aquella mezcla español e inglés, promedia el WER de cada frase (en vez de microagregar), elimina tildes en su normalización y excluye solicitudes etiquetadas `ai` del cálculo de intención. El porcentaje de nombre que imprime esa tabla solo busca el nombre mediante una expresión regular **en la transcripción**; no es recall acústico del detector de palabra clave ni mide falsas activaciones. Los 46 clips de una condición no son 46 hablantes y no bastan para generalizar los percentiles.

No se midieron: falsos despertares por hora, tasa de falsos rechazos de un detector real, exactitud de parámetros, ejecución duplicada, RAM/VRAM, CPU/GPU, batería, temperatura, interrupción por voz, latencia de palabra clave ni transcripción parcial. Se requiere un corpus humano consentido, con condiciones acústicas documentadas y pruebas en hardware real; los datos sintéticos solo sirven para regresiones acotadas y para señalar problemas que investigar. No se deduce que un motor sea globalmente superior por este ensayo.
