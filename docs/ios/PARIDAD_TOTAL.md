# Paridad total con Android: plan híbrido (decisión de Emma, 2026-12-08)

Meta: lo mismo que Android salvo la ventana flotante sobre otras apps. Elegido: «Híbrido ahora, nativo después».

## Cómo
Android ya separa su interfaz en dos capas: (1) el personaje y sus páginas (`app/src/main/assets/capri/src/renderer`, `assets/android/*.html|js`, 107 llamadas
`CapriNative.invoke(id, método, json)` y respuestas `window.__capri.reply/emit`, ver `HostBridge.kt`, `native.js`, `fetch.js`),
y (2) las pestañas nativas de `MainActivity.kt`. En iOS:
- La capa (1) corre **tal cual** en un `WKWebView` (esquema propio `capri-app://assets/…`, mismo mapa de rutas que `appassets.androidplatform.net`), con un puente Swift que implementa las mismas llamadas. Así el personaje (shader, cerebro, frases, trajes, skins) es idéntico.
- Las llamadas propias de Android (apps instaladas, llamadas, contactos, control del teléfono, overlay…) se registran como **no soportadas** (respuesta definida, nunca silencio) y se sustituyen por alternativa iOS cuando exista.
- La capa (2) se porta a SwiftUI pestaña a pestaña: Novedades, Chat, Vestuario, Ajustes (hechas en parte), Juegos, Música, Sueño…
- Después, lo que merezca pasar a nativo puro (SpriteKit/Metal) se migra sin cambiar la experiencia.

## Fases
P1 Puente y personaje web (esta tanda): `ios/Capri/Web/*`, recursos reorganizados (`app/src/main/assets` completo como carpeta `assets` del bundle), prueba de cobertura de las 107 llamadas.
P2 Páginas: Vestuario/tienda (`closet.html`), Juegos (`games.html`), Chat registrado (`chatlog.html`), Neuro, Cast; sueño; música (Spotify).
P3 Ajustes completos y el resto de pestañas nativas de `MainActivity.kt`.
P4 Voz: decodificador Ogg Opus, `voice:*`, oído («Oye Capri») con el motor de Ears V2, widgets y Live Activities.
