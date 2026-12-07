# Estética de Capri en iOS (igual que Android y PC)

Referencias reales a leer: `app/src/main/java/io/github/emmanuelquintana/capri/Hud.kt` (colores y «placa»: marco, esquina
superior derecha cortada, copia desplazada abajo-derecha detrás), `Ui.kt` (tarjeta, botones MAIN/GREEN/LINE, etiqueta
`// SECCIÓN`), `MainActivity.kt` (pestañas en píldora) y `XmasView.kt` (modo Navidad). Plano, bordes duros, sin degradados ni
sombras suaves.

## Colores (sRGB, de Hud.kt)
ink 19,18,13 · ink2 31,30,23 · paper 242,241,232 · paper2 207,206,197 · paper3 146,145,136 · yellow 246,236,0 ·
cyan 0,223,234 · red 255,32,82 · mane 250,4,72 · green 54,255,122 · line = paper al 10 % · lineStrong = paper al 25 %.
Fondo de toda pantalla: ink. Texto: paper. Tipografías ya incluidas en el bundle (UIAppFonts): `ChakraPetch-Bold` (títulos),
`ChakraPetch-SemiBold` (cuerpo), `JetBrainsMono-Regular` (etiquetas, mayúsculas con letterSpacing ~0.1).

## API de tema (la implementa el agente T; los demás la USAN con estos nombres exactos, sin redefinirla)
Archivo `ios/Capri/Theme/Hud.swift`, `HudComponents.swift`:
- `enum Hud { static let ink, ink2, paper, paper2, paper3, yellow, cyan, red, mane, green, line, lineStrong: Color }`
- `enum HudFont { static func head(_ size: CGFloat) -> Font; static func body(_ size: CGFloat) -> Font; static func mono(_ size: CGFloat) -> Font }`
- `struct CutCorner: Shape { var cut: CGFloat }` (esquina superior derecha cortada en diagonal)
- `extension View { func hudPlate(frame: Color = Hud.lineStrong, fill: Color = Hud.ink2, echo: Color? = nil, cut: CGFloat = 10, stroke: CGFloat = 1) -> some View }` (si hay `echo`, dibuja una copia de 4 pt desplazada abajo-derecha detrás y deja 4 pt extra de margen interior derecho/inferior)
- `struct HudButtonStyle: ButtonStyle { enum Kind { case main, green, line }; init(_ kind: Kind = .main) }` (main: amarillo con copia mane detrás, texto ink en `head` 17 pt MAYÚSCULAS; green: relleno verde, corte 8; line: ink con marco amarillo y texto amarillo, mono 13 pt; al pulsar se rellena con el color del marco/inverso)
- `struct HudLabel: View { init(_ text: String, color: Color = Hud.green) }` → «// TEXTO» en mono 12, mayúsculas
- `struct HudScreen<Content: View>: View { init(@ViewBuilder _ content: () -> Content) }` → fondo ink a pantalla completa + `XmasOverlay` si `@AppStorage("capri.xmas")` es true (por defecto false)
- `struct XmasOverlay: View` → guirnalda de bombillas de colores arriba (rojo/verde/cian/amarillo, parpadeo suave) y nieve cayendo (TimelineView + Canvas, ~40 copos); `allowsHitTesting(false)`; desactivado si `UIAccessibility.isReduceMotionEnabled` (queda la guirnalda fija)
- `struct PillTab: Identifiable { let id: Int; let icon: String /*SF Symbol*/; let title: String }` y `struct PillTabBar: View { let tabs: [PillTab]; @Binding var selection: Int }` → barra flotante en píldora (fondo ink, contorno rojo `red` 2 pt, esquinas totalmente redondas), la pestaña activa es una cápsula amarilla con icono + título en `head` 15 pt, ink; las demás solo icono en paper2. Cada botón con `.accessibilityLabel(title)` y `.accessibilityAddTraits(.isButton)` para que las pruebas lo encuentren por título.

## Pestañas (índice fijo; `selection` por defecto 0, como la pestaña principal «Novedades» de Android)
0 Novedades (`sparkles`) · 1 Capri (`face.smiling`) · 2 Chat (`bubble.left.and.bubble.right.fill`) · 3 Trajes (`tshirt.fill`) · 4 Ajustes (`slider.horizontal.3`).
`RootView` = `ZStack` con la pestaña elegida + `PillTabBar` abajo (respeta safe area). Cada pantalla va dentro de `HudScreen`.

## Pantallas (cada una su archivo; contrato de inicializadores)
- `NewsView(go: @escaping (Int) -> Void)` — Novedades (como la captura de Android): campo de búsqueda arriba «Busca cualquier cosa en Capri» (lupa amarilla, subrayado amarillo; al escribir «traje/outfit», «chat», «voz/ajustes» lleva a la pestaña con `go`), cabecera «/// PROJECT CAPRICORN», «CAPRI» enorme en amarillo `head` ~72 pt, junto a la cara `capri/capri-face.png` en un marco amarillo con copia roja, «IOS // v<CFBundleShortVersionString>» en mono; placa de estado «■ EN LÍNEA» + «Está lista. Toca a Capri en la pestaña Capri o habla con ella en el chat.»; botón main «HABLAR CON CAPRI» (go(2)); tarjeta «// COMANDOS» (texto: lo que puedes pedirle desde el chat, solo lo que ya existe en iOS) con botón green «VER TODOS LOS COMANDOS ›» que abre una hoja con la lista; tarjeta «// TIENDA COMUNITARIA» con etiqueta NUEVO (verde) y botón main «ABRIR LA TIENDA ›» que abre `https://capri-web-sdkn.vercel.app/` (usa `UIApplication.shared.open`; busca en `web/` o en `app/src/main/assets` la ruta real de skins y úsala si existe); botón green «♥ DONAR» que abre la misma URL de donación que Android (busca en `MainActivity.kt`/`strings` el enlace de PayPal; si no hay uno público, enlaza a la web).
- `HomeView()` (pestaña «Capri») — conserva `CapriScene` a pantalla completa sobre ink y añade una placa-burbuja arriba con «/// CAPRI» (cian mono) y una frase corta en español según la hora (tabla pequeña en Swift: mañana/tarde/noche) que cambia al acariciarla; el texto escribe letra a letra.
- `ChatView()` / `ChatViewModel` — mismo comportamiento; solo estilo: mensajes de Capri en placas con marco cian y copia, los tuyos con marco amarillo; cabecera «/// CAPRI · CHAT»; campo de texto con subrayado amarillo y botón enviar `main`; botón cancelar `line`.
- `ClosetView()` — filtros por categoría arriba (campo `cat` de `wardrobe/catalog.json`, chips en mono; el activo en amarillo), rejilla de placas; el traje activo con marco amarillo y copia roja; título «// VESTUARIO».
- `SettingsView()` — secciones como `HudLabel` + tarjetas `hudPlate`, interruptores con `tint(Hud.green)`, selectores en estilo `line`; añade «Modo Navidad» (`@AppStorage("capri.xmas")`) y la versión al final.

## Reglas
Sin imágenes nuevas: solo recursos del repo. Todo texto en español. Nada de colores inventados. Accesibilidad: etiquetas VoiceOver, respeta Reduce Motion y tamaño dinámico (los títulos grandes escalan con `.minimumScaleFactor`). No tocar `ios/CapriCore`.
