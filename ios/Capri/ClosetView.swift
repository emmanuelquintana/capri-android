import SwiftUI
import UIKit

/// Rejilla de trajes de wardrobe/catalog.json. Nombres en el idioma elegido (fallback español).
struct ClosetView: View {
    @EnvironmentObject private var model: AppModel
    @State private var outfits: [OutfitEntry] = []
    @State private var loadError: String?

    private let columns = [GridItem(.adaptive(minimum: 130), spacing: 12)]

    var body: some View {
        ScrollView {
            if let loadError {
                Text(loadError)
                    .foregroundStyle(.secondary)
                    .padding()
            }
            LazyVGrid(columns: columns, spacing: 12) {
                ForEach(outfits) { outfit in
                    OutfitCell(
                        outfit: outfit,
                        language: model.settings.language,
                        isSelected: model.settings.outfit == outfit.id
                    ) {
                        select(outfit)
                    }
                }
            }
            .padding()
        }
        .navigationTitle("Trajes")
        .onAppear {
            load()
        }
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
            VStack(spacing: 6) {
                thumbnail
                    .frame(height: 150)
                Text(outfit.name(for: language))
                    .font(.footnote)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .foregroundStyle(.primary)
            }
            .padding(8)
            .frame(maxWidth: .infinity)
            .background(
                RoundedRectangle(cornerRadius: 14)
                    .fill(isSelected ? Color.accentColor.opacity(0.18) : Color(.secondarySystemBackground)))
            .overlay(
                RoundedRectangle(cornerRadius: 14)
                    .stroke(isSelected ? Color.accentColor : Color.clear, lineWidth: 2))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(outfit.name(for: language))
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
                .foregroundStyle(.secondary)
        }
    }
}
