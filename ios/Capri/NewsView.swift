import SwiftUI
import UIKit

/// Novedades (pestaña 0), como la pestaña principal de Android: búsqueda, «VER LO NUEVO» y «¿CÓMO LE PONGO SU VOZ?»,
/// «// LO NUEVO» con la lista de versiones (CHANGELOG.md) y, debajo, las tarjetas que solo tiene iOS.
/// `go` cambia de pestaña: 1 Capri, 2 Chat, 3 Trajes, 4 Ajustes.
struct NewsView: View {
    let go: (Int) -> Void

    @State private var query = ""
    @State private var showCommands = false
    @State private var showLicense = false
    @State private var releases: [NewsRelease] = []
    @State private var openReleases: Set<String> = []
    @FocusState private var searchFocused: Bool

    private let storeURL = URL(string: "https://capri-web-sdkn.vercel.app/")!
    private let donateURL = URL(string: "https://paypal.me/Joseemmanuelq")!
    // Los mismos enlaces que la pestaña de novedades de Android (MainActivity.kt: DISCORD, TIKTOK, X).
    private let discordURL = URL(string: "https://discord.gg/hmh783tfn")!
    private let tiktokURL = URL(string: "https://www.tiktok.com/@emma180516_")!
    private let xURL = URL(string: "https://x.com/kiritor23")!
    private let releasesURL = URL(string: "https://github.com/emmanuelquintana/capri-android/releases")!

    init(go: @escaping (Int) -> Void) {
        self.go = go
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    commandsCard
                    storeCard
                    communityCard
                    #if !STORE
                    donateCard
                    versionCard
                    #endif
                    memoriesCard

                    Button("VER LO NUEVO (RECORRIDO)") {
                        showNewest()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)
                    // Igual que la búsqueda de «voz» (pestaña Ajustes).
                    Button("¿CÓMO LE PONGO SU VOZ?") {
                        go(4)
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)

                    releasesSection

                    licenseLink
                }
                .padding(.horizontal, 20)
                .padding(.top, 12)
                // Espacio para la barra de pestañas flotante.
                .padding(.bottom, 120)
            }
        }
        .onAppear {
            if releases.isEmpty {
                releases = NewsChangelog.load()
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

    // MARK: - Lo nuevo

    /// Abre la versión más nueva. Aún no hay recorrido guiado en iOS: se despliega el último cambio.
    private func showNewest() {
        guard let newest = releases.first?.id else { return }
        withAnimation(.easeInOut(duration: 0.15)) {
            openReleases.insert(newest)
        }
    }

    private func toggle(_ id: String) {
        if openReleases.contains(id) {
            openReleases.remove(id)
        } else {
            openReleases.insert(id)
        }
    }

    private var releasesSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HudLabel("LO NUEVO")
            if releases.isEmpty {
                Text("El registro de cambios no está en esta versión. Las versiones nuevas están en las releases del proyecto.")
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper3)
                    .fixedSize(horizontal: false, vertical: true)
            } else {
                ForEach(Array(releases.enumerated()), id: \.element.id) { index, release in
                    releaseRow(release, isNewest: index == 0)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Una versión: «v1.13.11  9 cambios · toca para verlos  ▾». La primera, con marco amarillo y copia roja.
    private func releaseRow(_ release: NewsRelease, isNewest: Bool) -> some View {
        let isOpen = openReleases.contains(release.id)
        return VStack(alignment: .leading, spacing: 10) {
            Button {
                withAnimation(.easeInOut(duration: 0.15)) {
                    toggle(release.id)
                }
            } label: {
                HStack(spacing: 10) {
                    Text(release.id)
                        .font(HudFont.mono(16))
                        .foregroundStyle(isNewest ? Hud.yellow : Hud.paper)
                    Text(countLabel(release.changeCount))
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.paper3)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Spacer(minLength: 4)
                    Text("▾")
                        .font(HudFont.mono(14))
                        .foregroundStyle(isNewest ? Hud.red : Hud.paper3)
                        .rotationEffect(.degrees(isOpen ? 180 : 0))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if isOpen {
                ForEach(release.lines) { line in
                    releaseLine(line)
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(
            frame: isNewest ? Hud.yellow : Hud.lineStrong,
            fill: Hud.ink2,
            echo: isNewest ? Hud.red : nil,
            cut: 10,
            stroke: isNewest ? 2 : 1)
        .accessibilityElement(children: .contain)
    }

    private func releaseLine(_ line: NewsChange) -> some View {
        Group {
            if line.isHeading {
                Text(markdown(line.text))
                    .font(HudFont.mono(12))
                    .tracking(1)
                    .foregroundStyle(Hud.green)
                    .padding(.top, 4)
            } else {
                Text(markdown(line.text))
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper2)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// El texto del CHANGELOG lleva **negritas**; si no se puede leer como markdown, sale tal cual.
    private func markdown(_ text: String) -> AttributedString {
        (try? AttributedString(markdown: text)) ?? AttributedString(text)
    }

    private func countLabel(_ count: Int) -> String {
        if count == 1 {
            return "1 cambio · toca para verlo"
        }
        return "\(count) cambios · toca para verlos"
    }

    private var licenseLink: some View {
        Button("Licencia") {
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
            HudLabel("COMANDOS")
            Text("Lo que le puedes pedir a Capri: escríbele o dicta en su chat, cambia de traje en Trajes y ajusta el modo bajo consumo y la voz en Ajustes.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("VER TODOS LOS COMANDOS ›") {
                showCommands = true
            }
            .buttonStyle(HudButtonStyle(.green))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// Discord, TikTok y X (los textos de Android en español: community_discord, community_tiktok, community_x).
    private var communityCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HudLabel("COMUNIDAD")
            Button("Entrar al Discord ↗") {
                UIApplication.shared.open(discordURL)
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            Button("Seguir en TikTok ↗") {
                UIApplication.shared.open(tiktokURL)
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            Button("Seguir en X (Twitter) ↗") {
                UIApplication.shared.open(xURL)
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// Su historial de chat y sus neurodanzas (textos de values-es: p_chatlog_how, p_neuro_how).
    private var memoriesCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("HISTORIAL Y NEURODANZAS")
            Text("Todas tus pláticas con ella.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("HISTORIAL ›") {
                AppNavigator.shared.open("chatlog", extra: [:])
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            Text("Las neurodanzas que graba para ti.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("NEURODANZAS ›") {
                AppNavigator.shared.open("neuro", extra: [:])
            }
            .buttonStyle(HudButtonStyle(.green))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// Versión y búsqueda de actualización. Solo fuera de la versión de la App Store: ahí la actualiza la tienda.
    private var versionCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("ACTUALIZACIONES")
            Text("Versión \(appVersion). Las versiones nuevas están en las releases del proyecto.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("BUSCAR ACTUALIZACIÓN ›") {
                UIApplication.shared.open(releasesURL)
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    private var storeCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                HudLabel("TIENDA COMUNITARIA")
                Spacer(minLength: 8)
                Text("NUEVO")
                    .font(HudFont.mono(11))
                    .tracking(1)
                    .foregroundStyle(Hud.ink)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(Hud.green)
            }
            Text("Skins hechas por la comunidad, con el nombre de quien las dibujó. Se abre en tu navegador.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("ABRIR LA TIENDA ›") {
                UIApplication.shared.open(storeURL)
            }
            .buttonStyle(HudButtonStyle(.main))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// Solo fuera de la versión de la App Store (ReleaseStore define STORE), como en Android sin Play.
    #if !STORE
    private var donateCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("APOYAR", color: Hud.yellow)
            Text("Capri es gratis, sin anuncios y sin cuenta, y la hago yo. Si te gusta y puedes, una donación me ayuda a seguir mejorándola. Si no, no pasa nada: sigue igualita.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("♥ DONAR") {
                UIApplication.shared.open(donateURL)
            }
            .buttonStyle(HudButtonStyle(.green))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }
    #endif

    private var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
    }
}

// MARK: - Registro de cambios

/// Un cambio de CHANGELOG.md. Las líneas que son solo un título en negrita («**🛠 Errores corregidos**») son encabezados.
private struct NewsChange: Identifiable {
    let id: Int
    let text: String
    let isHeading: Bool
}

/// Una versión del registro, con sus líneas en el orden del archivo (lo nuevo primero).
private struct NewsRelease: Identifiable {
    let id: String
    let lines: [NewsChange]

    /// Cuenta como Android: los cambios, sin los encabezados.
    var changeCount: Int {
        lines.filter { !$0.isHeading }.count
    }
}

/// Lee CHANGELOG.md del bundle (el mismo archivo que Android incluye en el APK) y deja las 8 últimas versiones,
/// como la lista de Android. Si el archivo no está en el bundle, la lista sale vacía.
private enum NewsChangelog {
    static func load() -> [NewsRelease] {
        guard let url = Bundle.main.url(forResource: "CHANGELOG", withExtension: "md"),
              let text = try? String(contentsOf: url, encoding: .utf8) else {
            return []
        }
        return Array(parse(text).prefix(8))
    }

    /// Formato: «## 1.13.11» abre una versión y «- texto» es un cambio.
    static func parse(_ text: String) -> [NewsRelease] {
        var releases: [NewsRelease] = []
        var version: String?
        var lines: [NewsChange] = []

        for raw in text.components(separatedBy: .newlines) {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.hasPrefix("## ") {
                if let current = version {
                    releases.append(NewsRelease(id: current, lines: lines))
                }
                version = String(line.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                lines = []
            } else if line.hasPrefix("- "), version != nil {
                let body = String(line.dropFirst(2)).trimmingCharacters(in: .whitespaces)
                let isHeading = body.count > 4 && body.hasPrefix("**") && body.hasSuffix("**")
                lines.append(NewsChange(id: lines.count, text: body, isHeading: isHeading))
            }
        }
        if let current = version {
            releases.append(NewsRelease(id: current, lines: lines))
        }
        return releases
    }
}

/// «Licencia»: el texto de assets/capri/LICENSE del bundle, como en Android.
private struct NewsLicenseView: View {
    @Environment(\.dismiss) private var dismiss

    private var text: String {
        guard let url = Bundle.main.resourceURL?.appendingPathComponent("assets/capri/LICENSE"),
              let body = try? String(contentsOf: url, encoding: .utf8) else {
            return "La licencia no está en esta versión de la app."
        }
        return body
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HudLabel("LICENCIA")
                    Text(verbatim: text)
                        .font(HudFont.mono(11))
                        .foregroundStyle(Hud.paper2)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Button("CERRAR") {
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
