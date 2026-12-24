import SwiftUI

/// (1.16.0, Emma: "que deje seleccionar varios temas… debo de poder elegir qué tipos de noticias recibo… añade varias
/// fuentes") Noticias, como Android (MainActivity.newsPrefsPage, NewsPrefs.kt): los temas, lo que te importa a ti y las
/// fuentes de sus noticias. La lista es la de la página (assets/android/news-catalog.js, el JSON entre sus marcas), así
/// que la app y news.js nunca discrepan. Cada toque se guarda en config.json como
/// `news: { topics, interests, sources }` y llega a la página con `settings:apply` (host.js lo limpia otra vez).
struct NewsSettingsView: View {
    @ObservedObject private var config = AppConfig.shared

    @State private var interestDraft = ""
    @State private var siteDraft = ""
    @State private var problem: String?

    private let catalog = NewsCatalog.load(lang: "es")

    // MARK: - Lo guardado

    private struct Prefs {
        var topics: [String] = []
        var interests: [String] = []
        var sources: [String] = []
    }

    private var prefs: Prefs {
        let news = BridgeStorage.readConfig()["news"] as? [String: Any] ?? [:]
        return Prefs(topics: news["topics"] as? [String] ?? [],
                     interests: news["interests"] as? [String] ?? [],
                     sources: news["sources"] as? [String] ?? [])
    }

    private func save(_ p: Prefs) {
        let order = catalog.topics.map(\.id)
        config.set("news", [
            "topics": order.filter { p.topics.contains($0) },
            "interests": p.interests,
            "sources": p.sources,
        ] as [String: Any])
    }

    // MARK: - Pantalla

    var body: some View {
        SettingsScreen(title: T("Noticias"),
                       intro: T("Elige de qué quieres que te hable Capri cuando le pides las noticias («Capri, ¿qué noticias hay?») y en sus titulares del día. También puedes pedir uno solo: «Capri, noticias de anime». Se guarda al tocar.")) {
            let p = prefs

            SettingsCard(frame: Hud.yellow) {
                SettingsTitle(text: T("Temas"))
                SettingsBody(text: T("Marca todos los que quieras. Sin ninguno: lo más importante del día."))
                grid(catalog.topics.map { ($0.label, $0.id) as (String, String) }, on: { p.topics.contains($0) }, color: Hud.yellow) { id in
                    var next = p
                    if let i = next.topics.firstIndex(of: id) { next.topics.remove(at: i) } else { next.topics.append(id) }
                    save(next)
                }
            }

            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: T("Lo que te importa a ti"))
                SettingsBody(text: T("Cualquier cosa que sigas: una película, un juego, una serie, un artista. Por ejemplo: Doomsday, One Piece, GTA 6."))
                adder(T("Escribe algo que te interese"), text: $interestDraft) {
                    let x = NewsCatalog.cleanInterest(interestDraft)
                    guard !x.isEmpty, p.interests.count < 10 else { return false }
                    var next = p
                    if !next.interests.contains(where: { $0.caseInsensitiveCompare(x) == .orderedSame }) { next.interests.append(x) }
                    save(next)
                    return true
                }
                grid(p.interests.map { ("✕ " + $0, $0) }, on: { _ in true }, color: Hud.cyan) { x in
                    var next = p
                    next.interests.removeAll { $0 == x }
                    save(next)
                }
            }

            SettingsCard(frame: Hud.green) {
                SettingsTitle(text: T("Fuentes"))
                SettingsBody(text: T("Sin ninguna marcada, trae noticias de todas las fuentes de Google Noticias. Si marcas algunas, solo de esas."))
                grid([(T("Todas las fuentes"), "")], on: { _ in p.sources.isEmpty }, color: Hud.green) { _ in
                    var next = p
                    next.sources = []
                    save(next)
                }
                ForEach(catalog.groups, id: \.id) { group in
                    let list = catalog.sources.filter { $0.group == group.id }
                    if !list.isEmpty {
                        Text(group.name.uppercased())
                            .font(HudFont.head(13))
                            .foregroundStyle(Hud.paper)
                            .padding(.top, 8)
                        grid(list.map { ($0.name, $0.site) as (String, String) }, on: { p.sources.contains($0) }, color: Hud.green) { site in
                            var next = p
                            if let i = next.sources.firstIndex(of: site) { next.sources.remove(at: i) }
                            else if next.sources.count < 20 { next.sources.append(site) }
                            else { problem = T("Máximo 20 fuentes."); return }
                            save(next)
                        }
                    }
                }
                Text(T("OTRA FUENTE"))
                    .font(HudFont.head(13))
                    .foregroundStyle(Hud.paper)
                    .padding(.top, 10)
                adder(T("Su dirección, por ejemplo: tumedio.com"), text: $siteDraft, url: true) {
                    let site = NewsCatalog.cleanSite(siteDraft)
                    guard !site.isEmpty, p.sources.count < 20 || p.sources.contains(site) else { return false }
                    var next = p
                    if !next.sources.contains(site) { next.sources.append(site) }
                    save(next)
                    return true
                }
                let known = Set(catalog.sources.map(\.site))
                grid(p.sources.filter { !known.contains($0) }.map { ("✕ " + $0, $0) }, on: { _ in true }, color: Hud.green) { site in
                    var next = p
                    next.sources.removeAll { $0 == site }
                    save(next)
                }
            }

            if let problem {
                SettingsBody(text: problem, color: Hud.red)
            }
        }
    }

    // MARK: - Piezas

    /// Botones de dos en dos, como los de Android: rellenos cuando están marcados.
    private func grid(_ items: [(String, String)], on: @escaping (String) -> Bool, color: Color,
                      tap: @escaping (String) -> Void) -> some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 120), spacing: 6)], alignment: .leading, spacing: 6) {
            ForEach(items.indices, id: \.self) { i in
                let item = items[i]
                let isOn = on(item.1)
                Button { problem = nil; tap(item.1) } label: {
                    Text(item.0.uppercased())
                        .font(HudFont.mono(11))
                        .tracking(0.4)
                        .multilineTextAlignment(.center)
                        .foregroundStyle(isOn ? Hud.ink : Hud.paper)
                        .frame(maxWidth: .infinity, minHeight: 38)
                        .padding(.horizontal, 6)
                        .background(isOn ? color : Color.clear)
                        .overlay(Rectangle().stroke(isOn ? color : Hud.lineStrong, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(item.0)
                .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
            }
        }
    }

    /// Una línea para escribir y su «AÑADIR»; [add] dice si se pudo.
    private func adder(_ hint: String, text: Binding<String>, url: Bool = false, add: @escaping () -> Bool) -> some View {
        let go = {
            guard !text.wrappedValue.trimmingCharacters(in: .whitespaces).isEmpty else { return }
            if add() { text.wrappedValue = ""; problem = nil }
            else { problem = T("No se pudo añadir (revisa lo que escribiste; máximo 10 intereses y 20 fuentes).") }
        }
        return HStack(spacing: 8) {
            TextField(hint, text: text)
                .font(HudFont.body(16))
                .foregroundStyle(Hud.paper)
                .tint(Hud.yellow)
                .textInputAutocapitalization(url ? .never : .sentences)
                .autocorrectionDisabled()
                .keyboardType(url ? .URL : .default)
                .submitLabel(.done)
                .onSubmit(go)
                .hudUnderline()
            Button("AÑADIR", action: go)
                .buttonStyle(HudButtonStyle(.line))
                .fixedSize()
        }
    }
}

/// Los temas y fuentes de news-catalog.js (el mismo archivo que usa la página), con sus nombres en un idioma.
struct NewsCatalog {
    struct Topic { let id: String; let label: String }
    struct SourceGroup { let id: String; let name: String }
    struct Source { let site: String; let name: String; let group: String }

    var topics: [Topic] = []
    var groups: [SourceGroup] = []
    var sources: [Source] = []

    /// El orden de los grupos no viene en el diccionario JSON: es el de Android (news-catalog.js).
    private static let groupOrder = ["general", "tech", "games", "screen", "anime", "music"]

    static func load(lang: String) -> NewsCatalog {
        guard let url = Bundle.main.url(forResource: "news-catalog", withExtension: "js", subdirectory: "assets/android"),
              let text = try? String(contentsOf: url, encoding: .utf8),
              let start = text.range(of: "/*JSON*/"), let end = text.range(of: "/*END*/"),
              start.upperBound <= end.lowerBound,
              let data = String(text[start.upperBound..<end.lowerBound]).data(using: .utf8),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return NewsCatalog() }
        func name(_ o: Any?) -> String {
            let d = o as? [String: String] ?? [:]
            return d[lang] ?? d["en"] ?? ""
        }
        var out = NewsCatalog()
        out.topics = (json["topics"] as? [[String: Any]] ?? []).compactMap { t in
            (t["id"] as? String).map { Topic(id: $0, label: name(t["label"])) }
        }
        let g = json["groups"] as? [String: Any] ?? [:]
        let keys = groupOrder.filter { g[$0] != nil } + g.keys.filter { !groupOrder.contains($0) }.sorted()
        out.groups = keys.map { SourceGroup(id: $0, name: name(g[$0])) }
        let all = json["sources"] as? [[String: Any]] ?? []
        // dentro de cada grupo, primero las de tu idioma (sort estable por índice)
        let mine: [(Int, Bool, [String: Any])] = all.enumerated().map { e in
            (e.offset, (e.element["langs"] as? [String] ?? []).contains(lang), e.element)
        }
        out.sources = mine.sorted { a, b in
            let ga = keys.firstIndex(of: a.2["group"] as? String ?? "") ?? 99
            let gb = keys.firstIndex(of: b.2["group"] as? String ?? "") ?? 99
            if ga != gb { return ga < gb }
            if a.1 != b.1 { return a.1 }
            return a.0 < b.0
        }.compactMap { e -> Source? in
            let s = e.2
            guard let site = s["site"] as? String, let n = s["name"] as? String else { return nil }
            return Source(site: site, name: n, group: s["group"] as? String ?? "")
        }
        return out
    }

    /// Una dirección como la escribes («https://www.IGN.com/») como la guarda news.js («ign.com»), o "" si no es una.
    static func cleanSite(_ s: String) -> String {
        var t = s.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if let r = t.range(of: "^[a-z]+://", options: .regularExpression) { t.removeSubrange(r) }
        if t.hasPrefix("www.") { t.removeFirst(4) }
        if let r = t.range(of: "[?#].*$", options: .regularExpression) { t.removeSubrange(r) }
        while t.hasSuffix("/") { t.removeLast() }
        let pattern = "^(?=.{3,80}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:/[A-Za-z0-9_\\-./]*)?$"
        return t.range(of: pattern, options: .regularExpression) != nil ? t : ""
    }

    /// Un interés como lo guarda news.js: sin comillas, un espacio, 40 letras como mucho; "" si es muy corto.
    static func cleanInterest(_ s: String) -> String {
        let t = s.replacingOccurrences(of: "[\"\\s]+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
        let cut = String(t.prefix(40)).trimmingCharacters(in: .whitespaces)
        return cut.count >= 2 ? cut : ""
    }
}
