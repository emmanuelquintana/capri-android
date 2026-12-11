import SwiftUI
import UIKit

// La campanita de novedades (Campanita de novedades, Capri 1.15.0): arriba a la derecha, en todas las pestañas.
// Su insignia cuenta lo que no has visto: la versión de la actualización y las versiones del CHANGELOG nuevas.
// Al abrir el popup se marca todo como visto; la tarjeta de actualización sigue mostrando la versión pendiente.

// MARK: - Lo visto

/// Estado «visto» (UserDefaults). La primera vez que corre esta versión, lo antiguo no cuenta: solo la versión
/// actual queda sin ver, para que la insignia se vea.
final class NewsInbox: ObservableObject {
    static let shared = NewsInbox()

    private static let baselineKey = "capri.news.baselineDone"
    private static let changelogKey = "capri.news.seenChangelog"
    private static let updateKey = "capri.news.seenUpdate"

    /// Las versiones del CHANGELOG, lo nuevo primero (las mismas que muestra el popup).
    let releases: [NewsRelease]

    /// La versión del CHANGELOG más nueva que viste (nil si todavía no hay ninguna).
    @Published private(set) var seenChangelog: String?
    /// La versión de la actualización que viste.
    @Published private(set) var seenUpdate: String?

    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard, releases: [NewsRelease] = NewsChangelog.load()) {
        self.defaults = defaults
        self.releases = releases
        if !defaults.bool(forKey: NewsInbox.baselineKey) {
            // Lo antiguo cuenta como visto: queda sin ver solo la versión actual (la primera de la lista).
            let previous: String? = releases.count > 1 ? releases[1].id : nil
            defaults.set(previous, forKey: NewsInbox.changelogKey)
            defaults.set(true, forKey: NewsInbox.baselineKey)
        }
        seenChangelog = defaults.string(forKey: NewsInbox.changelogKey)
        seenUpdate = defaults.string(forKey: NewsInbox.updateKey)
    }

    /// Versiones del CHANGELOG más nuevas que la última vista (como mucho, las que se muestran).
    var unreadChangelog: Int {
        guard let seen = seenChangelog,
              let index = releases.firstIndex(where: { $0.id == seen }) else {
            return releases.count
        }
        return index
    }

    /// 1 si la actualización disponible no la has visto todavía.
    func unreadUpdate(_ available: UpdateChecker.Release?) -> Int {
        guard let available, available.version != seenUpdate else { return 0 }
        return 1
    }

    func unreadCount(update available: UpdateChecker.Release?) -> Int {
        unreadUpdate(available) + unreadChangelog
    }

    /// Abrir el popup: marca como vistas la versión de la actualización y la versión más nueva del CHANGELOG.
    func markAllSeen(update available: UpdateChecker.Release?) {
        if let newest = releases.first?.id {
            seenChangelog = newest
            defaults.set(newest, forKey: NewsInbox.changelogKey)
        }
        if let version = available?.version {
            seenUpdate = version
            defaults.set(version, forKey: NewsInbox.updateKey)
        }
    }
}

// MARK: - Campanita

/// La campanita (bell.fill) con la insignia: el número sin ver, «9+» a partir de 10 y nada si es 0.
struct NewsBell: View {
    @ObservedObject private var checker = UpdateChecker.shared
    @ObservedObject private var inbox = NewsInbox.shared
    @State private var showPopup = false

    private var unread: Int {
        inbox.unreadCount(update: checker.available)
    }

    var body: some View {
        Button {
            inbox.markAllSeen(update: checker.available)
            showPopup = true
        } label: {
            Image(systemName: "bell.fill")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Hud.yellow)
                .frame(width: 40, height: 40)
                .contentShape(Rectangle())
                .overlay(alignment: .topTrailing) {
                    if let text = NewsBell.badgeText(unread) {
                        Text(verbatim: text)
                            .font(HudFont.mono(10))
                            .foregroundStyle(Hud.paper)
                            .padding(.horizontal, 5)
                            .padding(.vertical, 1)
                            .frame(minWidth: 18)
                            .background(Hud.red)
                            .offset(x: 4, y: -2)
                    }
                }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Novedades y actualizaciones")
        .accessibilityValue(unread > 0 ? "\(unread) sin ver" : "")
        .accessibilityIdentifier("newsBell")
        .task { await checker.check() }
        .sheet(isPresented: $showPopup) {
            NewsPopup()
                .presentationDragIndicator(.visible)
        }
    }

    /// Insignia: nil si no hay nada sin ver; «9+» a partir de 10.
    static func badgeText(_ count: Int) -> String? {
        if count <= 0 { return nil }
        return count > 9 ? "9+" : "\(count)"
    }
}

// MARK: - Popup

/// El popup de Novedades: la actualización, el recorrido («VER LO NUEVO»), lo nuevo por versión y, si lo hubiera,
/// las noticias (iOS todavía no tiene feed de noticias).
struct NewsPopup: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var inbox = NewsInbox.shared
    @State private var openReleases: Set<String> = []

    private let releasesURL = URL(string: "https://github.com/emmanuelquintana/capri-android/releases")!

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header

                    // Actualización: la tarjeta de versión nueva (y la beta, si la hay).
                    UpdateBanner()
                    #if !STORE
                    versionCard
                    #endif

                    Button("VER LO NUEVO (RECORRIDO)") {
                        showNewest()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)

                    NewsReleaseList(releases: inbox.releases, openReleases: $openReleases)
                }
                .padding(.horizontal, 20)
                .padding(.top, 12)
                .padding(.bottom, 40)
            }
        }
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 10) {
            HudLabel("Novedades")
            Spacer(minLength: 8)
            Button {
                dismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(Hud.paper2)
                    .frame(width: 36, height: 36)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Cerrar")
        }
    }

    /// Abre la versión más nueva del CHANGELOG (el recorrido guiado todavía no existe en iOS).
    private func showNewest() {
        guard let newest = inbox.releases.first?.id else { return }
        withAnimation(.easeInOut(duration: 0.15)) {
            openReleases.insert(newest)
        }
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

    private var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
    }
}

/// «LO NUEVO»: las versiones del CHANGELOG, plegables. La primera, con marco amarillo y copia roja.
struct NewsReleaseList: View {
    let releases: [NewsRelease]
    @Binding var openReleases: Set<String>

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HudLabel("LO NUEVO")
            if releases.isEmpty {
                Text("Nada nuevo por ahora")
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

    private func toggle(_ id: String) {
        if openReleases.contains(id) {
            openReleases.remove(id)
        } else {
            openReleases.insert(id)
        }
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
}
