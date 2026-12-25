import CapriCore
import SwiftUI

/// (1.18) «Conversación seguida» e «Interrumpirla hablando», en Ajustes › Voz › Sus oídos. Mismas claves (`followUp`,
/// `bargeIn`) y mismos segundos que en Android (8 s por defecto). «Interrumpirla» viene apagado en iPhone.
struct FollowUpSettingsBlock: View {
    @ObservedObject private var config = AppConfig.shared
    @ObservedObject private var ears = EarsController.shared

    private var windowSetting: String {
        config.string("followUp") ?? "normal"
    }

    private var bargeOn: Bool {
        config.flag("bargeIn", false)
    }

    private var windows: [VoiceOption<String>] {
        [
            VoiceOption(value: "off", title: Ui17Text.text(.off)),
            VoiceOption(value: "short", title: T("Corta (5 s)")),
            VoiceOption(value: "normal", title: T("Normal (8 s)")),
            VoiceOption(value: "long", title: T("Larga (12 s)")),
        ]
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            VoiceTitle(T("Conversación seguida"))
            VoiceHow(T("Después de que te conteste algo que le dijiste en voz alta, sigue escuchando unos segundos, para que digas lo siguiente sin decir su nombre. Decir «gracias» o «nada» lo cierra."))
            VoiceChoice(options: windows, selected: windowSetting) { value in
                config.set("followUp", value)
            }

            VoiceTitle(T("Interrumpirla hablando"))
            VoiceHow(T("Mientras habla, di «para», «espera» u «olvídalo» y se calla. Funciona si el teléfono puede cancelar su propia voz; si no, te escucha cuando termina."))
            VoiceHow(T("En iPhone solo funciona con la app abierta y «Oye Capri» encendido. Viene apagado: pruébalo en tu teléfono, porque depende del modelo."))
            VoiceChoice(options: VoiceOptions.onOff, selected: bargeOn) { value in
                ears.setBargeIn(value)
            }
            if !ears.enabled {
                Text(verbatim: T("Para que funcione, enciende «Oye Capri» arriba."))
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.yellow)
            }
            if let note = ears.bargeInNote {
                Text(verbatim: note)
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.yellow)
            }
        }
    }
}
