import SwiftUI

/// Pestañas en píldora (ver docs/ios/ESTETICA.md). El índice es fijo: 0 Novedades, 1 Capri, 2 Chat, 3 Trajes, 4 Ajustes.
struct RootView: View {
    @State private var selection = 0

    private let tabs: [PillTab] = [
        PillTab(id: 0, icon: "sparkles", title: "Novedades"),
        PillTab(id: 1, icon: "face.smiling", title: "Capri"),
        PillTab(id: 2, icon: "bubble.left.and.bubble.right.fill", title: "Chat"),
        PillTab(id: 3, icon: "tshirt.fill", title: "Trajes"),
        PillTab(id: 4, icon: "slider.horizontal.3", title: "Ajustes")
    ]

    var body: some View {
        ZStack(alignment: .bottom) {
            currentTab
            PillTabBar(tabs: tabs, selection: $selection)
        }
    }

    /// Solo la pestaña elegida. Cada una va en HudScreen y deja ~90 pt abajo para la píldora.
    @ViewBuilder
    private var currentTab: some View {
        switch selection {
        case 0:
            HudScreen {
                NewsView(go: { selection = $0 })
                    .padding(.bottom, 90)
            }
        case 1:
            HudScreen {
                HomeView()
                    .padding(.bottom, 90)
            }
        case 2:
            HudScreen {
                NavigationStack {
                    ChatView()
                }
                .hudNavigationChrome()
                .padding(.bottom, 90)
            }
        case 3:
            HudScreen {
                NavigationStack {
                    ClosetView()
                }
                .hudNavigationChrome()
                .padding(.bottom, 90)
            }
        default:
            HudScreen {
                NavigationStack {
                    SettingsView()
                }
                .hudNavigationChrome()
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
