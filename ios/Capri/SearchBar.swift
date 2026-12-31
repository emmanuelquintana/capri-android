import SwiftUI

// Búsqueda global de Capri (Android: buildSearch() y searchHits() de MainActivity.kt). Busca en pestañas, en Ajustes,
// en los juegos y en las funciones. Ignora mayúsculas y acentos; cada palabra de la búsqueda debe aparecer en el
// título o en el lugar del resultado.

/// Un resultado de búsqueda: a qué pestaña ir y, si es una pantalla de Ajustes, cuál (`destination`).
struct SearchHit: Identifiable {
    let id: String
    let title: String
    let place: String
    let tab: AppTab
    /// Clave de la pantalla de Ajustes: "voice", "player", "perms", "ai", "her", "screen", "modes", "phone",
    /// "home", "report" o "personal". nil si el resultado no abre una pantalla concreta.
    let destination: String?
}

enum SearchIndex {
    static let all: [SearchHit] = {
        var hits: [SearchHit] = []

        // Pestañas.
        hits.append(hit("Chat", "", .chat))
        hits.append(hit("Novedades", "", .news))
        hits.append(hit("Capri", "", .capri))
        hits.append(hit("Juegos", "", .games))
        hits.append(hit("Sueño", "", .sleep))
        hits.append(hit("Vestuario", "", .closet))
        hits.append(hit("Música", "", .music))
        hits.append(hit("Ajustes", "", .settings))

        // Grupos de Ajustes (SettingsHub.swift).
        let ajustes = "Ajustes"
        hits.append(hit("Ajustes de voz", ajustes, .settings, "voice"))
        hits.append(hit("Permisos", ajustes, .settings, "perms"))
        hits.append(hit("Idioma y su IA", ajustes, .settings, "ai"))
        hits.append(hit("Capri en tu pantalla", ajustes, .settings, "her"))
        hits.append(hit("Pantalla", ajustes, .settings, "screen"))
        hits.append(hit("Modos", ajustes, .settings, "modes"))
        hits.append(hit("Rendimiento y teléfono", ajustes, .settings, "phone"))
        hits.append(hit("Casa inteligente", ajustes, .settings, "home"))
        hits.append(hit("Reportar un fallo", ajustes, .settings, "report"))
        hits.append(hit("Ajustes personales", ajustes, .settings, "personal"))
        hits.append(hit("Idioma de la app", ajustes, .settings))
        hits.append(hit("Modo Navidad", ajustes, .settings))
        hits.append(hit("Juegos", ajustes, .settings))
        hits.append(hit("Funciones", ajustes, .settings))
        hits.append(hit("Comunidad", ajustes, .settings))

        // Ajustes dentro de cada grupo (encabezados de HudSettingsSection y HudSettingsHeading).
        hits.append(hit("Bajar su voz", "Ajustes › Ajustes de voz", .settings, "voice"))
        hits.append(hit("Cómo suena", "Ajustes › Ajustes de voz", .settings, "voice"))
        hits.append(hit("Sus oídos", "Ajustes › Ajustes de voz", .settings, "voice"))
        hits.append(hit("Micrófono", "Ajustes › Permisos", .settings, "perms"))
        hits.append(hit("Notificaciones", "Ajustes › Permisos", .settings, "perms"))
        hits.append(hit("Música", "Ajustes › Permisos", .settings, "perms"))
        hits.append(hit("Su IA", "Ajustes › Idioma y su IA", .settings, "ai"))
        hits.append(hit("Modelo", "Ajustes › Idioma y su IA", .settings, "ai"))
        hits.append(hit("Tamaño", "Ajustes › Capri en tu pantalla", .settings, "her"))
        hits.append(hit("Movimiento", "Ajustes › Capri en tu pantalla", .settings, "her"))
        hits.append(hit("Modo fantasma", "Ajustes › Capri en tu pantalla", .settings, "her"))
        hits.append(hit("Intervalo de pantalla", "Ajustes › Pantalla", .settings, "screen"))
        hits.append(hit("Agitar el teléfono", "Ajustes › Pantalla", .settings, "screen"))
        hits.append(hit("Consejos mientras juegas", "Ajustes › Modos", .settings, "modes"))
        hits.append(hit("Noticias del día", "Ajustes › Modos", .settings, "modes"))
        hits.append(hit("Modo ligero", "Ajustes › Rendimiento y teléfono", .settings, "phone"))
        hits.append(hit("Dirección de tu servidor", "Ajustes › Casa inteligente", .settings, "home"))
        hits.append(hit("Lo que recuerda de ti", "Ajustes › Ajustes personales", .settings, "personal"))
        hits.append(hit("Historial de chat", "Ajustes › Ajustes personales", .settings, "personal"))
        hits.append(hit("Tu cumpleaños", "Ajustes › Ajustes personales", .settings, "personal"))
        hits.append(hit("Cómo te trata", "Ajustes › Ajustes personales", .settings, "personal"))
        hits.append(hit("Tus clases y tu calendario", "Ajustes › Ajustes personales", .settings, "personal"))
        hits.append(hit("Avisos de batería", "Ajustes › Funciones", .settings))

        // Juegos.
        for game in GameCatalog.all {
            hits.append(hit(game.name, "Juegos", .games))
        }

        // Funciones (pestaña Sueño).
        hits.append(hit("Modo sueño", "Funciones", .sleep))
        hits.append(hit("Tus clases", "Funciones", .sleep))
        hits.append(hit("Escáner de seguridad", "Funciones", .sleep))
        hits.append(hit("Te cuida", "Funciones", .sleep))
        hits.append(hit("Ahorro de batería", "Funciones", .sleep))
        hits.append(hit("Descansos", "Funciones", .sleep))

        // Personalizar (pestaña Vestuario).
        hits.append(hit("Tienda comunitaria", "Personalizar", .closet))
        hits.append(hit("Vestuario", "Personalizar", .closet))
        hits.append(hit("Crea tu propia Capri", "Personalizar", .closet))
        hits.append(hit("Que se vista sola", "Personalizar", .closet))

        return hits
    }()

    /// Busca `query` en el título y el lugar de cada resultado. Ignora mayúsculas y acentos. Máximo 8 resultados;
    /// primero los que nombran la búsqueda en el título.
    /// Lo que se ve de un lugar: cada parte («Ajustes › Voz») en el idioma de la app.
    static func shownPlace(_ place: String) -> String {
        place.components(separatedBy: " › ").map { T($0) }.joined(separator: " › ")
    }

    static func search(_ query: String) -> [SearchHit] {
        let terms = fold(query)
            .split(separator: " ")
            .map { String($0) }
        guard !terms.isEmpty else { return [] }

        let matches = all.filter { hit in
            let haystack = fold(hit.title + " " + hit.place + " " + T(hit.title) + " " + shownPlace(hit.place))
            return terms.allSatisfy { haystack.contains($0) }
        }

        let titleFirst = matches.sorted { a, b in
            let aTitle = terms.allSatisfy { fold(a.title).contains($0) }
            let bTitle = terms.allSatisfy { fold(b.title).contains($0) }
            return aTitle && !bTitle
        }

        return Array(titleFirst.prefix(8))
    }

    /// Minúsculas y sin acentos, para comparar.
    private static func fold(_ text: String) -> String {
        text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
    }

    private static func hit(_ title: String, _ place: String, _ tab: AppTab, _ destination: String? = nil) -> SearchHit {
        SearchHit(
            id: "\(tab.rawValue)|\(place)|\(title)",
            title: title,
            place: place,
            tab: tab,
            destination: destination
        )
    }
}

/// Barra de búsqueda de Capri: lupa amarilla, texto gris y una línea amarilla debajo. Con texto, muestra
/// la lista de resultados en una placa; al tocar uno, se llama a `onSelect` y se limpia el campo.
struct CapriSearchBar: View {
    let onSelect: (SearchHit) -> Void

    @State private var query = ""
    @FocusState private var focused: Bool

    private var results: [SearchHit] {
        SearchIndex.search(query)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            field

            Rectangle()
                .fill(Hud.yellow)
                .frame(height: 2)

            if !query.isEmpty {
                resultsList
            }
        }
        .padding(.horizontal, 16)
        .accessibilityIdentifier("capriSearchBar")
    }

    private var field: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(Hud.yellow)
                .accessibilityHidden(true)

            ZStack(alignment: .leading) {
                if query.isEmpty {
                    Text(T("Busca cualquier cosa en Capri"))
                        .font(HudFont.body(17))
                        .foregroundStyle(Hud.paper3)
                        .allowsHitTesting(false)
                }
                TextField("", text: $query)
                    .font(HudFont.body(17))
                    .foregroundStyle(Hud.paper)
                    .tint(Hud.yellow)
                    .focused($focused)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .onSubmit {
                        if let first = results.first {
                            select(first)
                        }
                    }
                    .accessibilityLabel(T("Busca cualquier cosa en Capri"))
            }

            if !query.isEmpty {
                Button {
                    query = ""
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Hud.paper2)
                        .frame(width: 32, height: 32)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(T("Borrar búsqueda"))
            }
        }
        .padding(.vertical, 6)
    }

    @ViewBuilder
    private var resultsList: some View {
        VStack(alignment: .leading, spacing: 0) {
            if results.isEmpty {
                Text(T("Nada con ese nombre en Capri."))
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.paper3)
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                ForEach(results) { hit in
                    Button {
                        select(hit)
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(verbatim: T(hit.title))
                                .font(HudFont.body(16))
                                .foregroundStyle(Hud.paper)
                                .lineLimit(1)
                            if !hit.place.isEmpty {
                                Text(verbatim: SearchIndex.shownPlace(hit.place).uppercased())
                                    .font(HudFont.mono(11))
                                    .tracking(0.8)
                                    .foregroundStyle(Hud.paper3)
                                    .lineLimit(1)
                            }
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)

                    if hit.id != results.last?.id {
                        Rectangle()
                            .fill(Hud.line)
                            .frame(height: 1)
                    }
                }
            }
        }
        .padding(.vertical, 4)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.lineStrong, fill: Hud.ink2)
    }

    private func select(_ hit: SearchHit) {
        query = ""
        focused = false
        onSelect(hit)
    }
}
