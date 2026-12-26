import SwiftUI

/// Ajustes › Reportar un fallo (reportPage/reportCard de MainActivity.kt). Envía el texto a capri-web con ReportClient,
/// el mismo envío que usa «Reportar» en el chat. Como Report.MAX_TEXT, el texto se limita a 1000 caracteres.
struct ReportSettingsView: View {
    private static let maxText = 1000
    private static let minText = 5

    @State private var text = ""
    @State private var sending = false
    @State private var note: String?
    @State private var noteIsGood = false

    var body: some View {
        SettingsScreen(title: T("Reportar un fallo"), intro: T("Cuéntale a Emma qué pasó, directo a Discord.")) {
            // (1.18) «Reportar con un toque»: lo que va se ve antes de enviarlo (Report/QuickReportSheet.swift)
            Button(T("Reportar con un toque ›")) {
                QuickReport.shared.request(kind: "manual", code: "")
            }
            .buttonStyle(HudButtonStyle(.main))

            SettingsCard(frame: Hud.mane, echo: Hud.cyan) {
                SettingsTitle(text: T("Reportar un fallo"), color: Hud.mane)
                SettingsBody(text: T("Cuéntanos qué pasó y le llega a Emma por Discord. Con el texto van la versión de la app, tu iPhone y tu versión de iOS. Los correos se quitan antes de enviarlo."))

                ZStack(alignment: .topLeading) {
                    TextEditor(text: $text)
                        .font(HudFont.body(15))
                        .foregroundStyle(Hud.paper)
                        .scrollContentBackground(.hidden)
                        .tint(Hud.yellow)
                        .frame(minHeight: 120)
                        .onChange(of: text) { _, value in
                            if value.count > Self.maxText {
                                text = String(value.prefix(Self.maxText))
                            }
                        }
                    if text.isEmpty {
                        Text(T("¿Qué pasó? ¿Qué estabas haciendo?"))
                            .font(HudFont.body(15))
                            .foregroundStyle(Hud.paper3)
                            .padding(.top, 8)
                            .padding(.leading, 5)
                            .allowsHitTesting(false)
                    }
                }
                .padding(8)
                .overlay(Rectangle().stroke(Hud.lineStrong, lineWidth: 1))
                .accessibilityLabel(T("Qué pasó"))

                Button(sending ? "Enviando…" : T("Enviar ›")) {
                    send()
                }
                .buttonStyle(HudButtonStyle(.green))
                .disabled(sending)

                if let note = note {
                    SettingsBody(text: note, color: noteIsGood ? Hud.green : Hud.red, size: 13)
                }
            }
        }
    }

    private func send() {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= Self.minText else {
            show(T("Cuéntanos un poco más de lo que pasó."), good: false)
            return
        }
        sending = true
        show("Enviando…", good: true)
        Task {
            let result = await ReportClient.send(text: trimmed)
            sending = false
            switch result {
            case "ok":
                text = ""
                show(T("Enviado. Gracias, choom: Emma lo va a revisar."), good: true)
            case "rate":
                show(T("Ya enviaste varios. Prueba de nuevo en una hora."), good: false)
            case "off":
                show(T("Ahora mismo no se están recibiendo reportes. Prueba más tarde."), good: false)
            case "net":
                show(T("Sin conexión. Revisa tu internet y prueba otra vez."), good: false)
            default:
                show(T("No se pudo enviar. Prueba más tarde."), good: false)
            }
        }
    }

    private func show(_ message: String, good: Bool) {
        note = message
        noteIsGood = good
    }
}
