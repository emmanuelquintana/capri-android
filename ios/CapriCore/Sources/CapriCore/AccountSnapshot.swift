import Foundation

/// Lo que este iPhone tiene de tu cuenta. Lo implementa la app (los archivos viven allí, no en CapriCore).
public protocol AccountSource {
    /// config.json entero. Aquí se filtran lo local y lo sellado; no hace falta quitarlo antes.
    func config() -> [String: Any]
    /// memory.json, o nil si no hay.
    func memory() -> [String: Any]?
    /// Todo el chat, lo más viejo primero. Cada entrada: "q", "a", "at" y, si es privada (gastos), "p" = 1.
    func chatLog() -> [[String: Any]]
    /// conversations.json, o nil si no hay.
    func conversations() -> [String: Any]?
}

/// Dónde se pone lo que trae una copia. Recibe valores ya unidos y filtrados: escribir y avisar a la página es cosa de la app.
public protocol AccountSink {
    func writeConfig(_ config: [String: Any]) throws
    func writeMemory(_ memory: [String: Any]) throws
    /// El chat completo que debe quedar (lo de aquí y lo de la copia, sin repetir).
    func writeChat(_ entries: [[String: Any]]) throws
    /// Las conversaciones completas que deben quedar.
    func writeConversations(_ conversations: [String: Any]) throws
}

public enum AccountSnapshotError: Error, Equatable {
    /// Ni con el chat recortado cabe en 750 000 bytes comprimidos.
    case tooBig
    /// Los bytes no son una copia de Capri (no es gzip, o no es JSON).
    case notSnapshot
}

/// (1.17) La copia de la cuenta en iPhone: el snapshot JSON que sube a la nube (igual que Account.snapshot / restore de Android)
/// con lo que este teléfono sí tiene: ajustes (sin claves de IA ni lo de cada aparato), memoria, chat y conversaciones.
/// No inventa nada: lo que no existe aquí no sale, y al restaurar se ignora sin romper.
///
/// Formato: { v: 1, at, app, platform: "ios", config, memory?, chatlog, convs? }, en gzip (Gzip.swift), como Android.
public enum AccountSnapshot {
    public static let version = 1
    /// Igual que Android: el chat que sale en el snapshot son como mucho 1,5 MB sin comprimir (lo más nuevo).
    public static let chatLimitBytes = 1_500_000
    /// Tope del gzip (Firestore rechaza más de 1 MiB, y los bytes viajan en base64, un tercio más).
    public static let maxGzipBytes = 750_000
    /// Id de la conversación principal (Conversations.mainId en la app).
    public static let mainConversation = "main"

    /// Lo que es de este aparato y no viaja (igual que CopyBackup.local en la app y Account.LOCAL en Android).
    public static let localKeys: Set<String> = [
        "lang", "language", "scale", "displayId", "iconAt", "floatAt", "float", "perfMode", "render", "motion",
        "motionAsked", "xmas", "ollamaHost", "customUrl", "claudeCwd", "startOnBoot", "lan", "gamer", "watchScreen",
        "ghost", "ghostCards", "icon", "visible", "streaming", "saver", "voiceEngine", "voiceMode", "voiceNeuralModel",
        "voiceThreads", "voiceUnloadMin", "voiceDsp", "voiceFallback", "welcomed", "hooksCopied", "models",
        "musicPkg", "videoPkg", "pausedUntil", "autoDressAt", "streamYoutubeKey", "apiKeys", "provider",
    ]

    public static func isLocal(_ key: String) -> Bool {
        localKeys.contains(key) || key.hasPrefix("phoneVoice_")
    }

    /// Un secreto sellado a este teléfono («enc:», «dp:» o «vault:»): nunca sale ni entra por la copia.
    public static func isSealed(_ value: Any) -> Bool {
        String(describing: value).range(of: #"(^|["\s])(enc|dp|vault):"#, options: .regularExpression) != nil
    }

    // MARK: - Construir

    /// El snapshot de este teléfono. [at] en milisegundos; [app] la versión de la app.
    public static func make(from source: AccountSource, at: Int64, app: String) -> [String: Any] {
        var out: [String: Any] = ["v": version, "at": at, "app": app, "platform": "ios"]
        var config = source.config()
        for key in Array(config.keys) where isLocal(key) || isSealed(config[key] ?? NSNull()) {
            config.removeValue(forKey: key)
        }
        out["config"] = config
        if let memory = source.memory() {
            out["memory"] = memory
        }
        out["chatlog"] = recentChat(source.chatLog())
        if let convs = source.conversations() {
            out["convs"] = convs
        }
        return out
    }

    /// Lo más nuevo del chat que cabe en [chatLimitBytes]. Lo privado (p = 1) no sale.
    static func recentChat(_ all: [[String: Any]]) -> [[String: Any]] {
        let shareable = all.filter { ($0["p"] as? NSNumber)?.intValue != 1 }
        var from = shareable.count
        var size = 0
        while from > 0 {
            let one = (try? JSONSerialization.data(withJSONObject: shareable[from - 1], options: []))?.count ?? 0
            if size + one > chatLimitBytes { break }
            size += one
            from -= 1
        }
        return Array(shareable[from...])
    }

    /// El snapshot de la nube unido con el de aquí, sin perder nada de ninguno: el chat y las conversaciones se unen
    /// (sin repetir); del resto, lo de aquí se queda y solo entra lo que falta (como joinAndPack de Android).
    public static func join(_ local: [String: Any], with cloud: [String: Any]) -> [String: Any] {
        var out = local
        if local["chatlog"] != nil || cloud["chatlog"] != nil {
            out["chatlog"] = mergeChat(
                (local["chatlog"] as? [[String: Any]]) ?? [],
                (cloud["chatlog"] as? [[String: Any]]) ?? [])
        }
        if let merged = mergeConversations(local["convs"] as? [String: Any], cloud["convs"] as? [String: Any]) {
            out["convs"] = merged
        }
        for (key, value) in cloud where out[key] == nil && key != "chatlog" && key != "convs" {
            out[key] = value
        }
        out.removeValue(forKey: "pv") // la marca del resguardo nunca viaja dentro de una copia de verdad
        return out
    }

    /// El chat de las dos listas, sin repetir (por «at» y el inicio de «q», como ChatLog.merge de Android), por fecha.
    /// Si una entrada está en las dos, gana la de [mine].
    public static func mergeChat(_ mine: [[String: Any]], _ other: [[String: Any]]) -> [[String: Any]] {
        var seen = Set<String>()
        var all: [(index: Int, entry: [String: Any])] = []
        for entry in mine + other {
            let key = "\(chatTime(entry))|\(leadingText(entry["q"]))"
            if seen.insert(key).inserted {
                all.append((all.count, entry))
            }
        }
        all.sort { left, right in
            let (a, b) = (chatTime(left.entry), chatTime(right.entry))
            return a != b ? a < b : left.index < right.index
        }
        return all.map { $0.entry }
    }

    /// Las conversaciones de las dos (como Conversations.merge): sin las borradas, por id, gana la de actividad más reciente («mt»).
    /// Nil si no hay ninguna conversación en ninguna de las dos.
    public static func mergeConversations(_ mine: [String: Any]?, _ cloud: [String: Any]?) -> [String: Any]? {
        guard mine != nil || cloud != nil else { return nil }
        let sources = [mine ?? [:], cloud ?? [:]]
        let dead = Set(sources.flatMap { strings($0["deleted"]) })
        var order: [String] = []
        var byId: [String: [String: Any]] = [:]
        for source in sources {
            for item in (source["items"] as? [[String: Any]]) ?? [] {
                guard let id = item["id"] as? String, !id.isEmpty, !dead.contains(id) else { continue }
                if let had = byId[id] {
                    if time(item["mt"]) > time(had["mt"]) {
                        byId[id] = item
                    }
                } else {
                    order.append(id)
                    byId[id] = item
                }
            }
        }
        let items = order.compactMap { byId[$0] }
        guard !items.isEmpty else { return nil }
        let wanted = (mine?["active"] as? String) ?? (cloud?["active"] as? String) ?? mainConversation
        let active = items.contains { ($0["id"] as? String) == wanted } ? wanted : ((items[0]["id"] as? String) ?? mainConversation)
        return ["active": active, "items": items, "deleted": dead.sorted()]
    }

    // MARK: - Restaurar

    /// Pone una copia en este teléfono. Ajustes: gana la copia, salvo lo local de este aparato y lo sellado. Memoria: se
    /// sustituye. Chat y conversaciones: se unen. Lo que este teléfono no tiene se ignora.
    public static func restore(_ snap: [String: Any], from source: AccountSource, to sink: AccountSink) throws {
        if let cloud = snap["config"] as? [String: Any] {
            var config = source.config()
            for (key, value) in cloud where !isLocal(key) && !isSealed(value) {
                config[key] = value
            }
            try sink.writeConfig(config)
        }
        if let memory = snap["memory"] as? [String: Any] {
            try sink.writeMemory(memory)
        }
        if let chat = snap["chatlog"] as? [[String: Any]] {
            try sink.writeChat(mergeChat(source.chatLog(), chat))
        }
        if let merged = mergeConversations(source.conversations(), snap["convs"] as? [String: Any]) {
            try sink.writeConversations(merged)
        }
    }

    // MARK: - Empaquetar

    /// JSON del snapshot (claves ordenadas, para que lo mismo dé los mismos bytes).
    public static func json(_ snap: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: snap, options: [.sortedKeys])
    }

    /// El gzip del snapshot, de 750 000 bytes como mucho. Si no cabe, recorta el chat por el principio (se queda la
    /// mitad más nueva, hasta 12 veces) y, si aún no cabe, quita el chat. Cambia [snap] para que coincida con lo escrito.
    public static func pack(_ snap: inout [String: Any]) throws -> Data {
        var gz = try Gzip.compress(json(snap))
        var tries = 0
        while gz.count > maxGzipBytes && tries < 12 {
            tries += 1
            if let chat = snap["chatlog"] as? [[String: Any]], chat.count > 1 {
                snap["chatlog"] = Array(chat[(chat.count / 2)...])
            } else if snap["chatlog"] != nil {
                snap.removeValue(forKey: "chatlog")
            } else {
                break
            }
            gz = try Gzip.compress(json(snap))
        }
        guard gz.count <= maxGzipBytes else { throw AccountSnapshotError.tooBig }
        return gz
    }

    /// Abre un gzip de copia (lo que escribe Android o este iPhone).
    public static func unpack(_ gz: Data) throws -> [String: Any] {
        let raw = try Gzip.decompress(gz)
        guard let object = (try? JSONSerialization.jsonObject(with: raw, options: [])) as? [String: Any] else {
            throw AccountSnapshotError.notSnapshot
        }
        return object
    }

    /// El resguardo que queda en la cuenta privada (data/backup): una copia válida, sin datos, con «pv» = 1.
    public static func stub(app: String) -> [String: Any] {
        ["v": version, "pv": 1, "at": 1, "app": app]
    }

    /// Verdadero si la copia es solo el resguardo (no trae nada que restaurar).
    public static func isStub(_ snap: [String: Any]) -> Bool {
        (snap["pv"] as? NSNumber)?.intValue == 1
            && snap["config"] == nil && snap["memory"] == nil && snap["chatlog"] == nil && snap["convs"] == nil
    }

    /// Huella del snapshot sin la hora (sha256 en hexadecimal): si no cambió nada desde la última copia, no hay nada que subir.
    public static func fingerprint(_ snap: [String: Any]) throws -> String {
        var same = snap
        same.removeValue(forKey: "at")
        return Sha256Hex.of(try json(same))
    }

    // MARK: - Ayudas

    /// Número de un «at» (o de un id de tiempo); sin dato, 0.
    private static func chatTime(_ entry: [String: Any]) -> Int64 {
        time(entry["at"])
    }

    private static func time(_ value: Any?) -> Int64 {
        (value as? NSNumber)?.int64Value ?? 0
    }

    private static func strings(_ value: Any?) -> [String] {
        (value as? [String]) ?? []
    }

    /// Los primeros 80 caracteres en UTF-16 (como take(80) en Kotlin), para que la clave de unión sea la misma en los dos sistemas.
    private static func leadingText(_ value: Any?) -> String {
        let text = (value as? String) ?? ""
        return String(decoding: Array(text.utf16.prefix(80)), as: UTF16.self)
    }
}
