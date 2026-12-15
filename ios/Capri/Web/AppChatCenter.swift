import Foundation

/// La pestaña Chat de iOS, como AppChat.kt de Android: lo que escribes se envía a la página (el cerebro web,
/// assets/android/appchat.js) con "app:chat", y ella responde con "appchat:partial" mientras escribe y
/// "appchat:reply" al terminar. La página guarda el par pregunta/respuesta en chatlog.json (chatlog:add), así que
/// el historial lo escribe solo la página.
@MainActor
final class AppChatCenter: ObservableObject {
    static let shared = AppChatCenter()

    /// Lo que va escribiendo ella: (id de tu mensaje, texto hasta ahora).
    var onPartial: (@MainActor (String, String) -> Void)?
    /// Su respuesta final: (id de tu mensaje, texto, ok). Con ok false, el texto ya es una línea amable y localizada.
    var onReply: (@MainActor (String, String, Bool) -> Void)?

    private init() {}

    /// Envía tu mensaje a la página, con la conversación en la que lo escribiste (AppChat.ask en Android).
    /// Si la página aún no está en pantalla, el evento se pierde y la vista muestra el aviso de tiempo agotado.
    func ask(id: String, text: String) {
        CapriBridge.shared.emit("app:chat", ["id": id, "text": text, "conv": Conversations.shared.activeId])
    }

    func deliverPartial(id: String, text: String) {
        onPartial?(id, text)
    }

    func deliverReply(id: String, text: String, ok: Bool) {
        onReply?(id, text, ok)
    }
}

/// Registra "appchat:partial" y "appchat:reply" (los métodos que la página invoca con send()).
/// Se llama desde CapriBridge.makeDefault() antes de registerUnsupportedHandlers.
func registerAppChatHandlers(_ bridge: CapriBridge) {
    bridge.register("appchat:partial") { args in
        let id = BridgeArgs.string(args, "id")
        let text = BridgeArgs.string(args, "text")
        await MainActor.run {
            AppChatCenter.shared.deliverPartial(id: id, text: text)
        }
        return NSNull()
    }

    bridge.register("appchat:reply") { args in
        let id = BridgeArgs.string(args, "id")
        let text = BridgeArgs.string(args, "text")
        // Como en Android (optBoolean("ok", true)): sin el campo, la respuesta cuenta como buena.
        let ok = (BridgeArgs.object(args)["ok"] as? Bool) ?? true
        await MainActor.run {
            AppChatCenter.shared.deliverReply(id: id, text: text, ok: ok)
        }
        return NSNull()
    }
}
