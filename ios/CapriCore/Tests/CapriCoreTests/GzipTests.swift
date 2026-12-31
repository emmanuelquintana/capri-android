import XCTest
@testable import CapriCore

#if canImport(Compression)
/// Pruebas de gzip (Gzip.swift). El vector lo hizo la biblioteca gzip de Python (como un GZIPOutputStream de Android).
final class GzipTests: XCTestCase {
    static let sampleText = "{\"v\":1,\"at\":5,\"chatlog\":[{\"q\":\"hola\",\"a\":\"hola\",\"at\":5}]}"
    static let pythonGzipB64 = "H4sIAAAAAAAC/6tWKlOyMtRRSixRsjLVUUrOSCzJyU9XsoquVipUslLKyM9JVALKIjFBCmtjawF1y8euOQAAAA=="

    private func decodeStandard(_ text: String) -> Data {
        Data(base64Encoded: text)!
    }

    func testDecodesAGzipMadeByPython() throws {
        let plain = try Gzip.decompress(decodeStandard(Self.pythonGzipB64))
        XCTAssertEqual(String(decoding: plain, as: UTF8.self), Self.sampleText)
    }

    func testCrc32CheckValue() {
        XCTAssertEqual(Gzip.crc32(Data("123456789".utf8)), 0xCBF4_3926)
    }

    func testCompressWritesAGzipHeaderAndRoundTrips() throws {
        let text = String(repeating: "Capri guarda tu chat y tu memoria. ", count: 5_000)
        let input = Data(text.utf8)
        let packed = try Gzip.compress(input)
        XCTAssertEqual(Array(packed.prefix(3)), [0x1f, 0x8b, 0x08])
        XCTAssertLessThan(packed.count, input.count)
        XCTAssertEqual(try Gzip.decompress(packed), input)
    }

    func testEmptyInputRoundTrips() throws {
        XCTAssertEqual(try Gzip.decompress(try Gzip.compress(Data())), Data())
    }

    func testBadCrcOrGarbageIsRefused() throws {
        var packed = try Gzip.compress(Data("hola".utf8))
        packed[packed.count - 8] ^= 1
        XCTAssertThrowsError(try Gzip.decompress(packed)) { XCTAssertEqual($0 as? Gzip.Failure, .malformed) }
        XCTAssertThrowsError(try Gzip.decompress(Data("no es gzip, nada de nada".utf8))) { XCTAssertEqual($0 as? Gzip.Failure, .malformed) }
    }
}
#endif
