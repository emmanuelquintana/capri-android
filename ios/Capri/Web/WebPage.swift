import Foundation

/// Páginas de la capa web, con las mismas rutas que Android sirve (Overlay.kt y PageActivity).
enum WebPage: Equatable {
    case renderer
    case closet(store: Bool)
    case games
    case chatlog
    case neuro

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
        }
        return URL(string: "\(AssetSchemeHandler.scheme)://assets/\(path)")!
    }
}
