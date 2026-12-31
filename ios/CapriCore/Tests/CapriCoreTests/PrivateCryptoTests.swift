import XCTest
@testable import CapriCore

/// Pruebas de la cuenta privada (PrivateCrypto, formato CP1). Vectores de docs/private-vectors.json, copiados como constantes.
/// Mismos casos que PrivateCryptoTest.kt de Android.
final class PrivateCryptoTests: XCTestCase {
    struct Vector {
        let name: String
        let secretInput: String
        let canonical: String
        let uid: String
        let plainB64: String
        let saltB64: String
        let nonceB64: String
        let iterations: Int
        let bytesB64: String
    }

    static let vectors: [Vector] = [
        Vector(name: "recovery code", secretInput: "abcd-efgh-ijkl-mnop-qrst-uvwx-yz", canonical: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", uid: "uid-0001", plainB64: "eyJ2IjoxLCJhdCI6MSwiY29uZmlnIjp7ImxhbmciOiJlcyJ9LCJjaGF0bG9nIjpbeyJxIjoiaG9sYSIsImEiOiJob2xhIn1dfQ", saltB64: "AAECAwQFBgcICQoLDA0ODw", nonceB64: "ZGVmZ2hpamtsbW5v", iterations: 600000, bytesB64: "Q1AxAAknwAABAgMEBQYHCAkKCwwNDg9kZWZnaGlqa2xtbm9dqNXGScLemRXjlpbKlaxU7sH0XVo5qyer5Sicwbv8OWPxd3w8eBHzECyQBRuowRbcZYsO2H5KYiN26_jmVIroHlB5e_sbDtpyOdog-PndhjYBwB5OPPlKZg"),
        Vector(name: "own passphrase with accents", secretInput: "Contraseña larga ñandú 123", canonical: "Contraseña larga ñandú 123", uid: "uid-0002", plainB64: "eyJ2IjoxLCJwdiI6MX0", saltB64: "EBESExQVFhcYGRobHB0eHw", nonceB64: "MjM0NTY3ODk6Ozw9", iterations: 600000, bytesB64: "Q1AxAAknwBAREhMUFRYXGBkaGxwdHh8yMzQ1Njc4OTo7PD1F3sIg6q4FV6LBULEcN1aJeM43YTGo_J874YthtZo"),
    ]

    /// base64url (con o sin relleno) a bytes, escrito aparte del código de la app.
    private func decode(_ text: String) -> Data {
        var standard = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        standard += String(repeating: "=", count: (4 - standard.count % 4) % 4)
        return Data(base64Encoded: standard)!
    }

    func testVectorsOpenAndRebuildByteForByte() throws {
        for v in Self.vectors {
            XCTAssertEqual(VaultCrypto.canon(v.secretInput), v.canonical, v.name)
            XCTAssertEqual(try PrivateCrypto.open(secret: v.secretInput, uid: v.uid, bytes: decode(v.bytesB64)), decode(v.plainB64), v.name)
            let rebuilt = try PrivateCrypto.sealFixed(secret: v.secretInput, uid: v.uid, plain: decode(v.plainB64),
                                                      iterations: v.iterations, salt: decode(v.saltB64), nonce: decode(v.nonceB64))
            XCTAssertEqual(rebuilt, decode(v.bytesB64), v.name)
        }
    }

    func testWrongSecretOrOtherAccountOrChangedByteIsRefused() {
        let v = Self.vectors[0]
        let raw = decode(v.bytesB64)
        XCTAssertThrowsError(try PrivateCrypto.open(secret: "ABCDEFGHIJKLMNOPQRSTUVWXYA", uid: v.uid, bytes: raw)) {
            XCTAssertEqual($0 as? VaultCrypto.Failure, .wrong)
        }
        XCTAssertThrowsError(try PrivateCrypto.open(secret: v.secretInput, uid: "uid-0002", bytes: raw)) {
            XCTAssertEqual($0 as? VaultCrypto.Failure, .wrong)
        }
        for position in stride(from: 7, to: raw.count, by: 7) {
            var bad = raw
            bad[position] ^= 1
            XCTAssertThrowsError(try PrivateCrypto.open(secret: v.secretInput, uid: v.uid, bytes: bad), "byte \(position)") {
                XCTAssertEqual($0 as? VaultCrypto.Failure, .wrong)
            }
        }
        XCTAssertThrowsError(try PrivateCrypto.open(secret: v.secretInput, uid: v.uid, bytes: raw.dropLast(1))) {
            XCTAssertEqual($0 as? VaultCrypto.Failure, .wrong)
        }
    }

    func testOtherVersionsAndJunkAreUnknownNeverWrongSecret() {
        let raw = decode(Self.vectors[0].bytesB64)
        var version = raw
        version[2] = 0x32 // "CP2"
        var cost = raw
        cost[3] = 0x7f // costo fuera de los límites
        let junk: [Data] = [Data(), Data("hola".utf8), version, cost]
        for bad in junk {
            XCTAssertThrowsError(try PrivateCrypto.open(secret: Self.vectors[0].secretInput, uid: "uid-0001", bytes: bad)) {
                XCTAssertEqual($0 as? VaultCrypto.Failure, .unknown)
            }
        }
        XCTAssertTrue(PrivateCrypto.looks(raw))
        XCTAssertFalse(PrivateCrypto.looks(Data("x".utf8)))
    }

    func testRoundTripWithFreshRandomnessOpens() throws {
        let plain = Data("{\"v\":1}".utf8)
        let a = try PrivateCrypto.sealFixed(secret: "a secret long enough", uid: "u", plain: plain, iterations: 100_000,
                                            salt: VaultCrypto.randomBytes(16), nonce: VaultCrypto.randomBytes(12))
        let b = try PrivateCrypto.sealFixed(secret: "a secret long enough", uid: "u", plain: plain, iterations: 100_000,
                                            salt: VaultCrypto.randomBytes(16), nonce: VaultCrypto.randomBytes(12))
        XCTAssertNotEqual(a, b)
        XCTAssertEqual(try PrivateCrypto.open(secret: "a secret long enough", uid: "u", bytes: a), plain)
    }
}
