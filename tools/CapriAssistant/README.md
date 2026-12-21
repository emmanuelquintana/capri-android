# CapriAssistant · Reconocimiento de voz

Servicio opcional para una persona. Android puede escuchar sin este servidor. La app usa Silero, detección de palabra clave y Parakeet o Whisper Base INT8 en el teléfono. Con el servidor activado, solo consulta una segunda transcripción tras la detección de la palabra clave y del nombre en la transcripción local. También se exige la comprobación de voz si está habilitada. Si el servidor falla o su resultado no incluye el nombre, se conserva la lectura local. Los turnos de continuación sin palabra clave permanecen en la ruta anterior.

## Uso local de desarrollo

Python 3.12 de 64 bits. Probado en Linux x86-64. Windows y macOS dependen de las ruedas de CTranslate2, ONNX Runtime y PyAV. No hay instalador ni integración de escritorio en esta entrega.

1. Crea un entorno con `python -m venv .venv`. Actívalo con `source .venv/bin/activate` o `.venv\Scripts\Activate.ps1` en PowerShell.
2. Instala con `python -m pip install -r requirements.txt`. Usa `python -m unittest -v` para las pruebas sin servicios de pago.
3. Crea un secreto aleatorio de al menos 24 caracteres en tu gestor de contraseñas. Define la variable local `CAPRI_TOKEN` con ese valor. Nunca guardes esa variable en Git. No es una clave de proveedor.
4. Ejecuta `python assistant.py`. Escucha solo en 127.0.0.1 puerto 8765. En el primer arranque verifica y descarga los pesos de Base en ~/.capri-assistant. Con `CAPRI_SIZE=small` emplea Small. Se comprueban SHA-256 y revisión antes de la carga. Después funciona sin red. Espera al final de la descarga antes de probar.
5. Para probar por cable usa `adb reverse tcp:8765 tcp:8765` con un dispositivo de desarrollo autorizado. En Android, Ajustes › Voz, usa como URL `http://127.0.0.1:8765`, modelo `faster-whisper`, y el secreto del paso 3. Guarda, prueba la conexión y activa el envío opcional. Activa la escucha con oído neuronal instalado. Di «Oye Capri, qué hora es». Para desconectar apaga el envío, detén el proceso y ejecuta `adb reverse --remove tcp:8765`. Si el sistema bloquea HTTP, usa un proxy HTTPS propio con certificado válido. La dirección de bucle local sin redirección apunta al propio teléfono.
6. Fuera de la prueba USB usa HTTPS con autenticación, límites de tráfico y sin registros de contenido. No expongas directamente el servidor de desarrollo. Evita proxy con compresión o codificación fragmentada para estas respuestas pequeñas. La app limita la respuesta a 16 KiB y usa Content-Length.

## Alternativas externas explícitas

El servidor solo acepta el modelo con el que arrancó. `CAPRI_MODEL=faster-whisper` es local. `CAPRI_MODEL=whisper-1` requiere OPENAI_API_KEY y envía la grabación a OpenAI. `CAPRI_MODEL=nova-2` requiere DEEPGRAM_API_KEY y la envía a Deepgram. Selecciona el mismo nombre en Android. Estas dos alternativas pueden generar costes y dependen de la disponibilidad de cada proveedor. Las claves de proveedor se configuran en el proceso local del servidor, nunca se pegan en la app. La app usa el token de conexión. No hay reenvío automático entre proveedores. Un servidor de terceros que controles recibe audio de la frase, incluido un breve margen anterior. El detector puede equivocarse. Activa este ajuste únicamente con un servidor de confianza.

## Interfaz

GET /v1/models y POST /v1/capri/transcribe requieren Authorization Bearer. El POST recibe audio/wav PCM16 mono a 16000 Hz, 0,1 a 20 segundos, X-Language es o en, X-Model igual al modelo configurado. Respuesta JSON con text. Para evitar que una petición bloquee el reconocimiento local, Android espera hasta 1,2 s para conectar y 3,5 s de lectura. El servidor procesa una petición a la vez y no persiste grabaciones. Es una API de reconocimiento, sin síntesis de voz ni ejecución de órdenes.

## Comprobación

Para ejecutar el caso HTTP real, configura CAPRI_DIR con el directorio local del modelo Base y CAPRI_TEST_WAV con test_wavs/0.wav del repositorio csukuangfj/sherpa-onnx-whisper-base, revisión bb53ee204431c90d314c1cc08d28d23e5b7927cc. Ejecuta `python -m unittest -v`. Las pruebas de OpenAI y Deepgram simulan la respuesta del proveedor.

Para comparar modelos, instala también `sherpa-onnx==2.0.4` y prepara un CSV UTF-8 con columnas file,said y rutas relativas de WAV mono PCM16 a 16 kHz. Usa audios autorizados. Ejemplo de ejecución con pesos ya descargados y verificados

    python bench.py parakeet /ruta/parakeet es.csv es
    python bench.py whisper /ruta/whisper-base es.csv es
    python bench.py faster-whisper /ruta/base es.csv es

Ensayo exploratorio en Linux CPU con dos hilos, dos frases sintetizadas con la misma voz es-419 de eSpeak NG, diez palabras en total. Frases «Oye Capri reproduce Dulce Soledad» y «Oye Capri sube el volumen». Distancia de edición por palabras con puntuación omitida. Las inserciones pueden elevar los errores por encima del número de palabras. Tiempo medido con modelo cargado, incluida lectura del archivo. Sin captura, palabra clave ni red.

| Motor | Errores | Tiempo por frase en ms |
|---|---:|---|
| Parakeet TDT v3 | 2 | 801, 628 |
| Whisper Base INT8 con Sherpa | 9 | 784, 609 |
| faster-whisper Base | 11 | 2597, 1925 |
| faster-whisper Small | 8 | 2056, 2766 |

Muestra demasiado pequeña para estimar precisión real o mejorar la clasificación de motores. Parakeet conservó mejor las órdenes. Se mantiene como valor inicial. La prueba inglesa produjo texto con ambos Whisper. El silencio devolvió [Music] con Sherpa y se filtra en Android. Queda medir con español mexicano real, ruido, música, auriculares y distintos dispositivos.

## Alcance técnico

Revisión de open-jarvis/openjarvis en 6b870bf y codeWithNitish01/OpenUltron en 86bf7b6, ambos con licencia Apache-2.0. Los módulos speech/_discovery.py, faster_whisper.py, openai_whisper.py y deepgram.py comparten las mismas tres familias de reconocimiento. Se implementan adaptadores propios sin copiar su código. No se ejecutan sus agentes, servidores generales ni automatizaciones. El cliente móvil usa los enlaces Sherpa existentes en lugar de empaquetar Python. El motor faster-whisper real se ejecuta en este proceso opcional. La selección de nube es explícita para proteger el audio. No se redistribuyen pesos ni ficheros de voz. No se han medido Windows, macOS ni iOS.
