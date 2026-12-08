import SwiftUI

/// Aviso de versión nueva, con la placa de Capri. Se muestra solo si `UpdateChecker` tiene una release más
/// nueva y el usuario no pulsó «Más tarde» en este arranque.
struct UpdateBanner: View {
    @ObservedObject private var checker = UpdateChecker.shared
    @Environment(\.openURL) private var openURL

    var body: some View {
        Group {
            VStack(alignment: .leading, spacing: 12) {
                if let release = checker.available, !checker.dismissed {
                    card(for: release)
                }
                if let beta = checker.beta {
                    BetaCard(release: beta)
                }
                if Beta.unlocked {
                    BetaControls()
                }
            }
        }
        .task { await checker.check() }
    }

    private func card(for release: UpdateChecker.Release) -> some View {
        let preview = UpdateBanner.preview(release.notes)
        return VStack(alignment: .leading, spacing: 12) {
            HudLabel("Nueva versión", color: Hud.red)

            Text(verbatim: "Capri \(release.version) ya está lista")
                .font(HudFont.head(18))
                .foregroundStyle(Hud.paper)

            if !preview.isEmpty {
                Text(verbatim: preview)
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper2)
                    .lineLimit(3)
            }

            VStack(alignment: .leading, spacing: 10) {
                Button {
                    checker.openInSideStore()
                } label: {
                    Text("ACTUALIZAR EN SIDESTORE ›")
                }
                .buttonStyle(HudButtonStyle(.main))

                Button {
                    openURL(release.pageURL)
                } label: {
                    Text("VER NOVEDADES ›")
                }
                .buttonStyle(HudButtonStyle(.line))

                Button {
                    checker.dismissForLaunch()
                } label: {
                    Text("Más tarde")
                }
                .buttonStyle(.plain)
                .font(HudFont.mono(12))
                .foregroundStyle(Hud.paper3)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.yellow, fill: Hud.ink2, cut: 12, stroke: 2)
    }

    /// Las primeras líneas no vacías de las novedades, sin almohadillas ni viñetas de Markdown.
    static func preview(_ notes: String) -> String {
        notes.split(separator: "\n")
            .map { String($0).trimmingCharacters(in: CharacterSet(charactersIn: " \t\r#-*")) }
            .filter { !$0.isEmpty }
            .prefix(3)
            .joined(separator: "\n")
    }
}

/// Botón «BUSCAR ACTUALIZACIÓN ›» con el estado debajo. Pensado para la tarjeta de Novedades o Actualizaciones.
struct UpdateCheckButton: View {
    @ObservedObject private var checker = UpdateChecker.shared

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                Task { await checker.check(force: true) }
            } label: {
                Text("BUSCAR ACTUALIZACIÓN ›")
            }
            .buttonStyle(HudButtonStyle(.line))
            .disabled(checker.checking)

            Text(verbatim: checker.status())
                .font(HudFont.mono(12))
                .foregroundStyle(checker.available == nil ? Hud.green : Hud.yellow)

            if Beta.unlocked {
                BetaControls()
            }
        }
    }
}
