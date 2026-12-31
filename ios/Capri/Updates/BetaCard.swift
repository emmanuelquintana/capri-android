import SwiftUI
import UIKit

/// Tarjeta «// BETA» con la beta lista: descarga con progreso y luego la hoja para compartir la IPA
/// (SideStore, Sideloadly, Archivos…). Solo aparece si `UpdateChecker.beta` tiene algo.
struct BetaCard: View {
    let release: BetaRelease
    @StateObject private var downloader = BetaDownloader()
    @State private var sharing = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("Beta", color: Hud.cyan)

            Text(verbatim: "Beta \(release.version) lista")
                .font(HudFont.head(18))
                .foregroundStyle(Hud.paper)

            let preview = UpdateBanner.preview(release.notes)
            if !preview.isEmpty {
                Text(verbatim: preview)
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper2)
                    .lineLimit(3)
            }

            VStack(alignment: .leading, spacing: 8) {
                Button {
                    press()
                } label: {
                    Text(downloader.readyFile == nil ? "DESCARGAR BETA ›" : "COMPARTIR BETA ›")
                }
                .buttonStyle(HudButtonStyle(.main))
                .disabled(fraction != nil)

                if let fraction {
                    ProgressView(value: fraction)
                        .tint(Hud.cyan)
                    Text(verbatim: "Descargando \(Int(fraction * 100)) %")
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.cyan)
                }

                if let failure {
                    Text(verbatim: failure)
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.red)
                }

                Text(verbatim: "Ábrelo con SideStore para instalarlo encima")
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.paper3)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.cyan, fill: Hud.ink2, cut: 12, stroke: 2)
        .onChange(of: downloader.readyFile) { _, file in
            if file != nil { sharing = true }
        }
        .sheet(isPresented: $sharing) {
            if let file = downloader.readyFile {
                ActivityView(items: [file])
            }
        }
    }

    /// Progreso de la descarga (0…1), o nil si no se está descargando.
    private var fraction: Double? {
        if case .downloading(let value) = downloader.phase {
            return value
        }
        return nil
    }

    private var failure: String? {
        if case .failed(let message) = downloader.phase {
            return message
        }
        return nil
    }

    private func press() {
        if downloader.readyFile != nil {
            sharing = true
        } else {
            downloader.start(release)
        }
    }
}

/// «Canal beta» DESACTIVADO | ACTIVADO y «Olvidar código». Solo si el código está guardado.
struct BetaControls: View {
    @ObservedObject private var checker = UpdateChecker.shared
    @State private var betaOn = Beta.on

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HudSettingsToggle("Canal beta", isOn: Binding(
                get: { betaOn },
                set: { value in
                    betaOn = value
                    Beta.on = value
                    Task { await checker.refreshBeta() }
                }
            ))

            Button {
                Beta.forget()
                betaOn = false
                Task { await checker.refreshBeta() }
            } label: {
                Text("Olvidar código")
            }
            .buttonStyle(.plain)
            .font(HudFont.mono(12))
            .foregroundStyle(Hud.paper3)
        }
    }
}

/// Descarga de la beta para la tarjeta: va por el progreso y deja el archivo listo para compartir.
@MainActor
final class BetaDownloader: ObservableObject {
    enum Phase: Equatable {
        case idle
        case downloading(Double)
        case ready(URL)
        case failed(String)
    }

    @Published private(set) var phase: Phase = .idle

    /// La IPA lista para compartir, o nil.
    var readyFile: URL? {
        if case .ready(let url) = phase {
            return url
        }
        return nil
    }

    func start(_ release: BetaRelease) {
        if case .downloading = phase { return }
        phase = .downloading(0)
        Task {
            do {
                let file = try await Beta.download(release) { [weak self] fraction in
                    Task { @MainActor in
                        self?.setProgress(fraction)
                    }
                }
                phase = .ready(file)
            } catch {
                phase = .failed("No se pudo descargar: \(error.localizedDescription)")
            }
        }
    }

    private func setProgress(_ fraction: Double) {
        if case .downloading = phase {
            phase = .downloading(fraction)
        }
    }
}

/// Hoja de compartir del sistema (UIActivityViewController) dentro de SwiftUI.
struct ActivityView: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
