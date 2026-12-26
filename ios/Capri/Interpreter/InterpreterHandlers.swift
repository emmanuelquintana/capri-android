import CapriCore
import Foundation

/// Modo intérprete en el puente (1.18, como el modo intérprete de Android). La página (interpreter.js) abre el micro con
/// call('interp:lang', {tag}), tag como "en-US"; vacío (o sin tag) lo cierra. Lo que se oye va a la página
/// ("interp:heard" {text, lang}, lang de dos letras como "en") y nunca al chat ni a la memoria. Se transcribe con el
/// reconocimiento de Apple en el aparato, en ese locale. Devuelve false si la app está bloqueada, si la llamada tiene
/// el micro o si el teléfono no reconoce ese idioma en el aparato (el audio no sale del teléfono, así que no empieza).
enum InterpreterHandlers {
    /// Métodos que registra este archivo. UnsupportedHandlers debe quitarlos.
    static let handled: Set<String> = ["interp:lang"]
}

/// Registra "interp:lang" en el puente. Llamar una vez, al crear el puente.
func registerInterpreterHandlers(_ bridge: CapriBridge) {
    // Lo oído durante el modo intérprete sale a la página ("interp:heard"), con el idioma en dos letras ("en" de "en-US").
    Task { @MainActor in
        EarsController.shared.onInterpHeard = { [weak bridge] text, locale in
            let lang = String(locale.split(separator: "-").first ?? "").lowercased()
            bridge?.emit("interp:heard", ["text": text, "lang": lang])
        }
    }

    bridge.register("interp:lang") { args in
        let tag = BridgeArgs.string(args, "tag").trimmingCharacters(in: .whitespacesAndNewlines)
        return await MainActor.run { () -> Bool in
            if tag.isEmpty {
                EarsController.shared.endInterpreter()
                return true
            }
            if AppLock.shared.isLocked {
                EarsController.shared.endInterpreter()
                return false
            }
            guard EarsEngine.practiceOnDevice(tag) else { return false }
            return EarsController.shared.startInterpreter(locale: tag)
        }
    }
}
