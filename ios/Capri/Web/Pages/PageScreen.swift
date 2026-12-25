import SwiftUI

/// Una página de la capa web en una pantalla de la app (Juegos, Vestuario, Música), con su objeto de puente.
struct PageScreen: View {
    let page: WebPage
    @StateObject private var session: PageSession

    /// `onClose` es lo que hace `done()` de la página (cerrar la hoja, si la pantalla es una).
    init(page: WebPage, onClose: (() -> Void)? = nil) {
        self.page = page
        _session = StateObject(wrappedValue: PageSession.make(page, onClose: onClose))
    }

    var body: some View {
        CapriWebView(page: page, bridge: session.bridge, session: session)
            // (1.18) Automatizaciones: en iPhone las reglas corren solo con Capri abierta. Aviso nativo: la página es la de Android.
            .safeAreaInset(edge: .top) {
                if page == .tool("automations") {
                    AutomationsNotice()
                }
            }
            .onAppear {
                // La pestaña de Música se pone al día al volver a ella (como capriMusicShown en Android).
                if page == .music {
                    session.run("window.capriMusicShown && capriMusicShown()")
                }
            }
    }
}

/// (1.18) El aviso de Automatizaciones en iPhone: sus reglas corren solo mientras Capri está abierta.
private struct AutomationsNotice: View {
    var body: some View {
        Text(T("En iPhone las reglas solo funcionan con Capri abierta"))
            .font(HudFont.mono(12))
            .foregroundStyle(Hud.yellow)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .background(Hud.ink)
    }
}
