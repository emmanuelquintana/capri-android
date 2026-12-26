import CapriCore
import Foundation

/// Practicar idiomas en el puente (1.18, como practice:listen en HostBridge.kt y PracticeMic.kt en Android). La página
/// (practice.js) abre el micro tras cada turno de Capri con {ms, lang} (lang: un locale como "en-US", vacío = el de la app);
/// ms = 0 lo suelta. Lo que se oye va a la página ("practice:heard" {text, lang}) y nunca al chat ni a la memoria: se
/// transcribe con el reconocimiento de Apple en el aparato, en ese locale. Devuelve false si la app está bloqueada (con
/// ms > 0) o si el teléfono no reconoce ese idioma en el aparato (el audio no sale del teléfono, así que no empieza).
enum PracticeHandlers {
    /// Métodos que registra este archivo. UnsupportedHandlers debe quitarlos.
    static let handled: Set<String> = ["practice:listen"]
}

/// Registra "practice:listen" en el puente. Llamar una vez, al crear el puente.
func registerPracticeHandlers(_ bridge: CapriBridge) {
    // Lo oído durante la práctica sale a la página; practice.js lo recibe y lo atiende como dev.practice.heard(text, lang).
    Task { @MainActor in
        EarsController.shared.onPracticeHeard = { [weak bridge] text, lang in
            bridge?.emit("practice:heard", ["text": text, "lang": lang])
        }
    }

    bridge.register("practice:listen") { args in
        let ms = PracticeListen.clamp(BridgeArgs.double(args, "ms") ?? 0)
        let lang = BridgeArgs.string(args, "lang")
        return await MainActor.run { () -> Bool in
            if ms == 0 {
                EarsController.shared.endPractice()
                return true
            }
            if PracticeListen.refused(locked: AppLock.shared.isLocked, ms: ms) { return false }
            let appLocale = VoiceService.voiceLanguage(for: L10n.lang()) ?? "es-MX"
            let locale = PracticeListen.locale(lang, appLocale: appLocale)
            guard EarsEngine.practiceOnDevice(locale) else { return false }
            return EarsController.shared.startPractice(locale: locale, ms: ms)
        }
    }
}
