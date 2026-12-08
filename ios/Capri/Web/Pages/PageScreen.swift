import SwiftUI

/// Una página de la capa web en una pantalla de la app (Juegos, Vestuario, Música), con su objeto de puente.
struct PageScreen: View {
    let page: WebPage
    @StateObject private var session: PageSession

    init(page: WebPage) {
        self.page = page
        _session = StateObject(wrappedValue: PageSession.make(page))
    }

    var body: some View {
        CapriWebView(page: page, bridge: session.bridge, session: session)
            .onAppear {
                // La pestaña de Música se pone al día al volver a ella (como capriMusicShown en Android).
                if page == .music {
                    session.run("window.capriMusicShown && capriMusicShown()")
                }
            }
    }
}
