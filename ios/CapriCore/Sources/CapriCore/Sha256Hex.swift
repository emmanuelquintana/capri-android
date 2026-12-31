import Foundation
#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// SHA-256 en hexadecimal minúsculas. Igual que `sha256()` de VoiceSupport.kt.
public enum Sha256Hex {
    private static let blockSize = 1024 * 1024
    private static let digits: [Character] = Array("0123456789abcdef")

    public static func of(_ data: Data) -> String {
        hex(SHA256.hash(data: data))
    }

    /// Lee el archivo por bloques de 1 MiB para no cargarlo entero en memoria.
    public static func ofFile(_ url: URL) throws -> String {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        var hasher = SHA256()
        while let chunk = try handle.read(upToCount: blockSize), !chunk.isEmpty {
            hasher.update(data: chunk)
        }
        return hex(hasher.finalize())
    }

    /// 64 caracteres hexadecimales minúsculas.
    static func isWellFormed(_ value: String) -> Bool {
        value.count == 64 && value.allSatisfy { ("0"..."9").contains($0) || ("a"..."f").contains($0) }
    }

    private static func hex<D: Sequence>(_ digest: D) -> String where D.Element == UInt8 {
        var out = ""
        for byte in digest {
            out.append(digits[Int(byte >> 4)])
            out.append(digits[Int(byte & 0x0F)])
        }
        return out
    }
}
