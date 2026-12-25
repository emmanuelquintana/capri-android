import AppIntents
import CapriCore

// Atajos de Siri, Atajos y el botón de acción. No requieren entitlement ni extensión, así que sirven con firma
// gratis (SideStore). Cada intent deja su petición en SiriInbox; la app se abre y ChatView la atiende
// (ChatViewModel.handleSiri).

/// «Hablar con Capri»: abre la app y empieza a escuchar (el dictado del chat).
struct TalkToCapriIntent: AppIntent {
    static var title: LocalizedStringResource = "Hablar con Capri"
    static var description = IntentDescription("Abre Capri y empieza a escucharte.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        SiriInbox.shared.post(.listen)
        return .result()
    }
}

/// «Preguntarle a Capri»: abre la app y manda el mensaje como si lo hubieras escrito.
struct AskCapriIntent: AppIntent {
    static var title: LocalizedStringResource = "Preguntarle a Capri"
    static var description = IntentDescription("Dile algo a Capri y abre el chat con tu mensaje.")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "Mensaje", requestValueDialog: "¿Qué le digo a Capri?")
    var message: String

    static var parameterSummary: some ParameterSummary {
        Summary("Decirle \(\.$message) a Capri")
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        guard let text = SiriRequest.clean(message) else {
            throw CapriIntentError.emptyMessage
        }
        SiriInbox.shared.post(.ask(text))
        return .result()
    }
}

/// Errores que Siri lee en voz alta o muestra al usuario.
enum CapriIntentError: LocalizedError {
    case emptyMessage

    var errorDescription: String? {
        switch self {
        case .emptyMessage:
            return "No escuché qué decirle a Capri."
        }
    }
}

/// Los atajos que aparecen solos en Siri y la app Atajos.
/// Siri solo reconoce las frases que llevan el nombre de la app (\(.applicationName)). Las frases en otros idiomas
/// dependen de AppShortcuts.strings, que no está incluido, y NO se han probado en un dispositivo.
struct CapriShortcuts: AppShortcutsProvider {
    @AppShortcutsBuilder
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: TalkToCapriIntent(),
            phrases: [
                "Habla con \(.applicationName)",
                "Hablar con \(.applicationName)",
                "Abre \(.applicationName) escuchando",
                "Talk to \(.applicationName)",
            ],
            shortTitle: "Hablar con Capri",
            systemImageName: "waveform"
        )
        AppShortcut(
            intent: AskCapriIntent(),
            phrases: [
                "Pregúntale a \(.applicationName)",
                "Dile algo a \(.applicationName)",
                "Ask \(.applicationName)",
            ],
            shortTitle: "Preguntarle a Capri",
            systemImageName: "bubble.left.fill"
        )
    }
}
