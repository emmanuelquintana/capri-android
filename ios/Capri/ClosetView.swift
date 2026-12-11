import SwiftUI
import UIKit

/// Vestuario: rejilla de trajes de wardrobe/catalog.json, con filtros por campo `cat`.
/// Nombres en el idioma elegido (fallback español). Estética HUD: placas, marco amarillo y copia roja en el activo.
struct ClosetView: View {
    @EnvironmentObject private var model: AppModel
    @State private var outfits: [OutfitEntry] = []
    @State private var loadError: String?
    /// nil = todos los trajes.
    @State private var category: String?

    private let columns = [GridItem(.adaptive(minimum: 140), spacing: 14)]

    /// Orden fijo de las categorías conocidas del catálogo; las desconocidas van al final, en orden alfabético.
    private static let knownOrder = ["casual", "anime", "cyberpunk", "fantasia", "navidad"]

    /// Etiquetas de los filtros (la app es en español; si llega una categoría nueva, se muestra su id).
    private static let labels: [String: String] = [
        "casual": "Diario",
        "anime": "Anime",
        "cyberpunk": "Cyberpunk",
        "fantasia": "Fantasía",
        "navidad": "Navidad",
        "gamer": "Gamer",
    ]

    private var categories: [String] {
        let present = Set(outfits.map(\.cat))
        let known = Self.knownOrder.filter { present.contains($0) }
        let extra = present.subtracting(Self.knownOrder).sorted()
        return known + extra
    }

    private var visibleOutfits: [OutfitEntry] {
        guard let category else { return outfits }
        return outfits.filter { $0.cat == category }
    }

    var body: some View {
        HudScreen {
            VStack(alignment: .leading, spacing: 14) {
                HudLabel("VESTUARIO")
                    .padding(.horizontal)
                    .padding(.top, 12)

                if let loadError {
                    Text(loadError)
                        .font(HudFont.body(14))
                        .foregroundStyle(Hud.red)
                        .padding(.horizontal)
                }

                filterBar

                ScrollView {
                    LazyVGrid(columns: columns, spacing: 14) {
                        ForEach(visibleOutfits) { outfit in
                            OutfitCell(
                                outfit: outfit,
                                language: model.settings.language,
                                isSelected: model.settings.outfit == outfit.id
                            ) {
                                select(outfit)
                            }
                        }
                    }
                    .padding(.horizontal)
                    .padding(.top, 4)
                    // Espacio para la barra de pestañas flotante.
                    .padding(.bottom, 100)
                }
            }
        }
        .onAppear {
            load()
        }
    }

    private var filterBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                filterChip("Todos", active: category == nil) {
                    category = nil
                }
                ForEach(categories, id: \.self) { cat in
                    filterChip(Self.labels[cat] ?? cat.uppercased(), active: category == cat) {
                        category = cat
                    }
                }
            }
            .padding(.horizontal)
        }
    }

    private func filterChip(_ title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.selection()
            action()
        } label: {
            Text(title.uppercased())
                .font(HudFont.mono(12))
                .foregroundStyle(active ? Hud.ink : Hud.paper2)
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
        }
        .buttonStyle(.plain)
        .hudPlate(
            frame: active ? Hud.yellow : Hud.lineStrong,
            fill: active ? Hud.yellow : Hud.ink2,
            cut: 6)
        .accessibilityLabel(title)
        .accessibilityAddTraits(.isButton)
        .accessibilityAddTraits(active ? .isSelected : [])
    }

    private func load() {
        guard outfits.isEmpty else { return }
        do {
            outfits = try AssetStore.shared.outfits()
        } catch {
            loadError = error.localizedDescription
        }
    }

    private func select(_ outfit: OutfitEntry) {
        Haptics.selection()
        model.update { $0.outfit = outfit.id }
    }
}

private struct OutfitCell: View {
    let outfit: OutfitEntry
    let language: String
    let isSelected: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            VStack(spacing: 8) {
                thumbnail
                    .frame(height: 150)
                Text(outfit.name(for: language))
                    .font(HudFont.body(13))
                    .foregroundStyle(isSelected ? Hud.yellow : Hud.paper)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .frame(maxWidth: .infinity, minHeight: 36, alignment: .top)
            }
            .padding(10)
            .frame(maxWidth: .infinity)
            .hudPlate(
                frame: isSelected ? Hud.yellow : Hud.lineStrong,
                fill: Hud.ink2,
                echo: isSelected ? Hud.red : nil)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(outfit.name(for: language))
        .accessibilityAddTraits(.isButton)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    @ViewBuilder
    private var thumbnail: some View {
        if let url = AssetStore.shared.silhouetteURL(outfit: outfit.id),
           let image = UIImage(contentsOfFile: url.path) {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
        } else {
            Image(systemName: "person.crop.square")
                .font(.largeTitle)
                .foregroundStyle(Hud.paper3)
        }
    }
}
