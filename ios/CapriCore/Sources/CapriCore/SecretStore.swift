import Foundation
#if canImport(Security)
import Security
#endif

public enum SecretStoreError: Error, Equatable, Sendable {
    /// Error devuelto por Keychain (`OSStatus`).
    case keychain(Int32)
    /// El valor no es UTF-8 válido o no se puede codificar.
    case encoding
}

/// Almacén de secretos (claves de API). Nunca guardar claves en `UserDefaults` ni en el repo.
public protocol SecretStore: Sendable {
    func get(_ name: String) throws -> String?
    func set(_ name: String, _ value: String) throws
    func delete(_ name: String) throws
}

/// Implementación en memoria para pruebas y entornos sin Keychain.
public final class InMemorySecretStore: SecretStore, @unchecked Sendable {
    private let lock = NSLock()
    private var values: [String: String]

    public init(values: [String: String] = [:]) {
        self.values = values
    }

    public func get(_ name: String) throws -> String? {
        lock.lock()
        defer { lock.unlock() }
        return values[name]
    }

    public func set(_ name: String, _ value: String) throws {
        lock.lock()
        defer { lock.unlock() }
        values[name] = value
    }

    public func delete(_ name: String) throws {
        lock.lock()
        defer { lock.unlock() }
        values.removeValue(forKey: name)
    }
}

#if canImport(Security)
/// Keychain genérico (`kSecClassGenericPassword`) con servicio «capri» por defecto.
public final class KeychainSecretStore: SecretStore, Sendable {
    public let service: String

    public init(service: String = "capri") {
        self.service = service
    }

    private func baseQuery(_ name: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: name,
        ]
    }

    public func get(_ name: String) throws -> String? {
        var query = baseQuery(name)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne

        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        if status == errSecItemNotFound {
            return nil
        }
        guard status == errSecSuccess else {
            throw SecretStoreError.keychain(status)
        }
        guard let data = item as? Data, let value = String(data: data, encoding: .utf8) else {
            throw SecretStoreError.encoding
        }
        return value
    }

    public func set(_ name: String, _ value: String) throws {
        guard let data = value.data(using: .utf8) else {
            throw SecretStoreError.encoding
        }
        let query = baseQuery(name)

        // Intenta actualizar; si no existe, añade.
        let updateStatus = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if updateStatus == errSecSuccess {
            return
        }
        guard updateStatus == errSecItemNotFound else {
            throw SecretStoreError.keychain(updateStatus)
        }

        var addQuery = query
        addQuery[kSecValueData as String] = data
        addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        let addStatus = SecItemAdd(addQuery as CFDictionary, nil)
        guard addStatus == errSecSuccess else {
            throw SecretStoreError.keychain(addStatus)
        }
    }

    public func delete(_ name: String) throws {
        let status = SecItemDelete(baseQuery(name) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            throw SecretStoreError.keychain(status)
        }
    }
}
#endif
