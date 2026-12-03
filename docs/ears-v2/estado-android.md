# Estado experimental Android

La auditoría inicial describe `next` antes de integrar `main`. La rama de trabajo integra ambos historiales sin conflictos y añade una primera corrección de privacidad y concurrencia; no implementa todavía Capri Ears V2 completo ni un ASR neuronal nuevo.

La escucha pasiva solo envía el audio de un turno a la segunda opinión después de detectar el nombre localmente o durante una sesión de seguimiento/conversación ya activa. El fallback pasivo y la segunda opinión de Android usan exclusivamente reconocimiento del dispositivo; el servicio CloudEar conserva su configuración optativa existente y solo se consulta después de la activación local. El detector puede equivocarse: la detección del nombre o la voz no son autenticación biométrica y requieren pruebas físicas. Cuando no hay modelo Vosk ni reconocedor local, la escucha se detiene hasta disponer de un modelo compatible; no se sustituye por un proveedor de red.

Los resultados de una petición anterior se descartan al iniciar una nueva o parar el detector; no se registran transcripciones en el diagnóstico de la escucha pasiva. Se conserva un segundo de audio previo en memoria, sin persistirlo. Estas mejoras no demuestran precisión, latencia ni una cancelación de eco adecuadas. El pipeline sigue usando Vosk y ejecutando inferencia en el hilo de captura. Faltan VAD neuronal, detección especializada, motores neuronales, gestor de paquetes, perfiles, interfaz, cancelación real de tareas y pruebas acústicas con dispositivos físicos.

La versión estable no se modifica; para revertir estas correcciones, revertir el commit de la rama experimental y reconstruir una beta. La integración de `main` en `next` debe conservar ambos historiales y verificarse de nuevo antes de integrar trabajo concurrente.
