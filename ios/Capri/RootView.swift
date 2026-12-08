import SwiftUI

/// Pestañas en píldora (ver docs/ios/ESTETICA.md), en el orden de MainActivity.kt: Chat, Novedades, Juegos, Sueño,
/// Vestuario, Música y Ajustes al final. La pestaña Capri (el personaje) va junto a Novedades. Novedades es la inicial.
enum AppTab: Int, CaseIterable {
    case chat
    case news
    case capri
    case games
    case sleep
    case closet
    case music
    case settings

    var title: String {
        switch self {
        case .chat: return "Chat"
        case .news: return "Novedades"
        case .capri: return "Capri"
        case .games: return "Juegos"
        case .sleep: return "Sueño"
        case .closet: return "Vestuario"
        case .music: return "Música"
        case .settings: return "Ajustes"
        }
    }

    var icon: String {
        switch self {
        case .chat: return "bubble.left.and.bubble.right.fill"
        case .news: return "sparkles"
        case .capri: return "face.smiling"
        case .games: return "gamecontroller.fill"
        case .sleep: return "moon.zzz.fill"
        case .closet: return "tshirt.fill"
        case .music: return "music.note"
        case .settings: return "slider.horizontal.3"
        }
    }

    /// Los números de antes (NewsView.go: 0 Novedades, 1 Capri, 2 Chat, 3 Trajes, 4 Ajustes).
    static func fromLegacy(_ index: Int) -> AppTab {
        switch index {
        case 0: return .news
        case 1: return .capri
        case 2: return .chat
        case 3: return .closet
        default: return .settings
        }
    }
}

struct RootView: View {
    @State private var selection: AppTab = .news
    /// Pestañas y hojas pedidas desde los ajustes o Novedades (Navigation.swift).
    @ObservedObject private var navigator = AppNavigator.shared
    /// Vestuario nativo (la pantalla de antes). Por defecto, la página de Vestuario de Android (closet.html).
    @AppStorage("capri.nativeCloset") private var nativeCloset = false

    private var tabs: [PillTab] {
        AppTab.allCases.map { PillTab(id: $0.rawValue, icon: $0.icon, title: $0.title) }
    }

    private var selectionIndex: Binding<Int> {
        Binding(
            get: { selection.rawValue },
            set: { selection = AppTab(rawValue: $0) ?? .news }
        )
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            currentTab
            PillTabBar(tabs: tabs, selection: selectionIndex)
        }
        .onChange(of: navigator.requestedTab) { _, tab in
            guard let tab else { return }
            selection = tab
            navigator.requestedTab = nil
        }
        .sheet(item: $navigator.sheet) { sheet in
            sheetContent(sheet)
        }
    }

    /// La hoja pedida: una página de la capa web (Historial, Neurodanzas, Cast, la tienda o un juego) o Ajustes › Voz.
    @ViewBuilder
    private func sheetContent(_ sheet: AppSheet) -> some View {
        switch sheet {
        case .page(let page):
            HudScreen {
                PageScreen(page: page, onClose: { AppNavigator.shared.sheet = nil })
            }
        case .voice:
            NavigationStack {
                VoiceSettingsView()
            }
            .hudNavigationChrome()
        case .sleep:
            SleepView()
        }
    }

    /// «Busca cualquier cosa en Capri»: salta a la pestaña (o pantalla de voz) del resultado.
    private var searchBar: some View {
        CapriSearchBar { hit in
            if hit.destination == "voice" {
                AppNavigator.shared.open("voice", extra: [:])
            } else {
                selection = hit.tab
            }
        }
        .padding(.top, 8)
    }

    /// Solo la pestaña elegida. Cada una va en HudScreen y deja ~90 pt abajo para la píldora.
    @ViewBuilder
    private var currentTab: some View {
        switch selection {
        case .news:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    UpdateBanner()
                    NewsView(go: { selection = AppTab.fromLegacy($0) })
                }
                .padding(.bottom, 90)
            }
        case .capri:
            HudScreen {
                HomeView()
                    .padding(.bottom, 90)
            }
        case .chat:
            HudScreen {
                NavigationStack {
                    ChatView()
                }
                .hudNavigationChrome()
                .padding(.bottom, 90)
            }
        case .games:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    GamesTabView(
                        openGame: { AppNavigator.shared.sheet = .page(.games(game: $0)) },
                        openRoom: { AppNavigator.shared.sheet = .page(.games(game: "")) })
                }
                .padding(.bottom, 90)
            }
        case .sleep:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    FunctionsTabView(openSleep: { AppNavigator.shared.sheet = .sleep })
                }
                .padding(.bottom, 90)
            }
        case .closet:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    if nativeCloset {
                        NavigationStack {
                            ClosetView()
                        }
                        .hudNavigationChrome()
                    } else {
                        StyleTabView(
                            openCloset: { AppNavigator.shared.sheet = .page(.closet(store: false)) },
                            openStore: { AppNavigator.shared.sheet = .page(.closet(store: true)) })
                    }
                }
                .padding(.bottom, 90)
            }
        case .music: return "Música"
        case .settings: return "Ajustes"
        }
    }

    var icon: String {
        switch self {
        case .chat: return "bubble.left.and.bubble.right.fill"
        case .news: return "sparkles"
        case .capri: return "face.smiling"
        case .games: return "gamecontroller.fill"
        case .sleep: return "moon.zzz.fill"
        case .closet: return "tshirt.fill"
        case .music: return "music.note"
        case .settings: return "slider.horizontal.3"
        }
    }

    /// Los números de antes (NewsView.go: 0 Novedades, 1 Capri, 2 Chat, 3 Trajes, 4 Ajustes).
    static func fromLegacy(_ index: Int) -> AppTab {
        switch index {
        case 0: return .news
        case 1: return .capri
        case 2: return .chat
        case 3: return .closet
        default: return .settings
        }
    }
}

struct RootView: View {
    @State private var selection: AppTab = .news
    /// Pestañas y hojas pedidas desde los ajustes o Novedades (Navigation.swift).
    @ObservedObject private var navigator = AppNavigator.shared
    /// Vestuario nativo (la pantalla de antes). Por defecto, la página de Vestuario de Android (closet.html).
    @AppStorage("capri.nativeCloset") private var nativeCloset = false

    private var tabs: [PillTab] {
        AppTab.allCases.map { PillTab(id: $0.rawValue, icon: $0.icon, title: $0.title) }
    }

    private var selectionIndex: Binding<Int> {
        Binding(
            get: { selection.rawValue },
            set: { selection = AppTab(rawValue: $0) ?? .news }
        )
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            currentTab
            PillTabBar(tabs: tabs, selection: selectionIndex)
        }
        .onChange(of: navigator.requestedTab) { _, tab in
            guard let tab else { return }
            selection = tab
            navigator.requestedTab = nil
        }
        .sheet(item: $navigator.sheet) { sheet in
            sheetContent(sheet)
        }
    }

    /// La hoja pedida: una página de la capa web (Historial, Neurodanzas, Cast, la tienda o un juego) o Ajustes › Voz.
    @ViewBuilder
    private func sheetContent(_ sheet: AppSheet) -> some View {
        switch sheet {
        case .page(let page):
            HudScreen {
                PageScreen(page: page, onClose: { AppNavigator.shared.sheet = nil })
            }
        case .voice:
            NavigationStack {
                VoiceSettingsView()
            }
            .hudNavigationChrome()
        case .sleep:
            SleepView()
        }
    }

    /// «Busca cualquier cosa en Capri»: salta a la pestaña (o pantalla de voz) del resultado.
    private var searchBar: some View {
        CapriSearchBar { hit in
            if hit.destination == "voice" {
                AppNavigator.shared.open("voice", extra: [:])
            } else {
                selection = hit.tab
            }
        }
        .padding(.top, 8)
    }

    /// Solo la pestaña elegida. Cada una va en HudScreen y deja ~90 pt abajo para la píldora.
    @ViewBuilder
    private var currentTab: some View {
        switch selection {
        case .news:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    UpdateBanner()
                    NewsView(go: { selection = AppTab.fromLegacy($0) })
                }
                .padding(.bottom, 90)
            }
        case .capri:
            HudScreen {
                HomeView()
                    .padding(.bottom, 90)
            }
        case .chat:
            HudScreen {
                NavigationStack {
                    ChatView()
                }
                .hudNavigationChrome()
                .padding(.bottom, 90)
            }
        case .games:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    GamesTabView(
                        openGame: { AppNavigator.shared.sheet = .page(.games(game: $0)) },
                        openRoom: { AppNavigator.shared.sheet = .page(.games(game: "")) })
                }
                .padding(.bottom, 90)
            }
        case .sleep:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    FunctionsTabView(openSleep: { AppNavigator.shared.sheet = .sleep })
                }
                .padding(.bottom, 90)
            }
        case .closet:
            HudScreen {
                Group {
                    if nativeCloset {
                        NavigationStack {
                            ClosetView()
                        }
                        .hudNavigationChrome()
                    } else {
                        PageScreen(page: .closet(store: false))
                    }
                }
                .padding(.bottom, 90)
            }
        case .music:
            HudScreen {
                MusicTabView()
                    .padding(.bottom, 90)
            }
        case .settings:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    NavigationStack {
                        SettingsView()
                    }
                    .hudNavigationChrome()
                }
                .padding(.bottom, 90)
            }
        }
    }
}

private extension View {
    /// Barra de navegación del sistema sin fondo y con colores de modo oscuro, para que encaje sobre el ink.
    func hudNavigationChrome() -> some View {
        self
            .toolbarBackground(.hidden, for: .navigationBar)
            .toolbarColorScheme(.dark, for: .navigationBar)
    }
}
