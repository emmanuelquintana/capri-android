import Foundation

/// Lo que se le da a Capri desde la pestaña Chat (📷 y 📎), esperando a que su página lo tome. Como
/// ShareActivity.pending en Android: la app avisa con `share:in`, la página llama a `share:take` una vez
/// y responde con el id que va en `app`, que llega a la pestaña como "appchat:reply".
@MainActor
final class SharePending {
    static let shared = SharePending()

    /// { kind, text, name, image?, doc?, app }. Como ShareActivity.take(): se entrega una sola vez.
    var pending: [String: Any]?

    private init() {}

    func put(_ payload: [String: Any]) {
        pending = payload
    }

    /// Lo devuelve y lo borra: una segunda llamada no recibe nada.
    func take() -> [String: Any]? {
        let value = pending
        pending = nil
        return value
    }
}

/// Registra "share:take" (antes era un stub en UnsupportedHandlers). Sin nada pendiente responde null.
/// Se llama desde CapriBridge.makeDefault() antes de registerUnsupportedHandlers.
func registerShareHandlers(_ bridge: CapriBridge) {
    bridge.register("share:take") { _ in
        let taken = await MainActor.run { SharePending.shared.take() }
        guard let taken else {
            return NSNull()
        }
        return taken
    }
}
