import CapriCore
import Foundation
import SwiftUI

/// Modo llamada en iPhone (1.18; en Android desde 1.17). «Llámame» abre la llamada y «cuelga» la cierra con su despedida.
/// Mientras dura, el oído atiende lo que digas sin su nombre (EarsController.setConversation) y la página avisa con
/// "live:call" (CallModeHandlers): su callmode.js, el mismo que en Android, es quien toma la iniciativa cuando te quedas
/// callado (su reloj, su petición a la IA y sus frases de «¿sigues ahí?» y de colgar). No hay un segundo reloj aquí: dos
/// relojes harían que hablara dos veces. Lo que sí hace esta clase es lo que la página no ve en iPhone: oír «cuelga» y
/// «llámame» antes de que el texto llegue al chat, decir la despedida, y avisar a la página de que hablaste («ears:speech»).
///
/// Límites de iPhone (honestos): solo funciona con la app abierta y el chat al frente (el oído de iPhone escucha así);
/// no hay llamada con la pantalla bloqueada ni con la app en segundo plano.
@MainActor
final class CallModeController: ObservableObject {
    static let shared = CallModeController()

    /// La llamada está puesta (la pastilla «En llamada» de ChatView).
    @Published private(set) var on = false
    /// Cuándo empezó (para el cronómetro de la pastilla).
    @Published private(set) var startedAt = Date()

    /// Cada cambio de la llamada: lo manda a la página como "live:call" {on}. Lo pone registerCallModeHandlers.
    var onChange: ((Bool) -> Void)?

    private var hangUpTask: Task<Void, Never>?

    private init() {
        // El oído puede apagar el modo conversación por su cuenta (3 min sin voz, chat cerrado o error del micro).
        EarsController.shared.onConversationEnded = { [weak self] in
            self?.turnOff()
        }
    }

    /// «llámame» (o el botón de llamada): abre la llamada. False si el oído no está activado y listo.
    @discardableResult
    func start() -> Bool {
        if on { return true }
        guard EarsController.shared.setConversation(true) else { return false }
        on = true
        startedAt = Date()
        onChange?(true)
        say(CallMode.fixed("hello", lang: language))
        return true
    }

    /// Cuelga. Con `goodbye`, dice su despedida y cuelga unos 2,5 s después (como hangUp(true) en Android).
    func hangUp(goodbye: Bool) {
        guard on else { return }
        hangUpTask?.cancel()
        hangUpTask = nil
        guard goodbye else {
            end()
            return
        }
        say(CallMode.fixed("bye", lang: language))
        hangUpTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 2_500_000_000)
            guard !Task.isCancelled else { return }
            self?.end()
        }
    }

    /// Lo que se oyó (ChatViewModel.heard), antes de mandarlo a la IA. True cuando ya se atendió aquí: «cuelga» (la llamada
    /// termina) o «llámame» (la llamada empieza). Lo demás sigue igual, y «llámame» dentro de una llamada no cuenta.
    func heard(_ text: String) -> Bool {
        let spoken = withoutName(text)
        if on {
            // La página cuenta su silencio desde que hablas (como ears:speech en Android): se le avisa y se le quita.
            CapriBridge.shared.emit("ears:speech", ["on": true])
            CapriBridge.shared.emit("ears:speech", ["on": false])
            if CallMode.wantsHangUp(spoken) {
                hangUp(goodbye: true)
                return true
            }
            return false
        }
        guard CallMode.wantsCall(spoken) else { return false }
        return start()
    }

    // MARK: - Privado

    /// La app en español, inglés, etc. (la de la página, la misma de Ajustes).
    private var language: String { L10n.lang() }

    /// Cuelga de verdad: el oído vuelve a pedir su nombre, y la página se entera de que la llamada acabó.
    private func end() {
        hangUpTask?.cancel()
        hangUpTask = nil
        _ = EarsController.shared.setConversation(false)
        turnOff()
    }

    private func turnOff() {
        guard on else { return }
        on = false
        hangUpTask?.cancel()
        hangUpTask = nil
        onChange?(false)
    }

    /// Quita un «Capri» al principio: el oído lo pone cuando te oyó sin él, y las frases de colgar no lo llevan.
    private func withoutName(_ text: String) -> String {
        let t = CallMode.norm(text)
        if t == "capri" { return "" }
        return t.hasPrefix("capri ") ? String(t.dropFirst(6)) : t
    }

    /// Una frase suya en voz alta: como su voz en el chat (voice:say de la página).
    private func say(_ line: String) {
        guard !line.isEmpty else { return }
        VoiceHandlers.speaker.say([
            "id": "call-\(Int(Date().timeIntervalSince1970 * 1000))",
            "kind": "answer",
            "text": line,
            "lang": VoiceService.voiceLanguage(for: language) ?? "es-MX",
        ])
    }
}
