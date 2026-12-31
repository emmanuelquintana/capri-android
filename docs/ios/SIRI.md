# Hablar con Capri desde Siri, Atajos y el botón de acción (iPhone 1.18)

## Qué hace
- **Hablar con Capri** (`TalkToCapriIntent`): abre Capri en el chat y empieza a escucharte (el dictado del chat).
- **Preguntarle a Capri** (`AskCapriIntent`): Siri te pregunta «¿Qué le digo a Capri?», abre la app y manda tu mensaje al chat como si lo hubieras escrito. Ella contesta ahí, con su voz grabada.
- Enlaces `capri://talk` y `capri://ask?text=Hola`, para la acción «Abrir URL» de Atajos (respaldo si Siri no reconoce las frases).

## Por qué sirve con firma gratis (SideStore)
Son App Intents dentro de la propia app: no llevan entitlement, ni extensión, ni App ID extra. SideStore mismo expone sus atajos así.
Código: `ios/Capri/Siri/` (intents + buzón `SiriInbox`) y `ios/CapriCore/.../SiriRequest.swift` (los enlaces, con pruebas).

## Cómo usarlo (para Emma)
1. Instala la versión nueva con SideStore y abre Capri una vez.
2. Di «Oye Siri, habla con Capri» o «Oye Siri, pregúntale a Capri».
3. **Botón de acción**: Ajustes › Botón de acción › Atajo › elige «Hablar con Capri».
4. También está en la app Atajos y se puede poner en la pantalla bloqueada o en el Centro de control (iOS 18) desde Atajos.

## Límites (honestos)
- **No se probó en un iPhone real.** Solo hay compilación y pruebas en CI. Si Siri no reconoce una frase con firma gratis, el atajo igual aparece en Atajos y en el botón de acción, y el respaldo `capri://talk` funciona.
- iOS **no deja** que Capri escuche con la app cerrada: por eso Siri abre la app. No hay «Capri contesta sin abrir la app»: su cerebro vive en la página dentro de la app.
- Frases de Siri solo en español e inglés, y deben llevar «Capri». Otros idiomas necesitan `AppShortcuts.strings` (pendiente).
- No hay señal de «cerebro listo» desde la página: con la app cerrada, el mensaje espera a que cargue (hasta 10 s) más 0,7 s.
- Si Capri aún está contestando, «Preguntarle a Capri» avisa «Espera su respuesta primero.»
