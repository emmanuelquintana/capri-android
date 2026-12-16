import SwiftUI
import UIKit

// La campanita (Capri 1.15.0): arriba a la derecha, en todas las pestañas. Solo trae «Noticias y avances»
// (las de la web de Capri); su insignia cuenta las que no has visto. Las actualizaciones, el recorrido y la lista
// de versiones viven en la pestaña Novedades (NewsView.swift).

// MARK: - Noticias y avances

/// Una noticia o un avance del feed de la web ({"noticias":[{id,kind,title,text,date,version,progress,eta}]}).
struct NewsFeedItem: Identifiable, Equatable {
    let kind: String
    let title: String
    let text: String?
    let date: String?
    let version: String?
    let progress: Int?
    let eta: String?
    /// (1.15.12) la foto de la noticia (https)
    var image: URL? = nil

    var id: String { key }
    /// Clave estable de lo visto: título, fecha y versión.
    var key: String { [title, date ?? "", version ?? ""].joined(separator: "|") }
}

/// El feed (cacheado en UserDefaults para cuando no hay red) y lo que ya viste.
@MainActor
final class NewsFeedStore: ObservableObject {
    static let shared = NewsFeedStore()

    private static let endpoint = "https://capri-web-sdkn.vercel.app/api/noticias"
    private static let jsonKey = "capri.news.feedJSON"
    private static let seenKey = "capri.news.seenKeys"
    private static let baselineKey = "capri.news.feedBaseline"
    private static let toldKey = "capri.news.toldKeys"
    private static let toldInitKey = "capri.news.toldInit"

    @Published private(set) var items: [NewsFeedItem] = []
    @Published private(set) var loading = false
    @Published private(set) var seen: Set<String> = []

    private let defaults = UserDefaults.standard

    init() {
        seen = Set(defaults.stringArray(forKey: NewsFeedStore.seenKey) ?? [])
        if let data = defaults.data(forKey: NewsFeedStore.jsonKey) {
            items = NewsFeedStore.parse(data)
            baselineIfNeeded()
        }
    }

    var unread: Int {
        items.filter { !seen.contains($0.key) }.count
    }

    /// La primera vez que hay noticias, las que ya estaban cuentan como vistas.
    private func baselineIfNeeded() {
        guard !defaults.bool(forKey: NewsFeedStore.baselineKey), !items.isEmpty else { return }
        defaults.set(true, forKey: NewsFeedStore.baselineKey)
        markAllSeen()
    }

    func markAllSeen() {
        seen.formUnion(items.map(\.key))
        defaults.set(Array(seen.suffix(300)), forKey: NewsFeedStore.seenKey)
    }

    func load() async {
        guard !loading else { return }
        loading = true
        defer { loading = false }
        let code = Locale.preferredLanguages.first.map { String($0.prefix(2)).lowercased() } ?? "es"
        let lang = ["es", "en", "fr", "pt", "ru", "vi", "ja", "de", "it"].contains(code) ? code : "en"
        guard let url = URL(string: "\(NewsFeedStore.endpoint)?lang=\(lang)&t=\(Int(Date().timeIntervalSince1970))") else { return } // (1.15.11) &t=: ni el CDN ni el teléfono devuelven una respuesta vieja
        var request = URLRequest(url: url)
        request.timeoutInterval = 8
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200 else { return }
        let parsed = NewsFeedStore.parse(data)
        defaults.set(data, forKey: NewsFeedStore.jsonKey)
        items = parsed
        baselineIfNeeded()
        await announceNew(parsed)
    }

    /// (1.15.7, Emma: «cuando le lleguen las novedades debe salir una notificación, o si tienes a tu Capri activa que diga
    /// Emmanuel lanzó novedades») cada entrada que no se había avisado: un aviso local y, con ella en pantalla, lo dice
    /// (host.js: capri:news). La primera vez solo aprende lo que ya estaba.
    private func announceNew(_ list: [NewsFeedItem]) async {
        let keys = list.map(\.key)
        // (1.15.11) sin noticias también cuenta como «ya miré»: la primera que se publique sí avisa
        guard defaults.bool(forKey: NewsFeedStore.toldInitKey) else {
            defaults.set(true, forKey: NewsFeedStore.toldInitKey)
            defaults.set(keys, forKey: NewsFeedStore.toldKey)
            return
        }
        var told = Set(defaults.stringArray(forKey: NewsFeedStore.toldKey) ?? [])
        let fresh = list.filter { !told.contains($0.key) && !seen.contains($0.key) }
        told.formUnion(keys)
        defaults.set(Array(told.suffix(300)), forKey: NewsFeedStore.toldKey)
        guard let first = fresh.first else { return }
        let es = (Locale.preferredLanguages.first ?? "es").hasPrefix("es")
        _ = await LocalNotice.schedule(
            id: "capri.news", title: es ? "Emmanuel lanzó novedades" : "Emmanuel just posted news",
            body: first.title, after: 1, askIfNeeded: false)
        CapriBridge.shared.emit("capri:news", ["count": fresh.count, "title": first.title])
    }

    nonisolated static func parse(_ data: Data) -> [NewsFeedItem] {
        guard let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let array = root["noticias"] as? [[String: Any]] else { return [] }
        func text(_ o: [String: Any], _ k: String) -> String? {
            guard let v = o[k] as? String else { return nil }
            let t = v.trimmingCharacters(in: .whitespacesAndNewlines)
            return t.isEmpty ? nil : t
        }
        var out: [NewsFeedItem] = []
        for o in array {
            if out.count >= 8 { break }
            guard let title = text(o, "title") else { continue }
            var progress: Int?
            if let p = o["progress"] as? Int, (0...100).contains(p) { progress = p }
            out.append(NewsFeedItem(
                kind: text(o, "kind") == "roadmap" ? "roadmap" : "news",
                title: title,
                text: text(o, "text"),
                date: text(o, "date").map { String($0.prefix(10)) },
                version: text(o, "version"),
                progress: progress,
                eta: text(o, "eta"),
                image: text(o, "image").flatMap { $0.hasPrefix("https://") ? URL(string: $0) : nil }))
        }
        return out
    }
}

// MARK: - Campanita

/// La campanita (bell.fill) con la insignia: el número sin ver, «9+» a partir de 10 y nada si es 0.
struct NewsBell: View {
    @ObservedObject private var feed = NewsFeedStore.shared
    @Environment(\.scenePhase) private var scenePhase
    @State private var showPopup = false

    private var unread: Int { feed.unread }

    var body: some View {
        Button {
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
        .accessibilityLabel("Noticias y avances")
        .accessibilityValue(unread > 0 ? "\(unread) sin ver" : "")
        .accessibilityIdentifier("newsBell")
        .task { await feed.load() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { Task { await feed.load() } } // (1.15.7) al volver a la app: ¿hay novedades?
        }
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

/// El popup de la campanita: solo «Noticias y avances».
struct NewsPopup: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var feed = NewsFeedStore.shared
    /// (1.16.0) Tu recap: la primera tarjeta mientras no lo hayas abierto.
    @State private var recapUnseen = RecapStore.unseen()

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    header
                    if recapUnseen {
                        recapCard
                    }
                    if feed.items.isEmpty {
                        Text(feed.loading ? "Cargando…" : "Nada nuevo por ahora")
                            .font(HudFont.body(14))
                            .foregroundStyle(Hud.paper3)
                    } else {
                        ForEach(feed.items) { item in
                            entry(item)
                        }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 12)
                .padding(.bottom, 40)
            }
        }
        .task {
            await feed.load()
            feed.markAllSeen()
        }
        .onDisappear { feed.markAllSeen() }
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 10) {
            HudLabel("Noticias y avances")
            Spacer(minLength: 8)
            // (1.15.11, Emma: «un botón que refresque las noticias manualmente»)
            Button {
                Task { await feed.load() }
            } label: {
                Image(systemName: "arrow.clockwise")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(Hud.yellow)
                    .frame(width: 36, height: 36)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(feed.loading)
            .accessibilityLabel("Actualizar noticias")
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

    /// (1.16.0) «Tu recap». Esta hoja se cierra y, ya cerrada, se abre la del recap (dos hojas a la vez no van).
    private var recapCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(RecapText.text(.cardTitle))
                .font(HudFont.body(16))
                .foregroundStyle(Hud.yellow)
            Text(RecapText.text(.cardText))
                .font(HudFont.body(14))
                .foregroundStyle(Hud.paper3)
            Button(RecapText.text(.cardOpen)) {
                dismiss()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                    AppNavigator.shared.open("recap", extra: [:])
                }
            }
            .buttonStyle(HudButtonStyle(.main))
        }
    }

    private func entry(_ item: NewsFeedItem) -> some View {
        let color = item.kind == "roadmap" ? Hud.green : Hud.yellow
        let extra = [item.progress.map { "\($0)%" }, item.eta].compactMap { $0 }.joined(separator: "  ·  ")
        return VStack(alignment: .leading, spacing: 6) {
            Text(item.title)
                .font(HudFont.head(17))
                .foregroundStyle(color)
                .fixedSize(horizontal: false, vertical: true)
            if let date = item.date {
                Text(verbatim: date).font(HudFont.mono(11)).foregroundStyle(Hud.paper3)
            }
            if let version = item.version {
                Text(verbatim: "v\(version)").font(HudFont.mono(11)).foregroundStyle(Hud.paper3)
            }
            // (1.15.13, Emma: «que inicialmente estén plegadas y se desplieguen» / «permite agrandar») plegada al inicio
            // (se carga al abrirla) y un toque en la foto la muestra grande
            if let image = item.image {
                NewsPhoto(url: image)
            }
            if let text = item.text {
                Text(text)
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper2)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let progress = item.progress {
                ProgressView(value: Double(progress), total: 100)
                    .tint(Hud.green)
            }
            if !extra.isEmpty {
                Text(verbatim: extra).font(HudFont.mono(11)).foregroundStyle(Hud.paper3)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: color, fill: Hud.ink2, echo: nil, cut: 10, stroke: 1)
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

/// La foto de una noticia: plegada («VER FOTO»), se carga al desplegarla, y un toque la abre a pantalla completa.
struct NewsPhoto: View {
    let url: URL
    @State private var open = false
    @State private var big = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                withAnimation { open.toggle() }
            } label: {
                Text(verbatim: (open ? "▾ OCULTAR FOTO" : "▸ VER FOTO"))
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.cyan)
            }
            .buttonStyle(.plain)
            if open {
                AsyncImage(url: url) { phase in
                    if let picture = phase.image {
                        picture.resizable().scaledToFit().frame(maxHeight: 220)
                            .onTapGesture { big = true }
                    } else if phase.error != nil {
                        EmptyView()
                    } else {
                        ProgressView().tint(Hud.paper3)
                    }
                }
            }
        }
        .fullScreenCover(isPresented: $big) {
            ZStack {
                Color.black.ignoresSafeArea()
                AsyncImage(url: url) { phase in
                    if let picture = phase.image {
                        picture.resizable().scaledToFit()
                    } else {
                        ProgressView().tint(Hud.paper3)
                    }
                }
            }
            .onTapGesture { big = false }
        }
    }
}
