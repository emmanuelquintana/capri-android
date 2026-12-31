import XCTest
@testable import CapriCore

/// Pack falso mínimo: un manifest válido y un clip con su SHA-256 real.
/// Lo usan también VoicePackManagerTests.
enum PackFixture {
    static let packId = "capri-clips-es-MX-production"
    static let asset = "es-MX/greeting/greeting.happy.opus"
    static let clipData = Data("OggS-clip-falso-de-prueba".utf8)

    /// Escribe `manifest.json` y el audio dentro de `dir`. `sha` sustituye el SHA-256 del manifest si se indica.
    static func writeFolder(at dir: URL, sha: String? = nil) throws {
        let fm = FileManager.default
        let assetURL = dir.appendingPathComponent(asset)
        try fm.createDirectory(at: assetURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try clipData.write(to: assetURL)

        let clip: [String: Any] = [
            "id": "greeting.happy",
            "eventId": "greeting",
            "language": "es-MX",
            "emotion": "happy",
            "animationHint": "wave",
            "durationMs": 1200,
            "asset": asset,
            "bytes": clipData.count,
            "sha256": sha ?? Sha256Hex.of(clipData),
            "text": "Hola",
            "eventType": "greeting",
            "status": "approved",
        ]
        let manifest: [String: Any] = [
            "schemaVersion": 1,
            "id": packId,
            "language": "es-MX",
            "scope": "production",
            "version": "9.2.0",
            "clips": [clip],
        ]
        let json = try JSONSerialization.data(withJSONObject: manifest, options: [.sortedKeys])
        try json.write(to: dir.appendingPathComponent("manifest.json"))
    }
}

final class VoiceLibraryTests: XCTestCase {
    private var dir: URL!

    override func setUpWithError() throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: dir)
    }

    func testLoadsValidPackAndVerifies() throws {
        try PackFixture.writeFolder(at: dir)

        let library = try VoiceClipLibrary(directory: dir)
        XCTAssertEqual(library.id, PackFixture.packId)
        XCTAssertEqual(library.language, "es-MX")
        XCTAssertEqual(library.scope, "production")
        XCTAssertEqual(library.version, "9.2.0")
        XCTAssertEqual(library.clips.count, 1)
        XCTAssertEqual(library.variants(eventId: "greeting").count, 1)
        XCTAssertEqual(library.variants(eventId: "bye").count, 0)

        XCTAssertNoThrow(try library.verify())
        let url = try library.assetURL(library.clips[0])
        XCTAssertEqual(try Data(contentsOf: url), PackFixture.clipData)
    }

    /// Los paquetes 9.13.0 traen 1141 y 1143 frases: el lector las aceptaba solo hasta 900.
    func testLoadsPackWithMoreThan900Phrases() throws {
        let clips: [[String: Any]] = (0..<1200).map { i in
            ["id": "e\(i).happy", "eventId": "e\(i)", "language": "es-MX", "emotion": "happy", "animationHint": "wave",
             "durationMs": 1000, "asset": "es-MX/greeting/e\(i).happy.opus", "bytes": 100,
             "sha256": String(format: "%064x", i + 1), "text": "Hola", "eventType": "greeting", "status": "approved"]
        }
        let manifest: [String: Any] = ["schemaVersion": 1, "id": PackFixture.packId, "language": "es-MX",
                                       "scope": "production", "version": "9.13.0", "clips": clips]
        try JSONSerialization.data(withJSONObject: manifest).write(to: dir.appendingPathComponent("manifest.json"))
        let library = try VoiceClipLibrary(directory: dir)
        XCTAssertEqual(library.clips.count, 1200)
    }

    func testAlteredManifestShaFails() throws {
        try PackFixture.writeFolder(at: dir, sha: String(repeating: "0", count: 64))

        let library = try VoiceClipLibrary(directory: dir)
        XCTAssertThrowsError(try library.verify()) { error in
            guard case VoiceError.checksumMismatch = error else {
                return XCTFail("Se esperaba checksumMismatch, llegó \(error)")
            }
        }
    }

    func testAlteredAudioFileFails() throws {
        try PackFixture.writeFolder(at: dir)
        // Mismo tamaño, contenido distinto.
        let audio = dir.appendingPathComponent(PackFixture.asset)
        try Data(repeating: 0x41, count: PackFixture.clipData.count).write(to: audio)

        let library = try VoiceClipLibrary(directory: dir)
        XCTAssertThrowsError(try library.assetURL(library.clips[0])) { error in
            guard case VoiceError.checksumMismatch = error else {
                return XCTFail("Se esperaba checksumMismatch, llegó \(error)")
            }
        }
    }

    func testInvalidSchemaVersionIsRejected() throws {
        try PackFixture.writeFolder(at: dir)
        let manifestURL = dir.appendingPathComponent("manifest.json")
        let text = try String(contentsOf: manifestURL, encoding: .utf8)
        let changed = text.replacingOccurrences(of: "\"schemaVersion\":1", with: "\"schemaVersion\":2")
        try changed.write(to: manifestURL, atomically: true, encoding: .utf8)

        XCTAssertThrowsError(try VoiceClipLibrary(directory: dir))
    }
}
