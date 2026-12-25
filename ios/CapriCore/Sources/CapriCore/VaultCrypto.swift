import Foundation
#if canImport(CommonCrypto)
import CommonCrypto
#endif
#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// (1.17) El candado de las claves de API que eliges guardar en tu cuenta (formato cv1). Mismo formato que Android
/// (VaultCrypto.kt) y PC (vault.rs): un bloque hecho en uno se abre en el otro. Ver docs/vault-format.md.
///
///   bloque = "cv1.<iteraciones>.<sal>.<nonce>.<cifrado+etiqueta>"   (base64url, sin relleno)
///   llave  = PBKDF2-HMAC-SHA256(secreto normalizado, sal, iteraciones) -> 32 bytes
///   cifra  = AES-256-GCM, nonce de 12 bytes al azar, AAD = "capri-vault/1/" + uid de la cuenta
///
/// El secreto no sale del dispositivo ni se guarda en la nube. Sin red ni archivos: solo lógica.
public enum VaultCrypto {
    /// Iteraciones al crear (600 000). Al abrir se aceptan de 100 000 a 5 000 000.
    public static let iterations = 600_000
    public static let minIterations = 100_000
    public static let maxIterations = 5_000_000
    /// Un secreto propio necesita al menos 10 caracteres tras normalizar (como Vault.acceptable en Android).
    public static let minOwnLength = 10

    static let saltLength = 16
    static let nonceLength = 12
    static let tagLength = 16
    static let aadPrefix = "capri-vault/1/"

    /// Por qué no se abrió. «wrong» y los cambios de bloque dan lo mismo, a propósito.
    public enum Failure: Error, Equatable {
        /// El secreto no abre el bloque, o el bloque (o el uid) cambió.
        case wrong
        /// Un bloque que esta versión no sabe leer: otra versión, basura o un costo absurdo.
        case unknown
    }

    static let base32Alphabet: [Character] = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567")
    private static let spaceCharacters: Set<Character> = [" ", "\t", "\n", "\r", "\u{0B}", "\u{0C}"]

    // MARK: - Secreto

    /// Lo escrito, tal como se usa: Unicode NFKC y sin espacios a los lados. Un código de recuperación (26 letras
    /// o dígitos 2-7, con o sin guiones, en cualquier caso) queda en mayúsculas y sin guiones. Igual que Android.
    public static func canon(_ input: String) -> String {
        let trimmed = input.precomposedStringWithCompatibilityMapping
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let code = trimmed
            .filter { !spaceCharacters.contains($0) && $0 != "-" }
            .uppercased()
        let isCode = code.count == 26 && code.allSatisfy { base32Alphabet.contains($0) }
        return isCode ? code : trimmed
    }

    /// Un secreto propio que sirve (al menos 10 caracteres tras normalizar).
    public static func acceptable(_ secret: String) -> Bool {
        canon(secret).count >= minOwnLength
    }

    /// Código de recuperación nuevo: 128 bits al azar en 26 letras base32, en grupos de 4 («ABCD-EFGH-…»).
    public static func newCode() -> String {
        var rng = SystemRandomNumberGenerator()
        var bytes = [UInt8](repeating: 0, count: 16)
        for index in bytes.indices {
            bytes[index] = UInt8.random(in: 0...255, using: &rng)
        }
        var letters: [Character] = []
        var buffer = 0
        var bits = 0
        for byte in bytes {
            buffer = (buffer << 8) | Int(byte)
            bits += 8
            while bits >= 5 {
                letters.append(base32Alphabet[(buffer >> (bits - 5)) & 31])
                bits -= 5
            }
            buffer &= (1 << bits) - 1
        }
        if bits > 0 {
            letters.append(base32Alphabet[(buffer << (5 - bits)) & 31])
        }
        var groups: [String] = []
        var start = 0
        while start < letters.count {
            let end = min(start + 4, letters.count)
            groups.append(String(letters[start..<end]))
            start = end
        }
        return groups.joined(separator: "-")
    }

    // MARK: - Llave

    /// PBKDF2-HMAC-SHA256 del secreto normalizado (en UTF-8) → llave AES de 32 bytes.
    static func key(secret: String, salt: Data, iterations: Int) throws -> SymmetricKey {
        let password = Array(canon(secret).utf8)
        return SymmetricKey(data: try pbkdf2(password: password, salt: salt, iterations: iterations))
    }

    static func pbkdf2(password: [UInt8], salt: Data, iterations: Int) throws -> Data {
        #if canImport(CommonCrypto)
        var out = [UInt8](repeating: 0, count: 32)
        let status = out.withUnsafeMutableBufferPointer { outBuffer -> Int32 in
            salt.withUnsafeBytes { saltBuffer -> Int32 in
                password.withUnsafeBytes { passwordBuffer -> Int32 in
                    CCKeyDerivationPBKDF(
                        CCPBKDFAlgorithm(kCCPBKDF2),
                        passwordBuffer.baseAddress?.assumingMemoryBound(to: CChar.self),
                        password.count,
                        saltBuffer.baseAddress?.assumingMemoryBound(to: UInt8.self),
                        salt.count,
                        CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
                        UInt32(iterations),
                        outBuffer.baseAddress,
                        32
                    )
                }
            }
        }
        guard status == kCCSuccess else { throw Failure.unknown }
        return Data(out)
        #else
        // Sin CommonCrypto (Linux, pruebas): el mismo PBKDF2 con HMAC de swift-crypto. Más lento, mismo resultado.
        let macKey = SymmetricKey(data: password)
        var first = Data(salt)
        first.append(contentsOf: [0, 0, 0, 1])
        var u = Data(HMAC<SHA256>.authenticationCode(for: first, using: macKey))
        var t = [UInt8](u)
        if iterations > 1 {
            for _ in 1..<iterations {
                u = Data(HMAC<SHA256>.authenticationCode(for: u, using: macKey))
                for index in 0..<32 {
                    t[index] ^= u[index]
                }
            }
        }
        return Data(t)
        #endif
    }

    // MARK: - AES-256-GCM (compartido con PrivateCrypto)

    static func aad(_ prefix: String, _ uid: String) -> Data {
        Data((prefix + uid).utf8)
    }

    /// Cifra y devuelve cifrado + etiqueta de 16 bytes (lo que va después del nonce en los dos formatos).
    static func gcmSeal(key: SymmetricKey, nonce: Data, aad: Data, plain: Data) throws -> Data {
        let box = try AES.GCM.seal(plain, using: key, nonce: AES.GCM.Nonce(data: nonce), authenticating: aad)
        return box.ciphertext + box.tag
    }

    /// Abre cifrado + etiqueta. Cualquier fallo de la etiqueta (secreto, uid o bytes cambiados) es «wrong».
    static func gcmOpen(key: SymmetricKey, nonce: Data, aad: Data, sealed: Data) throws -> Data {
        guard sealed.count >= tagLength else { throw Failure.unknown }
        let body = Data(sealed.prefix(sealed.count - tagLength))
        let tag = Data(sealed.suffix(tagLength))
        do {
            let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: nonce), ciphertext: body, tag: tag)
            return try AES.GCM.open(box, using: key, authenticating: aad)
        } catch {
            throw Failure.wrong
        }
    }

    static func randomBytes(_ count: Int) -> Data {
        var rng = SystemRandomNumberGenerator()
        return Data((0..<count).map { _ in UInt8.random(in: 0...255, using: &rng) })
    }

    // MARK: - Bloque cv1

    /// Cifra [plain] con el secreto para la cuenta [uid] y devuelve el bloque «cv1.…».
    public static func seal(secret: String, uid: String, plain: Data) throws -> String {
        try sealFixed(secret: secret, uid: uid, plain: plain, iterations: iterations,
                      salt: randomBytes(saltLength), nonce: randomBytes(nonceLength))
    }

    /// Igual que [seal], con sal, nonce y costo dados. Solo para las pruebas (rehacer un vector byte a byte).
    static func sealFixed(secret: String, uid: String, plain: Data, iterations: Int, salt: Data, nonce: Data) throws -> String {
        let aesKey = try key(secret: secret, salt: salt, iterations: iterations)
        let sealed = try gcmSeal(key: aesKey, nonce: nonce, aad: aad(aadPrefix, uid), plain: plain)
        return "cv1.\(iterations).\(base64url(salt)).\(base64url(nonce)).\(base64url(sealed))"
    }

    /// Abre un bloque «cv1.…». [Failure.unknown] si no es de esta versión o no es un bloque válido;
    /// [Failure.wrong] si el secreto o el bloque no cuadran.
    public static func open(secret: String, uid: String, blob: String) throws -> Data {
        let parts = blob.trimmingCharacters(in: .whitespacesAndNewlines).components(separatedBy: ".")
        guard parts.count == 5, parts[0] == "cv1", let count = Int(parts[1]),
              (minIterations...maxIterations).contains(count) else {
            throw Failure.unknown
        }
        guard let salt = base64urlDecode(parts[2]), let nonce = base64urlDecode(parts[3]),
              let sealed = base64urlDecode(parts[4]),
              salt.count == saltLength, nonce.count == nonceLength, sealed.count >= tagLength else {
            throw Failure.unknown
        }
        let aesKey = try key(secret: secret, salt: salt, iterations: count)
        return try gcmOpen(key: aesKey, nonce: nonce, aad: aad(aadPrefix, uid), sealed: sealed)
    }

    // MARK: - base64url sin relleno

    static func base64url(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    /// Acepta base64url con o sin relleno; cualquier otro carácter (y «+», «/») da nil.
    static func base64urlDecode(_ text: String) -> Data? {
        var body = text
        while body.hasSuffix("=") { body.removeLast() }
        guard text.count - body.count <= 2, body.count % 4 != 1 else { return nil }
        guard body.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }) else { return nil }
        var standard = body
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        standard += String(repeating: "=", count: (4 - standard.count % 4) % 4)
        return Data(base64Encoded: standard)
    }
}
