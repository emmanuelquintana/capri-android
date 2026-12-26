import Foundation

/// «page:open» (HostBridge.kt): la página pide abrir otra (p. ej. «abre mi agenda» por voz). Como en Android, solo se
/// abren las de su lista; una página desconocida se ignora sin error, y la respuesta es null. La hoja la presenta RootView
/// (AppNavigator.sheet, Navigation.swift).
enum PageOpenHandlers {
    static let handled: Set<String> = ["page:open"]

    /// La página que se abre con ese nombre, o nil si no es una de las de Android (o si su archivo no está en el bundle).
    static func page(for name: String) -> WebPage? {
        switch name {
        case "games":
            // La sala de juegos (sin juego abierto), como PageActivity.open(service, "games").
            return .games(game: "")
        case "chatlog":
            return .chatlog
        case "neuro":
            return .neuro
        // (1.18) Las páginas nuevas de Android (breaks … stories) abren por su nombre, igual que las de siempre.
        case "calendar", "lists", "bills", "habits", "routines", "places", "moments", "widgets", "automations", "meetings", "breaks", "breathe", "care", "cook", "friends", "journal", "leave", "meds", "mood", "room", "school", "stories":
            return ToolPages.isBundled(name) ? .tool(name) : nil
        default:
            return nil
        }
    }
}

/// Registra «page:open». Va antes de registerUnsupportedHandlers (o se quita de su tabla), o el valor vacío lo sustituye.
func registerPageOpenHandlers(_ bridge: CapriBridge) {
    bridge.register("page:open") { args in
        let name = BridgeArgs.string(args, "page")
        await MainActor.run {
            guard let page = PageOpenHandlers.page(for: name) else { return }
            // Si esa página ya es la hoja abierta, no se vuelve a presentar (como PageActivity en Android).
            guard AppNavigator.shared.sheet != AppSheet.page(page) else { return }
            AppNavigator.shared.sheet = .page(page)
        }
        return NSNull()
    }
}
