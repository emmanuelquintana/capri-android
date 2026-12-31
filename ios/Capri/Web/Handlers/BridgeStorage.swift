import CryptoKit
import Foundation
import Security

/// Archivos de Capri en Application Support/capri (config.json, memory.json, chatlog.json) y las claves
/// de API selladas. Equivale a Store.kt y ChatLog.kt de Android: mismas reglas, mismo formato "enc:".
enum BridgeStorage {
    static let configFile = "config.json"
    static let memoryFile = "memory.json"
    static let memoryPrevFile = "memory.prev.json"
    static let chatLogFile = "chatlog.json"
    /// Igual que ChatLog.MAX en Android: se guardan las últimas 1500 entradas.
    static let chatLogMax = 1500

    enum StorageError: Error, LocalizedError {
        case keychain(OSStatus)
        case seal

        var errorDescription: String? {
            switch self {
            case .keychain(let status): return "No se pudo acceder a la Keychain (\(status))"
            case .seal: return "No se pudo guardar la clave de forma segura"
            }
        }
    }

    private static let fileLock = NSLock()
    private static let keyLock = NSLock()
    private static let keyService = "io.github.emmanuelquintana.capri.keys"
    private static let keyAccount = "aes256-gcm"

    // MARK: - Carpeta y archivos

    /// Application Support/capri, creada si falta.
    static var directory: URL {
        let fm = FileManager.default
        let base = (try? fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true))
            ?? fm.temporaryDirectory
        let dir = base.appendingPathComponent("capri", isDirectory: true)
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    static func url(_ name: String) -> URL {
        directory.appendingPathComponent(name)
    }

    static func readData(_ name: String) -> Data? {
        fileLock.lock()
        defer { fileLock.unlock() }
        return try? Data(contentsOf: url(name))
    }

    /// Escritura atómica: se escribe a un temporal y se cambia, así un corte a medias no deja el archivo roto.
    static func writeData(_ data: Data, _ name: String) throws {
        fileLock.lock()
        defer { fileLock.unlock() }
        try data.write(to: url(name), options: .atomic)
    }

    // MARK: - config.json

    /// config.json como objeto; {} si no existe o está roto (como Store.config() en Android).
    static func readConfig() -> [String: Any] {
        guard let data = readData(configFile),
              let object = try? JSONSerialization.jsonObject(with: data),
              let dict = object as? [String: Any] else {
            return [:]
        }
        return dict
    }

    static func writeConfig(_ object: [String: Any]) throws {
        let data = try JSONSerialization.data(withJSONObject: object, options: [.sortedKeys])
        try writeData(data, configFile)
        AccountService.noteChange() // (1.18) la cuenta guarda sola cuando hay silencio
    }

    // MARK: - memory.json

    /// La memoria de Capri; si memory.json está roto, la copia anterior (como Store.memory() en Android).
    static func loadMemory() -> [String: Any]? {
        for name in [memoryFile, memoryPrevFile] {
            if let data = readData(name),
               let dict = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
                return dict
            }
        }
        return nil
    }

    /// Si la memoria nueva es mucho más pequeña que la guardada (más de 400 bytes y menos de un tercio),
    /// la anterior queda en memory.prev.json, igual que Store.write en Android.
    static func saveMemory(_ data: Data) throws {
        fileLock.lock()
        defer { fileLock.unlock() }
        let current = url(memoryFile)
        if let old = try? Data(contentsOf: current), old.count > 400, data.count * 3 < old.count {
            try? old.write(to: url(memoryPrevFile), options: .atomic)
        }
        try data.write(to: current, options: .atomic)
        AccountService.noteChange() // (1.18) la cuenta guarda sola cuando hay silencio
    }

    // MARK: - chatlog.json

    /// Añade una pareja pregunta/respuesta (ChatLog.add en Android) a su conversación («c»). Las respuestas vacías no se guardan.
    /// Hasta 20 000 caracteres por lado, como Android (mensajes largos, código, el texto de un archivo).
    static func addChat(q: String, a: String, at: Int64, conv: String) throws {
        if a.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return }
        RecapStore.bump("chat") // (1.16.0) Tu recap: un mensaje más en el chat
        fileLock.lock()
        defer { fileLock.unlock() }
        var list = readChatUnlocked()
        list.append(["q": String(q.prefix(20000)), "a": String(a.prefix(20000)), "at": at, "c": conv])
        if list.count > chatLogMax {
            list.removeFirst(list.count - chatLogMax)
        }
        let data = try JSONSerialization.data(withJSONObject: list, options: [])
        try data.write(to: url(chatLogFile), options: .atomic)
        AccountService.noteChange() // (1.18) la cuenta guarda sola cuando hay silencio
    }

    static func chatLog() -> [[String: Any]] {
        fileLock.lock()
        defer { fileLock.unlock() }
        return readChatUnlocked()
    }

    /// Lo dicho en una conversación (ChatLog.forConv): las entradas sin «c» son de la principal («main»).
    static func chatLog(conv id: String) -> [[String: Any]] {
        chatLog().filter { entry in
            let c = entry["c"] as? String ?? ""
            return (c.isEmpty ? "main" : c) == id
        }
    }

    /// Quita lo dicho en una conversación borrada (ChatLog.removeConv en Android).
    static func removeChat(conv id: String) {
        fileLock.lock()
        defer { fileLock.unlock() }
        let kept = readChatUnlocked().filter { entry in
            let c = entry["c"] as? String ?? ""
            return (c.isEmpty ? "main" : c) != id
        }
        if let data = try? JSONSerialization.data(withJSONObject: kept, options: []) {
            try? data.write(to: url(chatLogFile), options: .atomic)
        }
    }

    /// Une el chat de otra copia con este (ChatLog.merge en Android): sin repetir, por fecha, las últimas chatLogMax.
    static func mergeChat(_ other: [[String: Any]]) throws {
        fileLock.lock()
        defer { fileLock.unlock() }
        var seen = Set<String>()
        var all: [[String: Any]] = []
        for entry in readChatUnlocked() + other {
            let q = String((entry["q"] as? String ?? "").prefix(80))
            if seen.insert("\(chatTime(entry))|\(q)").inserted {
                all.append(entry)
            }
        }
        all.sort { chatTime($0) < chatTime($1) }
        if all.count > chatLogMax {
            all.removeFirst(all.count - chatLogMax)
        }
        let data = try JSONSerialization.data(withJSONObject: all, options: [])
        try data.write(to: url(chatLogFile), options: .atomic)
    }

    private static func chatTime(_ entry: [String: Any]) -> Int64 {
        (entry["at"] as? NSNumber)?.int64Value ?? 0
    }

    /// Vacía chatlog.json (el «Borrar» de la pestaña Chat y el vaciado de la página chatlog).
    static func clearChat() throws {
        try writeData(Data("[]".utf8), chatLogFile)
    }

    /// Llamar solo con fileLock tomado.
    private static func readChatUnlocked() -> [[String: Any]] {
        guard let data = try? Data(contentsOf: url(chatLogFile)),
              let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
            return []
        }
        return list
    }

    // MARK: - Claves selladas (AES-GCM, clave aleatoria en la Keychain)

    /// Sella una clave en dos partes: "enc:" + base64(AES-GCM con la clave de la Keychain) + "~" +
    /// base64(AES-GCM con la clave de respaldo de `.capri-key`). Si la Keychain no puede sellar (por ejemplo
    /// tras re-firmar la app), queda "enc:~" + respaldo: nunca falla por eso. Vacío se devuelve tal cual.
    static func seal(_ plain: String) throws -> String {
        if plain.isEmpty { return plain }
        let fallback = try sealBox(plain, using: try softwareKey()).base64EncodedString()
        guard let key = try? aesKey(),
              let primary = try? sealBox(plain, using: key).base64EncodedString() else {
            return "enc:~" + fallback
        }
        return "enc:" + primary + "~" + fallback
    }

    /// Abre una clave sellada. Lo que no empieza por "enc:" se devuelve tal cual. Prueba primero la parte de
    /// la Keychain (los valores antiguos solo tienen esa) y luego la de respaldo. Si ninguna abre, "".
    static func open(_ stored: String) -> String {
        guard stored.hasPrefix("enc:") else { return stored }
        let parts = stored.dropFirst(4).split(separator: "~", maxSplits: 1, omittingEmptySubsequences: false)
        let primary = parts.first.map(String.init) ?? ""
        let fallback = parts.count > 1 ? String(parts[1]) : ""
        if let key = try? existingAESKey(), let plain = openBox(primary, using: key) {
            return plain
        }
        if !fallback.isEmpty, let key = try? softwareKey(), let plain = openBox(fallback, using: key) {
            return plain
        }
        return ""
    }

    /// Si la clave guardada se puede abrir ahora mismo. Un texto que no está sellado siempre se puede usar.
    static func canOpen(_ stored: String) -> Bool {
        guard stored.hasPrefix("enc:") else { return true }
        return !open(stored).isEmpty
    }

    /// Re-sella las claves de config.json en el formato de dos partes: las texto plano y las «enc:» de una
    /// sola parte que sí se pueden abrir. Se llama una vez al arrancar, antes de cargar la página.
    /// Escribe config.json solo si algo cambió. No registra nunca los valores.
    static func upgradeSecrets() {
        var config = readConfig()
        var changed = false

        func upgrade(_ value: String) -> String? {
            if value.isEmpty { return nil }
            if !value.hasPrefix("enc:") {
                return try? BridgeStorage.seal(value)
            }
            // Ya en dos partes: no se toca.
            if value.contains("~") { return nil }
            let plain = BridgeStorage.open(value)
            guard !plain.isEmpty else { return nil }
            return try? BridgeStorage.seal(plain)
        }

        if var apiKeys = config["apiKeys"] as? [String: Any] {
            var keysChanged = false
            for (provider, value) in apiKeys {
                guard let text = value as? String, let next = upgrade(text) else { continue }
                apiKeys[provider] = next
                keysChanged = true
            }
            if keysChanged {
                config["apiKeys"] = apiKeys
                changed = true
            }
        }

        for field in ["streamYoutubeKey", "imageApiKey"] {
            guard let text = config[field] as? String, let next = upgrade(text) else { continue }
            config[field] = next
            changed = true
        }

        guard changed else { return }
        try? writeConfig(config)
    }

    // MARK: - Partes de una clave sellada

    /// AES-GCM con la clave dada, en base64 (nonce + cifrado + etiqueta).
    private static func sealBox(_ plain: String, using key: SymmetricKey) throws -> Data {
        let box = try AES.GCM.seal(Data(plain.utf8), using: key)
        guard let combined = box.combined else { throw StorageError.seal }
        return combined
    }

    /// Abre una parte en base64 con la clave dada; nil si no abre o queda vacía.
    private static func openBox(_ base64: String, using key: SymmetricKey) -> String? {
        guard let raw = Data(base64Encoded: base64),
              let box = try? AES.GCM.SealedBox(combined: raw),
              let plain = try? AES.GCM.open(box, using: key),
              !plain.isEmpty else {
            return nil
        }
        return String(decoding: plain, as: UTF8.self)
    }

    /// La clave AES-256 de la Keychain; si no existe, se crea una aleatoria (solo este dispositivo).
    private static func aesKey() throws -> SymmetricKey {
        keyLock.lock()
        defer { keyLock.unlock() }
        if let existing = try keychainRead() {
            return SymmetricKey(data: existing)
        }
        let fresh = SymmetricKey(size: .bits256)
        let raw = fresh.withUnsafeBytes { Data($0) }
        try keychainWrite(raw)
        return fresh
    }

    /// La clave de la Keychain existente, sin crear una nueva (para abrir no hace falta crearla).
    private static func existingAESKey() throws -> SymmetricKey {
        keyLock.lock()
        defer { keyLock.unlock() }
        guard let existing = try keychainRead() else { throw StorageError.keychain(errSecItemNotFound) }
        return SymmetricKey(data: existing)
    }

    // MARK: - Clave de respaldo (.capri-key)

    private static let softKeyLock = NSLock()
    /// Archivo con 32 bytes aleatorios en Application Support/capri. Excluido de copias de seguridad.
    private static let softKeyFile = ".capri-key"

    /// La clave de respaldo; se crea al primer uso. No depende de la firma de la app ni de la Keychain.
    private static func softwareKey() throws -> SymmetricKey {
        softKeyLock.lock()
        defer { softKeyLock.unlock() }
        let target = url(softKeyFile)
        if let raw = try? Data(contentsOf: target), raw.count == 32 {
            return SymmetricKey(data: raw)
        }
        let fresh = SymmetricKey(size: .bits256)
        let raw = fresh.withUnsafeBytes { Data($0) }
        do {
            try raw.write(to: target, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            throw StorageError.seal
        }
        var excluded = target
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? excluded.setResourceValues(values)
        return fresh
    }

    private static func keyQuery() -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: keyService,
            kSecAttrAccount as String: keyAccount,
        ]
    }

    private static func keychainRead() throws -> Data? {
        var query = keyQuery()
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &out)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = out as? Data else {
            throw StorageError.keychain(status)
        }
        return data
    }

    private static func keychainWrite(_ data: Data) throws {
        var query = keyQuery()
        query[kSecValueData as String] = data
        query[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else {
            throw StorageError.keychain(status)
        }
    }
}
