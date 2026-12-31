import Foundation

/// «Modo fácil» (1.18, como Easy.kt en Android): letras más grandes y solo los botones que se necesitan.
/// Nada se borra: la app completa está a un interruptor de distancia. Todo puro (sin SwiftUI), para poder probarlo.
///
/// Lo que cambia mientras está encendido:
///  - cada texto de HudFont es [scale] veces más grande (y las páginas web [pageZoom], como PageInfo.json);
///  - la barra deja tres botones: Chat, Inicio y Ajustes ([barSlots]);
///  - Inicio deja los tres botones grandes (hablar, ayuda, volver a la app completa) y oculta [homeHidden].
///
/// Índices de la barra (iPhone): son los `PillTab.id` de RootView.tabs, en el mismo orden que Android:
/// 0 Chat, 1 Inicio, 2 Mi Capri, 3 Ocio, 4 Ajustes. Así [barSlots] devuelve 0, 1 y 4 igual que Easy.barSlots.
public enum EasyMode {
    /// Las letras son así de grandes (Easy.SCALE en Android).
    public static let scale: Double = 1.3
    /// Las páginas web (WebView) crecen un poco menos que el texto nativo (Easy.PAGE_ZOOM).
    public static let pageZoom: Double = 1.25
    /// La clave en UserDefaults (la misma que usa @AppStorage en las vistas).
    public static let key = "capri.easyMode"

    /// Si el modo fácil está encendido.
    public static var isOn: Bool {
        UserDefaults.standard.bool(forKey: key)
    }

    /// Enciende o apaga el modo fácil.
    public static func set(_ on: Bool) {
        UserDefaults.standard.set(on, forKey: key)
    }

    /// El tamaño de letra, más grande cuando [on] (el tamaño se da en puntos).
    public static func scaled(_ size: Double, on: Bool) -> Double {
        on ? size * scale : size
    }

    /// Los botones de la barra que se quedan: en modo fácil, Chat (0), Inicio (1) y Ajustes (4); si no, los cinco.
    public static func barSlots(on: Bool) -> [Int] {
        on ? [0, 1, 4] : [0, 1, 2, 3, 4]
    }

    /// Los bloques de Inicio que se ocultan en modo fácil (los mismos nombres que Easy.HOME_HIDDEN en Android).
    public static let homeHidden: Set<String> = ["community", "recap", "todo", "discover", "selfcheck", "commands"]

    /// Si un bloque de Inicio se queda. Un bloque desconocido se queda (hasta que alguien decida).
    public static func homeKeeps(_ block: String, on: Bool) -> Bool {
        !on || !homeHidden.contains(block)
    }
}
