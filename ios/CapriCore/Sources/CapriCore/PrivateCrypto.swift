import Foundation

/// (1.17) La cuenta privada: toda la copia de la nube (chat, memoria, ajustes) cifrada con el mismo secreto que las claves
/// (VaultCrypto). Mismo PBKDF2 y AES-GCM, otro texto de AAD y bytes en vez de texto (la copia es grande). Igual que
/// PrivateCrypto.kt y private.rs; ver docs/private-account.md.
///
///   bytes = "CP1" | iteraciones (4 bytes, big endian) | sal (16) | nonce (12) | AES-256-GCM cifrado + etiqueta (16)
///   AAD   = "capri-private/1/" + uid de la cuenta
public enum PrivateCrypto {
    static let magic: [UInt8] = [0x43, 0x50, 0x31] // "CP1"
    static let headLength = 3 + 4 + 16 + 12
    static let aadPrefix = "capri-private/1/"

    /// Cifra la copia (ya comprimida) con el secreto para la cuenta [uid]. Sal y nonce al azar.
    public static func seal(secret: String, uid: String, plain: Data) throws -> Data {
        try sealFixed(secret: secret, uid: uid, plain: plain, iterations: VaultCrypto.iterations,
                      salt: VaultCrypto.randomBytes(16), nonce: VaultCrypto.randomBytes(12))
    }

    /// Igual que [seal], con costo, sal y nonce dados. Solo para las pruebas (rehacer un vector byte a byte).
    static func sealFixed(secret: String, uid: String, plain: Data, iterations: Int, salt: Data, nonce: Data) throws -> Data {
        let aesKey = try VaultCrypto.key(secret: secret, salt: salt, iterations: iterations)
        let sealed = try VaultCrypto.gcmSeal(key: aesKey, nonce: nonce, aad: VaultCrypto.aad(aadPrefix, uid), plain: plain)
        var out: [UInt8] = magic
        let count = UInt32(iterations)
        out.append(UInt8((count >> 24) & 0xff))
        out.append(UInt8((count >> 16) & 0xff))
        out.append(UInt8((count >> 8) & 0xff))
        out.append(UInt8(count & 0xff))
        return Data(out) + salt + nonce + sealed
    }

    /// Verdadero si los bytes parecen una copia de este formato (la marca «CP1» y un tamaño posible).
    public static func looks(_ bytes: Data) -> Bool {
        looks([UInt8](bytes))
    }

    private static func looks(_ b: [UInt8]) -> Bool {
        b.count >= headLength + VaultCrypto.tagLength && Array(b[0..<3]) == magic
    }

    /// Abre la copia. [VaultCrypto.Failure.wrong] si el secreto o los bytes no cuadran;
    /// [VaultCrypto.Failure.unknown] si no es de esta versión o no es una copia.
    public static func open(secret: String, uid: String, bytes: Data) throws -> Data {
        let b = [UInt8](bytes)
        guard looks(b) else { throw VaultCrypto.Failure.unknown }
        let iterations = (Int(b[3]) << 24) | (Int(b[4]) << 16) | (Int(b[5]) << 8) | Int(b[6])
        guard (VaultCrypto.minIterations...VaultCrypto.maxIterations).contains(iterations) else {
            throw VaultCrypto.Failure.unknown
        }
        let salt = Data(b[7..<23])
        let nonce = Data(b[23..<35])
        let sealed = Data(b[35...])
        let aesKey = try VaultCrypto.key(secret: secret, salt: salt, iterations: iterations)
        return try VaultCrypto.gcmOpen(key: aesKey, nonce: nonce, aad: VaultCrypto.aad(aadPrefix, uid), sealed: sealed)
    }
}
