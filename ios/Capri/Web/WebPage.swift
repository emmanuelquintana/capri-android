import Foundation

/// Páginas de la capa web, con las mismas rutas que Android sirve (Overlay.kt, PageActivity, ClosetActivity, MusicTab).
enum WebPage: Equatable {
    /// El personaje (shader, cerebro, frases): window.CapriNative, sin objeto de página.
    case renderer
    /// Vestuario (closet.html) y su tienda comunitaria (?store=1). Objeto: window.CapriCloset.
    case closet(store: Bool)
    /// Juegos (games.html). Objeto: window.CapriPage.
    case games
    /// Chat registrado (chatlog.html). Objeto: window.CapriPage.
    case chatlog
    /// Neurodanzas (neuro.html). Objeto: window.CapriPage.
    case neuro
    /// Música (music.html?embed=1, la pestaña). Objeto: window.CapriPage (music, done, haptic, info).
    case music

    /// Nombre del objeto puente que la página espera en window; nil si no tiene (el personaje).
    var bridgeGlobal: String? {
        switch self {
        case .renderer:
            return nil
        case .closet:
            return "CapriCloset"
        case .games, .chatlog, .neuro, .music:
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
        }
        return URL(string: "\(AssetSchemeHandler.scheme)://assets/\(path)")!
    }
}
