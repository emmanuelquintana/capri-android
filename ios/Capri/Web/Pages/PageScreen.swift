import SwiftUI
import UIKit
import UserNotifications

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
                } else if page == .tool("meds") || page == .tool("leave") || page == .tool("breaks") {
                    // (1.18) Medicinas, Hora de salir y Pausas activas avisan con la app cerrada: sin avisos, no suenan.
                    NoticesOffNotice()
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

/// (1.18) El aviso de que los avisos de Capri están apagados (Medicinas, Hora de salir, Pausas activas). Sin ellos,
/// los recordatorios no suenan con la app cerrada. Solo aparece si iOS los tiene denegados; se mira al abrir la
/// pantalla y cada vez que la app vuelve a primer plano (por si se cambió en Ajustes del iPhone).
private struct NoticesOffNotice: View {
    @State private var denied = false

    var body: some View {
        Group {
            if denied {
                HStack(spacing: 12) {
                    Text(T("Los avisos de Capri están apagados: sin ellos esto no puede sonar con la app cerrada. Actívalos en Ajustes del iPhone."))
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.yellow)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Button(T("Abrir Ajustes")) {
                        if let url = URL(string: UIApplication.openSettingsURLString) {
                            UIApplication.shared.open(url)
                        }
                    }
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.paper)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                .background(Hud.ink)
            }
        }
        .task { await refresh() }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in
            Task { await refresh() }
        }
    }

    private func refresh() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        denied = settings.authorizationStatus == .denied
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
