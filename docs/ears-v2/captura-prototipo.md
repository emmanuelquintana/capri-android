# Captura desacoplada experimental

En la opción experimental de Moonshine, la captura usa un único `AudioRecord` y un hilo dedicado. Los frames se entregan a Vosk a través de una cola de ocho bloques de 100 ms sin bloquear el hilo de captura. Si se llena, se descartan los bloques más antiguos. Ante una discontinuidad, los reconocedores y la frase parcial se reinician y se invalidan resultados pendientes, para no ejecutar un comando armado con audio incompleto. Sin la opción experimental se conserva el camino anterior.

La cola tiene pruebas unitarias de orden, saturación y retorno sin esperar al consumidor. Falta probar el cierre del micrófono, cortes, auriculares, llamadas, pérdida de frames y consumo en dispositivos físicos. La compilación Android y el funcionamiento de los efectos de audio deben verificarse en CI y hardware antes de integrar.

Esto **no implementa todavía transcripción neuronal simultánea**: el prototipo Moonshine sigue consumiendo la frase después de Vosk. Tampoco implementa VAD neuronal, AEC de referencia, los objetivos de latencia ni recuperación de frases cuando Vosk no detecta activación. No inferir mejoras acústicas o temporales a partir de las pruebas de la cola.
