# Moonshine en Android: prueba experimental, no lista para integrar

Este prototipo se mantiene en una rama aislada. Incorpora Moonshine Voice 0.1.6 como segunda opinión opcional en español, después de una activación local y con PCM que ya capturó Vosk; no abre otro micrófono ni envía audio a la red. El usuario debe descargar el modelo y activar el ajuste de forma explícita. Hay límites de tamaño y SHA-256 fijados para cada uno de los ocho archivos Tiny ES, staging privado y recuperación del respaldo durante la instalación. Un fallo, falta de modelo o arquitectura no soportada conserva el reconocedor anterior. La opción está apagada por defecto.

La verificación inicial carga el modelo `tiny-streaming-es/quantized_26_08_24` en el SDK oficial 0.1.6 para Linux x86_64, le pasa PCM en cuadros y recibe eventos parciales y finales. La muestra fue una voz sintética inglesa procesada por el modelo español; su transcripción fue incorrecta. No mide precisión, latencia de producción ni demuestra que el AAR de Android funcione en un teléfono.

## Bloqueos para integrar

- La captura todavía espera a Vosk y el prototipo ejecuta Moonshine sobre la frase ya terminada; aunque hay límite de 2 segundos y comandos fijos de respuesta rápida, esto no es reconocimiento en paralelo ni muestra parciales al hablar. Puede aumentar la latencia y requiere rediseño antes de fusionarse.
- Por seguridad, hasta tener validación de intención y parámetros calibrada, una hipótesis neuronal solo se acepta si coincide textualmente con Vosk (ignorando acentos y signos); esto no demuestra mejora de reconocimiento. Hay que validar negaciones, nombres y cifras con un corpus real.
- El AAR no incluye ABI x86 de 32 bits. Se evita cargarlo si no existe su biblioteca nativa, pero falta demostrar con el APK/AAB resultante que Capri sigue instalándose y ejecutándose en x86. Hay que verificar páginas de memoria de 16 KB, minificación, dependencias y licencias de las bibliotecas nativas.
- El modelo y el SDK fueron verificados en Linux, no en Android ni con auriculares, música o grabaciones reales. No hay WER, latencia p95/p99 ni consumo energético medidos en teléfonos.
- La instalación no implementa pausa, reanudación, importación, actualización general de versiones ni gestor completo de modelos. El SDK incluye otras dependencias de distribución; deben revisarse antes de enviar la beta.

El modelo se publica bajo licencia MIT según su documentación oficial. Los SHA-256 se fijaron a partir de archivos descargados y contrastados, no son una firma del proveedor. Fuentes y resultados de investigación en `motores-fuentes.md`.
