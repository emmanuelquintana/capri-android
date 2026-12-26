import Foundation

/// Páginas de la capa web, con las mismas rutas que Android sirve (Overlay.kt, PageActivity, ClosetActivity, MusicTab).
enum WebPage: Equatable {
    /// El personaje (shader, cerebro, frases): window.CapriNative, sin objeto de página.
    case renderer
    /// Vestuario (closet.html) y su tienda comunitaria (?store=1). Objeto: window.CapriCloset.
    case closet(store: Bool)
    /// Juegos (games.html). Objeto: window.CapriPage. `game` es el juego que se abre directo (vacío: la sala).
    case games(game: String)
    /// Chat registrado (chatlog.html). Objeto: window.CapriPage.
    case chatlog
    /// Neurodanzas (neuro.html). Objeto: window.CapriPage.
    case neuro
    /// Música (music.html?embed=1, la pestaña). Objeto: window.CapriPage (music, done, haptic, info).
    case music
    /// Su cara en otra pantalla (cast.html, CastActivity/CastScreen de Android). Sin objeto: la app le pasa la voz
    /// con window.capriCast.voice(estado, texto).
    case cast
    /// Tu recap (recap.html, 1.16): sus diapositivas y su tarjeta. Objeto: window.CapriPage (info, recapSnapshot, recapSay…).
    case recap
    /// Las páginas propias de Android (android/<nombre>.html): Mi agenda (calendar), listas, pagos y presupuesto (bills),
    /// hábitos, rutinas, «Dónde dejé…» (places), Momentos y Mis widgets (moments, widgets, con la 1.18) y Automatizaciones
    /// (automations, con la 1.18: solo mientras Capri esté abierta). Objeto: window.CapriPage.
    /// Lista y reglas en ToolPages.swift.
    case tool(String)

    /// Nombre del objeto puente que la página espera en window; nil si no tiene (el personaje y la cara de Cast).
    var bridgeGlobal: String? {
        switch self {
        case .renderer, .cast:
            return nil
        case .closet:
            return "CapriCloset"
        case .games, .chatlog, .neuro, .music, .recap, .tool:
            return "CapriPage"
        }
    }

    var url: URL {
        let path: String
        switch self {
        case .renderer:
            path = "capri/src/renderer/index.html"
        case .closet(let store):
            path = store ? "android/closet.html?store=1" : "android/closet.html"
        case .games:
            path = "android/games.html"
        case .chatlog:
            path = "android/chatlog.html"
        case .neuro:
            path = "android/neuro.html"
        case .music:
            path = "android/music.html?embed=1"
        case .cast:
            path = "android/cast.html"
        case .recap:
            path = "android/recap.html"
        case .tool(let name):
            path = "android/\(name).html"
        }
        return URL(string: "\(AssetSchemeHandler.scheme)://assets/\(path)")!
    }
}
