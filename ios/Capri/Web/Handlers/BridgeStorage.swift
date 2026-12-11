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
    }

    // MARK: - chatlog.json

    /// Añade una pareja pregunta/respuesta (ChatLog.add en Android). Las respuestas vacías no se guardan.
    static func addChat(q: String, a: String, at: Int64) throws {
        if a.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return }
        fileLock.lock()
        defer { fileLock.unlock() }
        var list = readChatUnlocked()
        list.append(["q": String(q.prefix(2000)), "a": String(a.prefix(4000)), "at": at])
        if list.count > chatLogMax {
            list.removeFirst(list.count - chatLogMax)
        }
        let data = try JSONSerialization.data(withJSONObject: list, options: [])
        try data.write(to: url(chatLogFile), options: .atomic)
    }

    static func chatLog() -> [[String: Any]] {
        fileLock.lock()
        defer { fileLock.unlock() }
        return readChatUnlocked()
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

    /// Sella una clave: "enc:" + base64(nonce 12 bytes + texto cifrado + etiqueta 16 bytes), el mismo
    /// diseño que Store.seal en Android (iv + cifrado + etiqueta). Vacío se devuelve tal cual.
    static func seal(_ plain: String) throws -> String {
        if plain.isEmpty { return plain }
        let key = try aesKey()
        let box = try AES.GCM.seal(Data(plain.utf8), using: key)
        guard let combined = box.combined else { throw StorageError.seal }
        return "enc:" + combined.base64EncodedString()
    }

    /// Abre una clave sellada. Lo que no empieza por "enc:" se devuelve tal cual; si no se puede abrir, "".
    static func open(_ stored: String) -> String {
        guard stored.hasPrefix("enc:") else { return stored }
        guard let raw = Data(base64Encoded: String(stored.dropFirst(4))),
              let key = try? aesKey(),
              let box = try? AES.GCM.SealedBox(combined: raw),
              let plain = try? AES.GCM.open(box, using: key) else {
            return ""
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
