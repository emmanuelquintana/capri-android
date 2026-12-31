import Foundation
#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// Un fallo del enlace celular ↔ PC. `code` es el mismo código que lanza Link.kt (not-found, bad-code, too-big…):
/// la página lo traduce, y el puente lo responde como `{"error": código}`.
public struct LinkFailure: Error, Equatable, Sendable {
    public let code: String

    public init(code: String) {
        self.code = code
    }
}

/// Enlace celular ↔ PC (1.17): el puerto de LinkCrypto.kt y de link_proto.rs, byte a byte.
/// AES-256-GCM con la ruta y el dispositivo como AAD (nonce(12) ‖ cifrado ‖ tag(16)), HMAC-SHA256 para la llave de
/// vinculación, marcos [u32 BE largo del encabezado][encabezado JSON][datos] y el código de 24 letras en base32 de
/// Crockford. Los vectores están en tools/tests/link-proto.test.mjs y en LinkCryptoTests.swift.
public enum LinkCrypto {
    /// Base32 de Crockford: sin I, L, O ni U.
    public static let alphabet: [Character] = Array("0123456789ABCDEFGHJKMNPQRSTVWXYZ")
    public static let codeLength = 24

    public static func randomBytes(_ count: Int) -> Data {
        Data((0..<count).map { _ in UInt8.random(in: UInt8.min...UInt8.max) })
    }

    public static func hmac(key: Data, message: Data) -> Data {
        Data(HMAC<SHA256>.authenticationCode(for: message, using: SymmetricKey(data: key)))
    }

    /// La llave de vinculación: HMAC-SHA256("capri-link/1 pair", secreto de 15 bytes del código).
    public static func pairKey(secret: Data) -> Data {
        hmac(key: Data("capri-link/1 pair".utf8), message: secret)
    }

    public static func hex(_ data: Data) -> String {
        data.map { String(format: "%02x", $0) }.joined()
    }

    public static func unhex(_ text: String) -> Data? {
        let chars = Array(text.utf8)
        guard chars.count % 2 == 0 else { return nil }
        var out = Data()
        var index = 0
        while index < chars.count {
            guard let byte = UInt8(String(decoding: chars[index...(index + 1)], as: UTF8.self), radix: 16) else { return nil }
            out.append(byte)
            index += 2
        }
        return out
    }

    /// Etiqueta de /hello: los primeros 16 bytes de HMAC(llave, "hello|n"), en hex.
    public static func helloTag(key: Data, nonce: String) -> String {
        hex(hmac(key: key, message: Data("hello|\(nonce)".utf8)).prefix(16))
    }

    /// Sella un mensaje. Sin `nonce` usa 12 bytes al azar; con uno (solo en pruebas) el resultado es determinista.
    public static func seal(key: Data, aad: String, plain: Data, nonce: Data? = nil) throws -> Data {
        let n = nonce ?? randomBytes(12)
        let box = try AES.GCM.seal(plain, using: SymmetricKey(data: key), nonce: AES.GCM.Nonce(data: n), authenticating: Data(aad.utf8))
        guard let wire = box.combined else { throw LinkFailure(code: "bad-answer") }
        return wire
    }

    /// Abre un mensaje sellado. nil si la llave, la ruta (AAD) o un solo byte no coinciden.
    public static func open(key: Data, aad: String, wire: Data) -> Data? {
        let bytes = Data(wire)
        guard bytes.count >= 12 + 16, let box = try? AES.GCM.SealedBox(combined: bytes) else { return nil }
        return try? AES.GCM.open(box, using: SymmetricKey(data: key), authenticating: Data(aad.utf8))
    }

    /// [u32 BE largo][encabezado JSON][datos].
    public static func frame(header: [String: Any], data: Data) throws -> Data {
        let head = try JSONSerialization.data(withJSONObject: header, options: [])
        let n = head.count
        var out = Data([UInt8((n >> 24) & 0xff), UInt8((n >> 16) & 0xff), UInt8((n >> 8) & 0xff), UInt8(n & 0xff)])
        out.append(head)
        out.append(data)
        return out
    }

    /// Lo contrario de `frame`. nil si el largo no cuadra, pasa de 16 KB o el encabezado no es un objeto JSON.
    public static func unframe(_ bytes: Data) -> (header: [String: Any], data: Data)? {
        let all = Data(bytes)
        guard all.count >= 4 else { return nil }
        let n = (Int(all[0]) << 24) | (Int(all[1]) << 16) | (Int(all[2]) << 8) | Int(all[3])
        guard n > 0, n <= 16 * 1024, all.count >= 4 + n else { return nil }
        let head = Data(all[4..<(4 + n)])
        guard let object = (try? JSONSerialization.jsonObject(with: head, options: [])) as? [String: Any] else { return nil }
        return (object, Data(all[(4 + n)...]))
    }

    /// El código que muestra la PC, escrito a mano o pegado, → sus 24 letras canónicas, o nil.
    /// Acepta minúsculas, guiones y espacios entre grupos de seis, el prefijo «CAPRI», y O/I/L por 0/1/1.
    public static func normalizeCode(_ raw: String) -> String? {
        var body = raw.uppercased().trimmingCharacters(in: .whitespacesAndNewlines)
        if body.hasPrefix("CAPRI") {
            body = String(body.dropFirst(5))
            body = body.replacingOccurrences(of: "^[\\s:_-]+", with: "", options: .regularExpression)
            body = body.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        // espacios solo entre grupos de seis: una frase de 24 letras no es un código
        if body.range(of: "\\s", options: .regularExpression) != nil,
           body.range(of: "^(?:\\w{6}[\\s-]){3}\\w{6}$", options: .regularExpression) == nil {
            return nil
        }
        var text = body.replacingOccurrences(of: "[\\s_-]+", with: "", options: .regularExpression)
        text = text.replacingOccurrences(of: "O", with: "0").replacingOccurrences(of: "I", with: "1").replacingOccurrences(of: "L", with: "1")
        guard text.count == codeLength else { return nil }
        for ch in text where !alphabet.contains(ch) { return nil }
        return text
    }

    /// Las 24 letras → sus 15 bytes (el secreto que los dos lados convierten en la llave de vinculación), o nil.
    public static func secret(fromCode code: String) -> Data? {
        guard let canonical = normalizeCode(code) else { return nil }
        var out = Data()
        var acc = 0
        var bits = 0
        for ch in canonical {
            guard let value = alphabet.firstIndex(of: ch) else { return nil }
            acc = (acc << 5) | value
            bits += 5
            if bits >= 8 {
                bits -= 8
                out.append(UInt8((acc >> bits) & 255))
                acc &= (1 << bits) - 1
            }
        }
        return out
    }

    // MARK: - Nombres de lo que llega (las mismas reglas que safeName de link_proto.rs y LinkCrypto.kt)

    private static let risky: Set<String> = [
        "exe", "msi", "msix", "appx", "bat", "cmd", "com", "scr", "pif", "ps1", "psm1", "psd1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "lnk", "url",
        "hta", "jar", "dll", "sys", "reg", "cpl", "msc", "gadget", "apk", "xapk", "aab", "appimage", "sh", "bash", "zsh", "command", "app", "dmg", "pkg",
        "deb", "rpm", "desktop", "run", "bin", "py", "pyw", "rb", "pl", "php", "crx", "workflow", "action", "terminal", "inf", "ws", "chm", "iso", "img",
    ]

    private static let reserved: Set<String> = Set(["CON", "PRN", "AUX", "NUL"] + (1...9).map { "COM\($0)" } + (1...9).map { "LPT\($0)" })

    private static let forbidden: Set<Character> = ["<", ">", ":", "\"", "|", "?", "*", "\u{202E}", "\u{200E}", "\u{200F}"]

    /// Nombre limpio para un archivo que llega: sin rutas, sin caracteres de control ni de Windows, sin nombres
    /// reservados. Si algún trozo de extensión podría ejecutarse, termina en «.bloqueado».
    public static func safeName(_ name: String) -> String {
        let afterSlash = name.components(separatedBy: "/").last ?? ""
        let base = afterSlash.components(separatedBy: "\\").last ?? ""
        let kept = String(base.filter { ch in
            !forbidden.contains(ch) && !ch.unicodeScalars.contains(where: { isISOControl($0) })
        })
        var s = kept.trimmingCharacters(in: .whitespacesAndNewlines)
        s = s.trimmingCharacters(in: CharacterSet(charactersIn: "."))
        s = s.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.isEmpty { s = "archivo" }
        if s.count > 100 {
            var stem = s
            var ext = ""
            if let dot = s.lastIndex(of: "."), dot != s.startIndex, s[dot...].count <= 12 {
                ext = String(s[dot...])
                stem = String(s[..<dot])
            }
            s = String(stem.prefix(100 - ext.count)) + ext
        }
        let head = s.components(separatedBy: ".").first ?? ""
        if reserved.contains(head.uppercased()) { s = "_" + s }
        if s.components(separatedBy: ".").dropFirst().contains(where: { risky.contains($0.lowercased()) }) {
            s += ".bloqueado"
        }
        return s
    }

    /// Lo que Kotlin llama «nombre sin el sufijo» al repetirse: «foto (2).jpg», «a.b (3).c».
    public static func numbered(_ name: String, _ index: Int) -> String {
        guard index > 1 else { return name }
        if let dot = name.lastIndex(of: "."), dot != name.startIndex {
            return String(name[..<dot]) + " (\(index))" + String(name[dot...])
        }
        return name + " (\(index))"
    }

    private static func isISOControl(_ scalar: Unicode.Scalar) -> Bool {
        scalar.value < 0x20 || (0x7F...0x9F).contains(scalar.value)
    }
}
