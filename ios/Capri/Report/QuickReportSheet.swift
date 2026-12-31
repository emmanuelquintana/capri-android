import SwiftUI

/// (1.18) La hoja de «Reportar con un toque» (QuickReport.kt show): lo que va, lo que no, y «Enviar ›» / «Cancelar».
/// Lo que se ve es lo que se manda: el mismo QuickReport.Payload, reunido al abrir la hoja.
struct QuickReportSheet: View {
    @ObservedObject private var quick = QuickReport.shared
    @State private var payload: QuickReport.Payload?
    @State private var sending = false
    @State private var note: String?
    @State private var noteIsGood = false

    var body: some View {
        SettingsScreen(title: T("Reporte para Emma")) {
            SettingsCard(frame: Hud.mane, echo: Hud.cyan) {
                SettingsBody(text: T("Va esto en el reporte:"), color: Hud.paper)
                SettingsBody(text: includes, color: Hud.paper, size: 14)
                SettingsBody(text: T("No incluye tus chats, tus claves, tu nombre ni tu correo."))

                if let note = note {
                    SettingsBody(text: note, color: noteIsGood ? Hud.green : Hud.red, size: 13)
                }

                Button(sending ? T("Enviando…") : T("Enviar ›")) {
                    send()
                }
                .buttonStyle(HudButtonStyle(.green))
                .disabled(sending || payload == nil)

                Button(T("Cancelar")) {
                    close()
                }
                .buttonStyle(HudButtonStyle(.line))
            }
        }
        .onAppear {
            if let pending = quick.pending {
                payload = quick.payload(for: pending)
            }
        }
        .onDisappear {
            QuickReport.shared.finish()
        }
    }

    /// Las líneas de lo que va (las mismas que Android): versión, iPhone, iOS, memoria, oídos y las últimas del registro.
    private var includes: String {
        guard let p = payload else { return "—" }
        let ears = p.earsOn ? T("encendidos") : T("apagados")
        let tail = p.tail.isEmpty ? "—" : p.tail.joined(separator: "\n")
        return [
            "• Capri \(p.version)",
            "• \(T("Teléfono")) \(p.device), iOS \(p.system)",
            "• \(T("Memoria:")) \(p.memoryMB) MB",
            "• \(T("Mis oídos:")) \(ears)",
            "• \(T("Últimas líneas del registro de Capri:"))",
            tail,
        ].joined(separator: "\n")
    }

    private func send() {
        guard let payload = payload, !sending else { return }
        sending = true
        show(T("Enviando…"), good: true)
        Task {
            let result = await QuickReport.shared.send(payload)
            sending = false
            let message = QuickReport.message(for: result)
            show(message.text, good: message.good)
            if result == "ok" {
                // Como en Android: se ve la confirmación un momento y luego la hoja se cierra.
                try? await Task.sleep(nanoseconds: 1_500_000_000)
                close()
            }
        }
    }

    private func close() {
        AppNavigator.shared.sheet = nil
    }

    private func show(_ message: String, good: Bool) {
        note = message
        noteIsGood = good
    }
}
