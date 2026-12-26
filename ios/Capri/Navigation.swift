import Foundation
import OSLog

/// Una hoja que se presenta sobre la app (Historial, Neurodanzas, la cara en otra pantalla, Ajustes de voz).
enum AppSheet: Identifiable, Equatable {
    case page(WebPage)
    case voice
    case ai
    case sleep
    /// (1.17) La vista guiada de lo nuevo (Tour.swift).
    case tour
    /// (1.17) Ajustes recomendados para este teléfono, una vez por versión menor (Setup/RecommendedView.swift).
    case recommended
    /// (1.18) «Reportar con un toque» (Report/QuickReportSheet.swift): lo que va en el reporte, en QuickReport.pending.
    case quickReport

    var id: String { String(describing: self) }
}

/// Lo que en Android eran los Intent (PageActivity, CastActivity, ClosetActivity, EXTRA_TAB): los ajustes y las
/// pantallas piden una pantalla por nombre y RootView cambia de pestaña o presenta la hoja.
/// Nombres: chatlog, neuro, cast, closet (store=1 abre la tienda), games (game=id), voice (Ajustes › Voz), ai (Ajustes › Idioma y su IA),
/// y las páginas propias de Android (calendar, lists, bills, habits, routines, places, moments, widgets; ver ToolPages).
final class AppNavigator: ObservableObject {
    static let shared = AppNavigator()

    private let log = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "navigation")

    /// Pestaña que RootView debe mostrar; RootView la pone a nil al usarla.
    @Published var requestedTab: AppTab?
    /// Hoja que RootView presenta; al cerrarla vuelve a nil.
    @Published var sheet: AppSheet?

    func open(_ screen: String, extra: [String: String]) {
        switch screen {
        case "chatlog":
            sheet = .page(.chatlog)
        case "neuro":
            sheet = .page(.neuro)
        case "cast":
            sheet = .page(.cast)
        case "recap":
            sheet = .page(.recap)
        case "closet":
            if extra["store"] == "1" {
                sheet = .page(.closet(store: true))
            } else {
                requestedTab = .closet
            }
        case "games":
            if let game = extra["game"], !game.isEmpty {
                sheet = .page(.games(game: game))
            } else {
                requestedTab = .games
            }
        case "voice":
            // Ajustes › Voz: se muestra la pestaña de Ajustes y encima la pantalla de voz.
            requestedTab = .settings
            sheet = .voice
        case "ai":
            // Ajustes › Idioma y su IA: igual que Ajustes › Voz, la pestaña de Ajustes y encima la pantalla.
            requestedTab = .settings
            sheet = .ai
        case "calendar", "lists", "bills", "habits", "routines", "places", "moments", "widgets", "automations", "meetings", "breaks", "breathe", "care", "cook", "friends", "journal", "leave", "meds", "mood", "room", "school", "stories":
            // Las páginas propias de Android (ToolPages): Momentos y Mis widgets solo si su archivo está en el bundle.
            // (1.18) Las 12 páginas nuevas (pausas, respirar, cuidar el dinero, cocinar, amigos, diario, hora de salir,
            // medicinas, ánimo, su cuarto, escuela, cuentos) entran igual por su nombre.
            if ToolPages.isBundled(screen) {
                sheet = .page(.tool(screen))
            } else {
                log.info("pantalla sin archivo en el bundle: \(screen, privacy: .public)")
            }
        default:
            log.info("pantalla desconocida: \(screen, privacy: .public)")
        }
    }
}
