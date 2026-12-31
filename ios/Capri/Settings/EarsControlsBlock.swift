import SwiftUI

/// «Escucha pasiva («Oye Capri»)» con su «Oído neuronal» justo debajo: encender, bajar los modelos (con Wi-Fi), ver cuánto falta y borrarlos.
struct EarsControlsBlock: View {
    let language: String
    @ObservedObject private var ears = EarsController.shared

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            VoiceTitle(T("Escucha pasiva («Oye Capri»)"))
            VoiceHow(T("Un modelo pequeño en tu teléfono escucha solo su nombre, sin pitidos y sin que el micrófono se prenda y se apague. Funciona con el chat abierto y la app al frente. Al encenderlo se baja todo lo necesario, una vez por idioma."))
            if EarsController.supportedLang(language) == nil {
                Text(verbatim: T("Por ahora «Oye Capri» solo oye en español y en inglés."))
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.yellow)
            } else {
                VoiceChoice(options: VoiceOptions.onOff, selected: ears.enabled) { $0 ? ears.activate() : ears.setEnabled(false) }
                if ears.enabled, ears.listening {
                    Text(verbatim: T("Escuchando: dile «Capri, …» con el chat abierto."))
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.green)
                }
            }

            VoiceTitle(T("Oído neuronal (opcional)"))
            VoiceHow(T("Con el oído neuronal, Capri entiende lo que le pides en español o en inglés sin mandar tu voz a ningún lado. En teléfonos con poca memoria escribe lo que dices con el reconocimiento de Apple. Los modelos no vienen en la app: se bajan aquí."))
            if ears.busy {
                ProgressView(value: ears.progress)
                    .tint(Hud.cyan)
                Text(verbatim: "Bajando… \(Int(ears.progress * 100)) %")
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.cyan)
                Button { ears.cancelDownload() } label: { Text(verbatim: T("Cancelar")) }
                    .buttonStyle(HudButtonStyle(.line))
            } else if ears.ready {
                Text(verbatim: T("Listo: los modelos están en tu teléfono."))
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.green)
            } else if EarsController.supportedLang(language) != nil {
                Button { ears.download(anyNetwork: true) } label: { Text(verbatim: "Bajar ahora (unos \(max(ears.needMb, 1)) MB)") }
                    .buttonStyle(HudButtonStyle(.main))
            }
            if ears.anyPresent, !ears.busy {
                Button { ears.deleteModels() } label: { Text(verbatim: T("Borrar los modelos del teléfono")) }
                    .buttonStyle(HudButtonStyle(.line))
            }
            if let why = ears.lastError {
                Text(verbatim: why)
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.yellow)
            }
        }
        .onAppear { ears.setAppLanguage(language) }
    }
}
