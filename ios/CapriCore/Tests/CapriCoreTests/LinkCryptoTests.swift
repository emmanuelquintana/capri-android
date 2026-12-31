import XCTest
@testable import CapriCore

/// El enlace celular ↔ PC en iPhone: los mismos vectores que tools/tests/link-proto.test.mjs (y que link_proto.rs y
/// LinkCrypto.kt). Si uno cambia, los tres se rompen a la vez: así el iPhone abre lo que cifran Android y la PC.
final class LinkCryptoTests: XCTestCase {
    /// HMAC("capri-link/1 pair", 15 bytes en cero).
    private let pairKeyZero = "818cdf0b4f804b3a9536091e3f3b5e3334eb65bc4f5cd6ebda263a644cd4d5c8"
    /// seal(llave = 32 bytes de 7, AAD "send|abc", "hola", nonce = 00 01 … 0b).
    private let sealedVector = "000102030405060708090a0b70ee85111232015564abe9f25c24f48312abe699"
    private let vectorKey = Data(repeating: 7, count: 32)
    private let vectorNonce = Data((0..<12).map { UInt8($0) })

    // MARK: - Llave y código

    func testPairingKeyMatchesVector() {
        let key = LinkCrypto.pairKey(secret: Data(count: 15))
        XCTAssertEqual(LinkCrypto.hex(key), pairKeyZero)
    }

    func testCodeOfZerosIsFifteenZeroBytes() {
        XCTAssertEqual(LinkCrypto.secret(fromCode: String(repeating: "0", count: 24)), Data(count: 15))
    }

    func testCodeOfZsIsFifteenFFBytes() {
        XCTAssertEqual(LinkCrypto.secret(fromCode: String(repeating: "Z", count: 24)), Data(repeating: 255, count: 15))
    }

    func testCodeNormalization() {
        XCTAssertEqual(LinkCrypto.normalizeCode("abcdef-ghjkmn-pqrstv-wxyz23"), "ABCDEFGHJKMNPQRSTVWXYZ23")
        XCTAssertEqual(LinkCrypto.normalizeCode("ABCDEF GHJKMN PQRSTV WXYZ23"), "ABCDEFGHJKMNPQRSTVWXYZ23")
        XCTAssertEqual(LinkCrypto.normalizeCode("CAPRI-000000-000000-000000-000000"), String(repeating: "0", count: 24))
        XCTAssertEqual(LinkCrypto.normalizeCode(String(repeating: "O", count: 24)), String(repeating: "0", count: 24))
        XCTAssertEqual(LinkCrypto.normalizeCode(String(repeating: "I", count: 24)), String(repeating: "1", count: 24))
        XCTAssertNil(LinkCrypto.normalizeCode(String(repeating: "U", count: 24)))
        XCTAssertNil(LinkCrypto.normalizeCode("ABCDEF"))
        XCTAssertNil(LinkCrypto.normalizeCode("ABCDEFGHJKMNPQRSTVWXYZ2 3"))
        XCTAssertNil(LinkCrypto.secret(fromCode: "no es un codigo"))
    }

    func testHelloTagHasThirtyTwoHexDigits() {
        let tag = LinkCrypto.helloTag(key: Data(repeating: 1, count: 32), nonce: "abc")
        XCTAssertEqual(tag.count, 32)
        XCTAssertTrue(tag.allSatisfy { $0.isHexDigit })
    }

    // MARK: - Sellado

    func testSealWithFixedNonceMatchesVector() throws {
        let wire = try LinkCrypto.seal(key: vectorKey, aad: "send|abc", plain: Data("hola".utf8), nonce: vectorNonce)
        XCTAssertEqual(LinkCrypto.hex(wire), sealedVector)
    }

    func testOpensTheVectorAndRejectsOtherRoute() throws {
        let wire = try XCTUnwrap(LinkCrypto.unhex(sealedVector))
        XCTAssertEqual(LinkCrypto.open(key: vectorKey, aad: "send|abc", wire: wire), Data("hola".utf8))
        XCTAssertNil(LinkCrypto.open(key: vectorKey, aad: "send|abd", wire: wire))
        XCTAssertNil(LinkCrypto.open(key: vectorKey, aad: "pull|abc", wire: wire))
    }

    func testRejectsAnotherKey() throws {
        let wire = try XCTUnwrap(LinkCrypto.unhex(sealedVector))
        XCTAssertNil(LinkCrypto.open(key: Data(repeating: 8, count: 32), aad: "send|abc", wire: wire))
    }

    func testAnyChangedByteIsRejected() throws {
        let wire = try XCTUnwrap(LinkCrypto.unhex(sealedVector))
        for index in wire.indices {
            var changed = wire
            changed[index] ^= 0x01
            XCTAssertNil(LinkCrypto.open(key: vectorKey, aad: "send|abc", wire: changed), "byte \(index) cambiado y aceptado")
        }
    }

    func testShortWireIsRejected() {
        XCTAssertNil(LinkCrypto.open(key: vectorKey, aad: "send|abc", wire: Data(count: 27)))
    }

    func testRandomSealRoundTrips() throws {
        let plain = Data("texto con ñ y emoji 📎".utf8)
        let wire = try LinkCrypto.seal(key: vectorKey, aad: "item|x|y", plain: plain)
        XCTAssertEqual(wire.count, 12 + plain.count + 16)
        XCTAssertEqual(LinkCrypto.open(key: vectorKey, aad: "item|x|y", wire: wire), plain)
    }

    // MARK: - Marcos

    func testFrameLayoutIsLengthHeaderData() throws {
        let header: [String: Any] = ["m": "ab12", "k": "text"]
        let headLength = try JSONSerialization.data(withJSONObject: header, options: []).count
        let framed = try LinkCrypto.frame(header: header, data: Data("hola".utf8))
        XCTAssertEqual(Array(framed.prefix(4)), [0, 0, 0, UInt8(headLength)])
        XCTAssertEqual(framed.count, 4 + headLength + 4)
        XCTAssertEqual(Array(framed.suffix(4)), Array("hola".utf8))
    }

    func testUnframeRoundTrips() throws {
        let framed = try LinkCrypto.frame(header: ["i": "item-1", "more": false], data: Data([1, 2, 3]))
        let parts = try XCTUnwrap(LinkCrypto.unframe(framed))
        XCTAssertEqual(parts.header["i"] as? String, "item-1")
        XCTAssertEqual(parts.header["more"] as? Bool, false)
        XCTAssertEqual(parts.data, Data([1, 2, 3]))
    }

    func testUnframeRejectsBadLengths() {
        XCTAssertNil(LinkCrypto.unframe(Data([0, 0])))
        XCTAssertNil(LinkCrypto.unframe(Data([0, 0, 0, 0, 1])))
        XCTAssertNil(LinkCrypto.unframe(Data([0, 0, 0x50, 0])))
        XCTAssertNil(LinkCrypto.unframe(Data([0, 0, 0, 50, 0x7b])))
    }

    // MARK: - Nombres de lo que llega

    func testSafeNameKeepsCleanNames() {
        XCTAssertEqual(LinkCrypto.safeName("foto.jpg"), "foto.jpg")
        XCTAssertEqual(LinkCrypto.safeName("../../etc/passwd"), "passwd")
        XCTAssertEqual(LinkCrypto.safeName("C:\\Users\\x\\doc.pdf"), "doc.pdf")
        XCTAssertEqual(LinkCrypto.safeName("a<b>.txt"), "ab.txt")
        XCTAssertEqual(LinkCrypto.safeName(""), "archivo")
        XCTAssertEqual(LinkCrypto.safeName("..."), "archivo")
    }

    func testSafeNameBlocksWhatCouldRun() {
        XCTAssertEqual(LinkCrypto.safeName("instalar.exe"), "instalar.exe.bloqueado")
        XCTAssertEqual(LinkCrypto.safeName("Foto.EXE"), "Foto.EXE.bloqueado")
        XCTAssertEqual(LinkCrypto.safeName("x.tar.sh"), "x.tar.sh.bloqueado")
        XCTAssertEqual(LinkCrypto.safeName("app.apk"), "app.apk.bloqueado")
    }

    func testSafeNameReservedNames() {
        XCTAssertEqual(LinkCrypto.safeName("CON.txt"), "_CON.txt")
        XCTAssertEqual(LinkCrypto.safeName("lpt1"), "_lpt1")
        XCTAssertEqual(LinkCrypto.safeName("CONSOLA.txt"), "CONSOLA.txt")
    }

    func testSafeNameLimitsLengthKeepingExtension() {
        let long = String(repeating: "a", count: 150) + ".pdf"
        let name = LinkCrypto.safeName(long)
        XCTAssertEqual(name.count, 100)
        XCTAssertTrue(name.hasSuffix(".pdf"))
    }

    func testNumberedNames() {
        XCTAssertEqual(LinkCrypto.numbered("foto.jpg", 2), "foto (2).jpg")
        XCTAssertEqual(LinkCrypto.numbered("a.b.c", 3), "a.b (3).c")
        XCTAssertEqual(LinkCrypto.numbered("nota", 2), "nota (2)")
        XCTAssertEqual(LinkCrypto.numbered("foto.jpg", 1), "foto.jpg")
    }
}
