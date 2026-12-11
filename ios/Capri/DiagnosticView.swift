import SwiftUI
import UIKit

/// Registro de diagnóstico (DiagLog, Application Support/capri/diag.log): lo que escribe la página y el puente.
/// Se abre desde Ajustes › DIAGNÓSTICO y se copia o se comparte para enviarlo cuando algo no funcione.
struct DiagnosticView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var lines: [String] = []
    @State private var copied = false

    var body: some View {
        HudScreen {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    HudLabel("DIAGNÓSTICO · \(lines.count)")
                    Spacer()
                    Button("Cerrar") {
                        dismiss()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                }
                .padding(.top, 12)

                HStack(spacing: 10) {
                    Button(copied ? "Copiado" : "Copiar") {
                        UIPasteboard.general.string = report
                        copied = true
                    }
                    .buttonStyle(HudButtonStyle(.main))

                    ShareLink(item: report) {
                        Text("Compartir")
                            .font(HudFont.head(15))
                            .foregroundStyle(Hud.yellow)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .hudPlate(frame: Hud.yellow)
                    }
                    .accessibilityLabel("Compartir registro")

                    Spacer()

                    Button("Actualizar") {
                        reload()
                    }
                    .buttonStyle(HudButtonStyle(.line))

                    Button("Borrar") {
                        DiagLog.clear()
                        reload()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                }

                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 6) {
                        if lines.isEmpty {
                            Text("Sin registros todavía.")
                                .font(HudFont.body(14))
                                .foregroundStyle(Hud.paper3)
                        }
                        ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                            Text(line)
                                .font(HudFont.mono(11))
                                .foregroundStyle(color(for: line))
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .textSelection(.enabled)
                        }
                    }
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .hudPlate()
                    .padding(.bottom, 24)
                }
            }
            .padding(.horizontal)
        }
        .onAppear {
            reload()
        }
    }

    /// Cabecera con la versión de la app y de iOS, y después las líneas (lo que se copia y se comparte).
    private var report: String {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
        let header = "Capri iOS v\(version) · iOS \(UIDevice.current.systemVersion)"
        return ([header] + lines).joined(separator: "\n")
    }

    private func reload() {
        lines = DiagLog.lines()
        copied = false
    }

    /// Errores en rojo, avisos en amarillo, el resto en papel.
    private func color(for line: String) -> Color {
        if line.contains(" E ") { return Hud.red }
        if line.contains(" W ") { return Hud.yellow }
        return Hud.paper2
    }
}

/// Sección «// DIAGNÓSTICO» de Ajustes: un botón que abre el registro en una hoja.
struct DiagnosticsSection: View {
    @State private var showing = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HudLabel("DIAGNÓSTICO")
            VStack(alignment: .leading, spacing: 14) {
                Text("Lo que la página y el puente escriben (las últimas 500 líneas). Si algo no funciona, cópialo o compártelo.")
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper2)
                Button("Ver registro") {
                    showing = true
                }
                .buttonStyle(HudButtonStyle(.line))
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate()
        }
        .sheet(isPresented: $showing) {
            DiagnosticView()
        }
    }
}
