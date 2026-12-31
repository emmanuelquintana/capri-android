import CapriCore
import SwiftUI
import UIKit

/// Novedades (pestaña 0), como la pestaña principal de Android: cabecera, comandos, tienda, comunidad, apoyo,
/// historial y «¿CÓMO LE PONGO SU VOZ?». Las actualizaciones, el recorrido y la lista de versiones están en la
/// campanita (NewsPopup.swift). `go` cambia de pestaña: 1 Capri, 2 Chat, 3 Trajes, 4 Ajustes.
struct NewsView: View {
    let go: (Int) -> Void

    @State private var query = ""
    @State private var showCommands = false
    @State private var showLicense = false
    @State private var openReleases: Set<String> = []
    private let releases = NewsChangelog.load()
    private let releasesURL = URL(string: "https://github.com/emmanuelquintana/capri-android/releases")!
    @FocusState private var searchFocused: Bool
    /// (1.17) Descubre: «Ver todo» muestra los ocho consejos; por defecto, tres según el día.
    @State private var showAllTips = false
    /// (1.17) La comunidad plegada al final de Inicio.
    @State private var showCommunity = false
    /// (1.18) «Modo fácil» (EasyMode.swift): con él encendido, Inicio deja tres botones grandes y oculta algunos bloques.
    @AppStorage(EasyMode.key) private var easy = false

    private let donateURL = URL(string: "https://paypal.me/Joseemmanuelq")!
    private let coffeeURL = URL(string: "https://buymeacoffee.com/capri_emma")!
    private let patreonURL = URL(string: "https://www.patreon.com/cw/capriapp")!
    // Los mismos enlaces que la pestaña de novedades de Android (MainActivity.kt: DISCORD, TIKTOK, X).
    private let discordURL = URL(string: "https://discord.gg/AeS7ccArY")!
    private let tiktokURL = URL(string: "https://www.tiktok.com/@emma180516_")!
    private let xURL = URL(string: "https://x.com/kiritor23")!

    init(go: @escaping (Int) -> Void) {
        self.go = go
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    // (1.18) «Modo fácil»: arriba de todo lo que se queda, tres botones grandes (como easyHome() en Android)
                    if easy {
                        easyButtons
                    }
                    // (1.16.3, Emma) Tu recap, justo bajo la cabecera: lo primero que se pulsa (como en Android)
                    if EasyMode.homeKeeps("recap", on: easy) {
                        Button(RecapText.text(.button).uppercased() + " ›") {
                            AppNavigator.shared.open("recap", extra: [:])
                        }
                        .buttonStyle(HudButtonStyle(.main))
                        .frame(maxWidth: .infinity)
                    }
                    // (1.17) Descubre: lo que Capri puede hacer, tres consejos al día (ocho en total)
                    if !easy { discoverCard }
                    if EasyMode.homeKeeps("commands", on: easy) {
                        commandsCard
                    }
                    if !easy {
                        memoriesCard

                        // Igual que la búsqueda de «voz» (pestaña Ajustes).
                        Button(T("¿Cómo le pongo su voz?").uppercased()) {
                            go(4)
                        }
                        .buttonStyle(HudButtonStyle(.line))
                        .frame(maxWidth: .infinity)
                    }

                    // Actualizaciones, recorrido y lo nuevo por versión
                    UpdateBanner()
                    // (1.18) Esta semana en Capri: una cosa que aún no has probado (Discover.swift), sin avisos
                    DiscoverCard()
                    if !easy {
                        #if !STORE
                        versionCard
                        #endif
                        Button(T("Ver lo nuevo (recorrido)").uppercased()) {
                            if let newest = releases.first?.id { openReleases.insert(newest) }
                        }
                        .buttonStyle(HudButtonStyle(.line))
                        .frame(maxWidth: .infinity)
                        NewsReleaseList(releases: releases, openReleases: $openReleases)
                    }

                    // (1.17) la comunidad, plegada en una sola tarjeta al final: Discord, donar, TikTok y X
                    if EasyMode.homeKeeps("community", on: easy) {
                        communitySection
                    }

                    licenseLink
                }
                .padding(.horizontal, 20)
                .padding(.top, 12)
                // Espacio para la barra de pestañas flotante.
                .padding(.bottom, 120)
            }
        }
        .sheet(isPresented: $showCommands) {
            CommandsSheet()
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showLicense) {
            NewsLicenseView()
        }
    }

    // MARK: - Modo fácil

    /// (1.18) «Modo fácil»: tres botones grandes (Android easyHome()): hablar con Capri, la ayuda (el recorrido de lo nuevo)
    /// y volver a la app completa. Los textos son los de Android (easy_talk, easy_help, easy_off).
    private var easyButtons: some View {
        VStack(alignment: .leading, spacing: 14) {
            easyButton(T("Hablar con Capri"), .main) {
                AppNavigator.shared.requestedTab = .chat
            }
            easyButton(T("Ayuda"), .line) {
                AppNavigator.shared.sheet = .tour
            }
            easyButton(T("Volver a la app completa"), .line) {
                EasyMode.set(false)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Un botón de Inicio en modo fácil: 25 % más alto que los de siempre (el dedo lo encuentra mejor).
    private func easyButton(_ title: String, _ kind: HudButtonStyle.Kind, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .frame(maxWidth: .infinity, minHeight: 62)
        }
        .buttonStyle(HudButtonStyle(kind))
        .frame(maxWidth: .infinity)
    }

    // MARK: - Cabecera

    private var header: some View {
        HStack(spacing: 14) {
            Group {
                if let url = AssetStore.shared.url(for: "capri-face.png"),
                   let image = UIImage(contentsOfFile: url.path) {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    Hud.ink2
                }
            }
            .frame(width: 84, height: 84)
            .clipped()
            .overlay(Rectangle().stroke(Hud.yellow, lineWidth: 2))
            .background(Hud.mane.offset(x: 5, y: 5))
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: "/// PROJECT CAPRICORN")
                    .font(HudFont.mono(12)).tracking(1.4).foregroundStyle(Hud.mane)
                Text(verbatim: "CAPRI")
                    .font(HudFont.head(46)).foregroundStyle(Hud.yellow)
                Text(verbatim: "IOS // v\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?")")
                    .font(HudFont.mono(12)).foregroundStyle(Hud.paper3)
            }
        }
    }

    /// Lleva a la pestaña que corresponde a lo escrito; si no coincide nada, no hace nada.
    private func route(_ text: String) {
        let q = text.lowercased()
        let target: Int?
        if q.contains("traje") || q.contains("outfit") {
            target = 3
        } else if q.contains("chat") {
            target = 2
        } else if q.contains("voz") || q.contains("ajustes") {
            target = 4
        } else {
            target = nil
        }
        guard let target else { return }
        query = ""
        searchFocused = false
        go(target)
    }

    /// Versión y búsqueda de actualización. Solo fuera de la versión de la App Store: ahí la actualiza la tienda.
    @ObservedObject private var updates = UpdateChecker.shared

    private var versionCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel(T("Actualizaciones"))
            Text(String(format: T("Versión %@. Las versiones nuevas están en las releases del proyecto."), Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"))
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            // (1.15.5) busca en ese momento (sin esperar las 3 horas) y dice qué encontró
            Button(T("Buscar actualización ahora").uppercased() + " ›") {
                Task { await updates.check(force: true) }
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            .disabled(updates.checking)
            Text(verbatim: updates.status())
                .font(HudFont.mono(12))
                .foregroundStyle(updates.lastError != nil ? Hud.red : (updates.available == nil ? Hud.green : Hud.yellow))
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    private var licenseLink: some View {
        Button(T("Licencia")) {
            showLicense = true
        }
        .buttonStyle(.plain)
        .font(HudFont.mono(11))
        .tracking(1.2)
        .foregroundStyle(Hud.paper3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 4)
    }

    // MARK: - Tarjetas

    private var commandsCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel(T("Comandos"))
            Text(T("Lo que le puedes pedir a Capri: escríbele o dicta en su chat, cambia de traje en Trajes y ajusta el modo bajo consumo y la voz en Ajustes."))
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button(T("Ver todos los comandos").uppercased() + " ›") {
                showCommands = true
            }
            .buttonStyle(HudButtonStyle(.green))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// (1.17) Descubre: tres consejos (el día elige cuáles, como en Android) o los ocho con «Ver todo». Cada uno abre
    /// lo que nombra.
    private var discoverCard: some View {
        let tips = DiscoverTip.all
        let start = (Calendar.current.ordinality(of: .day, in: .year, for: Date()) ?? 1) % tips.count
        let picked: [DiscoverTip] = showAllTips
            ? tips
            : (0..<3).map { tips[(start + $0) % tips.count] }
        return VStack(alignment: .leading, spacing: 10) {
            HudLabel(Ui17Text.text(.discoverTitle), color: Hud.cyan)
            ForEach(picked) { tip in
                discoverRow(tip)
            }
            Button(Ui17Text.text(showAllTips ? .discoverLess : .discoverMore)) {
                showAllTips.toggle()
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate(frame: Hud.cyan)
    }

    /// Una fila de Descubre: el título, una línea de cómo, y un chevron. Un toque hace su acción.
    private func discoverRow(_ tip: DiscoverTip) -> some View {
        Button {
            openDiscover(tip.target)
        } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(verbatim: Ui17Text.text(tip.title))
                        .font(HudFont.head(15))
                        .foregroundStyle(Hud.paper)
                    Text(verbatim: Ui17Text.text(tip.how))
                        .font(HudFont.body(12))
                        .foregroundStyle(Hud.paper2)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 8)
                Text("›")
                    .font(HudFont.head(20))
                    .foregroundStyle(Hud.cyan)
            }
            .padding(.vertical, 6)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    /// (1.17) Abre lo que nombra un consejo: la hoja de voz o de IA, su pestaña, la lista de comandos o la pestaña de Ajustes.
    private func openDiscover(_ target: DiscoverTip.Target) {
        switch target {
        case .voice:
            AppNavigator.shared.open("voice", extra: [:])
        case .ai:
            AppNavigator.shared.open("ai", extra: [:])
        case .settings:
            AppNavigator.shared.requestedTab = .settings
        case .style:
            AppNavigator.shared.requestedTab = .closet
        case .games:
            AppNavigator.shared.requestedTab = .games
        case .commands:
            showCommands = true
        }
    }

    /// (1.17) La comunidad plegada: un encabezado con + / –; abierta, Discord, donar (si la versión lo tiene), TikTok y X.
    /// Los textos de Android: community_discord, community_tiktok, community_x.
    private var communitySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button {
                withAnimation(.easeOut(duration: 0.2)) {
                    showCommunity.toggle()
                }
            } label: {
                HStack {
                    HudLabel(T("Comunidad"), color: Hud.red)
                    Spacer(minLength: 8)
                    Text(showCommunity ? "–" : "+")
                        .font(HudFont.head(20))
                        .foregroundStyle(Hud.red)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if showCommunity {
                Text(verbatim: Ui17Text.text(.communityHow))
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper2)
                    .fixedSize(horizontal: false, vertical: true)
                Button(T("Entrar al Discord") + " ↗") {
                    UIApplication.shared.open(discordURL)
                }
                .buttonStyle(HudButtonStyle(.line))
                .frame(maxWidth: .infinity)
                #if !STORE
                // Solo fuera de la versión de la App Store (ReleaseStore define STORE), como en Android sin Play.
                Button {
                    UIApplication.shared.open(donateURL)
                } label: {
                    Label(T("Donar").uppercased(), systemImage: "heart")
                }
                .buttonStyle(HudButtonStyle(.green))
                .frame(maxWidth: .infinity)
                // (1.17, Emma) además de PayPal: Buy Me a Coffee y Patreon (nombres de marca, iguales en todo idioma)
                Button("Buy Me a Coffee ↗") {
                    UIApplication.shared.open(coffeeURL)
                }
                .buttonStyle(HudButtonStyle(.line))
                .frame(maxWidth: .infinity)
                Button("Patreon ↗") {
                    UIApplication.shared.open(patreonURL)
                }
                .buttonStyle(HudButtonStyle(.line))
                .frame(maxWidth: .infinity)
                #endif
                Button(T("Seguir en TikTok") + " ↗") {
                    UIApplication.shared.open(tiktokURL)
                }
                .buttonStyle(HudButtonStyle(.line))
                .frame(maxWidth: .infinity)
                Button(T("Seguir en X (Twitter)") + " ↗") {
                    UIApplication.shared.open(xURL)
                }
                .buttonStyle(HudButtonStyle(.line))
                .frame(maxWidth: .infinity)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate(frame: Hud.red)
    }

    /// Su historial de chat y sus neurodanzas (textos de values-es: p_chatlog_how, p_neuro_how).
    private var memoriesCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel(T("Historial y neurodanzas"))
            Text(T("Todas tus pláticas con ella."))
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button(T("Historial").uppercased() + " ›") {
                AppNavigator.shared.open("chatlog", extra: [:])
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            Text(T("Las neurodanzas que graba para ti."))
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button(T("Neurodanzas").uppercased() + " ›") {
                AppNavigator.shared.open("neuro", extra: [:])
            }
            .buttonStyle(HudButtonStyle(.green))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

}

/// (1.17) Un consejo de Descubre: su título y su línea de cómo (las claves de Ui17Text) y adónde lleva.
struct DiscoverTip: Identifiable {
    /// Adónde lleva el toque: una hoja (voz, IA), una pestaña o la lista de comandos.
    enum Target {
        case voice
        case ai
        case settings
        case style
        case games
        case commands
    }

    let id: Int
    let title: Ui17Text.Key
    let how: Ui17Text.Key
    let target: Target

    /// Los ocho consejos, en el orden de Android (d_voice … d_home).
    static let all: [DiscoverTip] = [
        DiscoverTip(id: 0, title: .dVoice, how: .dVoiceHow, target: .voice),
        DiscoverTip(id: 1, title: .dAi, how: .dAiHow, target: .ai),
        DiscoverTip(id: 2, title: .dAccount, how: .dAccountHow, target: .settings),
        DiscoverTip(id: 3, title: .dNews, how: .dNewsHow, target: .settings),
        DiscoverTip(id: 4, title: .dStyle, how: .dStyleHow, target: .style),
        DiscoverTip(id: 5, title: .dCmds, how: .dCmdsHow, target: .commands),
        DiscoverTip(id: 6, title: .dGames, how: .dGamesHow, target: .games),
        DiscoverTip(id: 7, title: .dHome, how: .dHomeHow, target: .settings),
    ]
}

/// «Licencia»: el texto de assets/capri/LICENSE del bundle, como en Android.
private struct NewsLicenseView: View {
    @Environment(\.dismiss) private var dismiss

    private var text: String {
        guard let url = Bundle.main.resourceURL?.appendingPathComponent("assets/capri/LICENSE"),
              let body = try? String(contentsOf: url, encoding: .utf8) else {
            return T("La licencia no está en esta versión de la app.")
        }
        return body
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HudLabel(T("Licencia"))
                    Text(verbatim: text)
                        .font(HudFont.mono(11))
                        .foregroundStyle(Hud.paper2)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Button(T("Cerrar").uppercased()) {
                        dismiss()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)
                }
                .padding(20)
            }
        }
    }
}
