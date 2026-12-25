import CapriCore
import Foundation

/// Métodos del puente del enlace celular ↔ PC (HostBridge.kt "link:*"), con las mismas formas JSON que Android.
enum LinkHandlers {
    /// Métodos que registra este archivo (se restan de UnsupportedHandlers.names).
    static let handled: Set<String> = [
        "link:state", "link:pair", "link:send", "link:forget", "link:ping", "link:pull",
    ]
}

/// Registra los handlers de LinkHandlers.handled. Se llama desde CapriBridge.makeDefault() antes de UnsupportedHandlers.
func registerLinkHandlers(_ bridge: CapriBridge) {
    // Vincular: el teléfono se ve en Ajustes y, con la PC vinculada, la pregunta de «manda esto a mi compu» funciona.
    Task { await LinkClient.shared.startPolling() }

    bridge.register("link:state") { _ in
        await LinkClient.shared.state()
    }

    // {"code": "24 letras"} → {"name": "nombre de la PC"}
    bridge.register("link:pair") { args in
        try await linkCall {
            let name = try await LinkClient.shared.pair(code: BridgeArgs.string(args, "code"))
            return ["name": name] as [String: Any]
        }
    }

    // {"text": "…"} → {"name": "nombre de la PC"}. Un enlace (http/https, sin espacios) va como «link»; lo demás como «text».
    bridge.register("link:send") { args in
        try await linkCall {
            let text = BridgeArgs.string(args, "text").trimmingCharacters(in: .whitespacesAndNewlines)
            let isLink = (text.hasPrefix("http://") || text.hasPrefix("https://")) && !text.contains(where: { $0.isWhitespace })
            let name = try await LinkClient.shared.send(kind: isLink ? "link" : "text", name: "", data: Data(text.utf8))
            return ["name": name] as [String: Any]
        }
    }

    bridge.register("link:forget") { _ in
        await LinkClient.shared.forget()
        return true
    }

    bridge.register("link:ping") { _ in
        let found = await LinkClient.shared.ping()
        return ["found": found] as [String: Any]
    }

    // Pide a la PC lo que tenga para este iPhone ahora mismo: {"got": cuántas cosas llegaron}
    bridge.register("link:pull") { _ in
        try await linkCall {
            let got = try await LinkClient.shared.pull(force: true)
            return ["got": got] as [String: Any]
        }
    }
}

/// Un fallo del enlace responde `{"error": código}`, con el mismo código que lanza Link.kt (not-found, bad-code…).
private func linkCall(_ work: () async throws -> Any?) async throws -> Any? {
    do {
        return try await work()
    } catch let failure as LinkFailure {
        throw CapriBridgeError(message: failure.code, code: failure.code)
    }
}
