import CapriCore
import Foundation

/// Modo llamada en el puente (1.18, como Ears.setConversation en Android): "voice:call" con {on: Bool} enciende o apaga
/// la llamada y devuelve lo que quedó (true si está puesta). Cada cambio sale a la página como "live:call" {on}.
/// Se registra después de registerDoctorHandlers, que antes respondía false a este método.
func registerCallModeHandlers(_ bridge: CapriBridge) {
    // El cambio sale a la página: el callmode.js de la página (la iniciativa) se entera así.
    Task { @MainActor in
        CallModeController.shared.onChange = { [weak bridge] on in
            bridge?.emit("live:call", ["on": on])
        }
    }

    bridge.register("voice:call") { args in
        let on = BridgeArgs.bool(args, "on")
        return await MainActor.run { () -> Bool in
            if on {
                return CallModeController.shared.start()
            }
            CallModeController.shared.hangUp(goodbye: false)
            return false
        }
    }
}
