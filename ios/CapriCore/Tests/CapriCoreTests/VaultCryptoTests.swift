import XCTest
@testable import CapriCore

/// Pruebas del candado cv1 (VaultCrypto). Los vectores son los de docs/vault-vectors.json, copiados aquí como constantes
/// (el test no lee el repo). Mismos casos que VaultCryptoTest.kt de Android.
final class VaultCryptoTests: XCTestCase {
    struct Vector {
        let name: String
        let secretInput: String
        let canonical: String
        let uid: String
        let plainB64: String
        let saltB64: String
        let nonceB64: String
        let iterations: Int
        let blob: String
    }

    static let vectors: [Vector] = [
        Vector(name: "recovery code, lower case and dashes in input", secretInput: "abcd-efgh-ijkl-mnop-qrst-uvwx-yz", canonical: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", uid: "uid-0001", plainB64: "eyJrZXlzIjp7ImFpOm9wZW5haSI6InNrLXRlc3QtMTIzIn19", saltB64: "AAECAwQFBgcICQoLDA0ODw", nonceB64: "ZGVmZ2hpamtsbW5v", iterations: 600000, blob: "cv1.600000.AAECAwQFBgcICQoLDA0ODw.ZGVmZ2hpamtsbW5v.XajIgQqA0IEPtdXFwdb-Uu_O-xYHOeI3pP0sgdK09yk1oCh8yk4MWd9XwjpIuYJuDg8U_A"),
        Vector(name: "passphrase with accents (NFKC)", secretInput: "Contraseña larga ñandú 123", canonical: "Contraseña larga ñandú 123", uid: "uid-0002", plainB64: "eyJrZXlzIjp7ImZpc2giOiJjbGF2ZS3DsS3ml6XmnKwifX0", saltB64: "EBESExQVFhcYGRobHB0eHw", nonceB64: "MjM0NTY3ODk6Ozw9", iterations: 600000, blob: "cv1.600000.EBESExQVFhcYGRobHB0eHw.MjM0NTY3ODk6Ozw9.Rd7fZ6nsC0-plRTiXiK3SGmteqVAiKfpMJsnn29i6ZV3ZvRBzfxCY8THThG6IezsUqnp"),
        Vector(name: "fullwidth passphrase normalises", secretInput: "ｐａｓｓｗｏｒｄ－１２３４５６", canonical: "password-123456", uid: "uid-0003", plainB64: "eyJrZXlzIjp7fX0", saltB64: "BwcHBwcHBwcHBwcHBwcHBw", nonceB64: "CQkJCQkJCQkJCQkJ", iterations: 600000, blob: "cv1.600000.BwcHBwcHBwcHBwcHBwcHBw.CQkJCQkJCQkJCQkJ.5tHKfQM9vufeh2Nf5jTD1yxZkBQq_A0jMAIJ"),
    ]

    /// base64url sin relleno (o con él) a bytes, escrito aparte del código de la app para no usar lo que se prueba.
    private func decode(_ text: String) -> Data {
        var standard = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        standard += String(repeating: "=", count: (4 - standard.count % 4) % 4)
        return Data(base64Encoded: standard)!
    }

    func testVectorsOpenCanonAndRebuildByteForByte() throws {
        for v in Self.vectors {
            XCTAssertEqual(VaultCrypto.canon(v.secretInput), v.canonical, v.name)
            XCTAssertEqual(try VaultCrypto.open(secret: v.secretInput, uid: v.uid, blob: v.blob), decode(v.plainB64), v.name)
            let rebuilt = try VaultCrypto.sealFixed(secret: v.secretInput, uid: v.uid, plain: decode(v.plainB64),
                                                    iterations: v.iterations, salt: decode(v.saltB64), nonce: decode(v.nonceB64))
            XCTAssertEqual(rebuilt, v.blob, v.name)
        }
    }

    func testWrongSecretOrOtherAccountIsRefused() {
        let v = Self.vectors[0]
        XCTAssertThrowsError(try VaultCrypto.open(secret: "ABCDEFGHIJKLMNOPQRSTUVWXYA", uid: v.uid, blob: v.blob)) {
            XCTAssertEqual($0 as? VaultCrypto.Failure, .wrong)
        }
        XCTAssertThrowsError(try VaultCrypto.open(secret: v.secretInput, uid: "uid-0002", blob: v.blob)) {
            XCTAssertEqual($0 as? VaultCrypto.Failure, .wrong)
        }
    }

    func testAnyChangedByteIsRefused() {
        let v = Self.vectors[0]
        let parts = v.blob.components(separatedBy: ".")
        for index in 2...4 {
            let raw = decode(parts[index])
            for position in stride(from: 0, to: raw.count, by: 5) {
                var bad = raw
                bad[position] ^= 1
                var changed = parts
                changed[index] = VaultCrypto.base64url(bad)
                XCTAssertThrowsError(try VaultCrypto.open(secret: v.secretInput, uid: v.uid, blob: changed.joined(separator: "."))) {
                    XCTAssertEqual($0 as? VaultCrypto.Failure, .wrong, "parte \(index), byte \(position)")
                }
            }
        }
        XCTAssertThrowsError(try VaultCrypto.open(secret: v.secretInput, uid: v.uid,
                                                  blob: v.blob.replacingOccurrences(of: "cv1.600000", with: "cv1.600001"))) {
            XCTAssertEqual($0 as? VaultCrypto.Failure, .wrong)
        }
        XCTAssertThrowsError(try VaultCrypto.open(secret: v.secretInput, uid: v.uid, blob: String(v.blob.dropLast(3))))
    }

    func testOtherVersionsJunkAndAbsurdCostAreUnknown() {
        let v = Self.vectors[0]
        let rest = String(v.blob.dropFirst("cv1.".count))
        let blobs = ["", "x", "cv2." + rest, "cv1.10.a.b.c", "cv1.99999999999.a.b.c", v.blob + ".x"]
        for blob in blobs {
            XCTAssertThrowsError(try VaultCrypto.open(secret: v.secretInput, uid: v.uid, blob: blob), blob) {
                XCTAssertEqual($0 as? VaultCrypto.Failure, .unknown, blob)
            }
        }
    }

    func testNewCodeIsTwentySixLettersInGroupsAndCanonKeepsIt() {
        let a = VaultCrypto.newCode()
        let b = VaultCrypto.newCode()
        XCTAssertNotEqual(a, b)
        XCTAssertNotNil(a.range(of: #"^([A-Z2-7]{4}-){6}[A-Z2-7]{2}$"#, options: .regularExpression))
        XCTAssertEqual(VaultCrypto.canon(a).count, 26)
        XCTAssertEqual(VaultCrypto.canon(a), VaultCrypto.canon(a.lowercased().replacingOccurrences(of: "-", with: " ")))
    }

    func testCanonNormalizesSpacesDashesAndFullWidth() {
        XCTAssertEqual(VaultCrypto.canon("  ｐａｓｓｗｏｒｄ－１２３４５６ "), "password-123456")
        XCTAssertEqual(VaultCrypto.canon("abcd efgh ijkl mnop qrst uvwx yz"), "ABCDEFGHIJKLMNOPQRSTUVWXYZ")
        XCTAssertEqual(VaultCrypto.canon(" Contraseña larga ñandú 123 "), "Contraseña larga ñandú 123")
    }

    func testOwnSecretNeedsTenCharacters() {
        XCTAssertTrue(VaultCrypto.acceptable("abcdefghij"))
        XCTAssertFalse(VaultCrypto.acceptable("short"))
    }

    func testTwoSealsOfTheSameTextDiffer() throws {
        let plain = Data("hi".utf8)
        let x = try VaultCrypto.sealFixed(secret: "a long enough secret", uid: "u", plain: plain, iterations: 100_000,
                                          salt: VaultCrypto.randomBytes(16), nonce: VaultCrypto.randomBytes(12))
        let y = try VaultCrypto.sealFixed(secret: "a long enough secret", uid: "u", plain: plain, iterations: 100_000,
                                          salt: VaultCrypto.randomBytes(16), nonce: VaultCrypto.randomBytes(12))
        XCTAssertNotEqual(x, y)
        XCTAssertEqual(try VaultCrypto.open(secret: "a long enough secret", uid: "u", blob: x), plain)
    }
}
