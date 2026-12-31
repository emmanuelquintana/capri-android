import XCTest
import ZIPFoundation
@testable import CapriCore

final class VoicePackManagerTests: XCTestCase {
    private var base: URL!
    private var root: URL!

    override func setUpWithError() throws {
        base = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        root = base.appendingPathComponent("voices", isDirectory: true)
        try FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: base)
    }

    /// Crea un zip real con el pack falso. `extra` añade entradas (ruta, contenido) al final.
    private func makeZip(extra: [(path: String, content: Data)] = []) throws -> URL {
        let source = base.appendingPathComponent("source", isDirectory: true)
        try PackFixture.writeFolder(at: source)

        let zipURL = base.appendingPathComponent("pack.zip")
        let archive = try Archive(url: zipURL, accessMode: .create)
        try archive.addEntry(with: "manifest.json", fileURL: source.appendingPathComponent("manifest.json"))
        try archive.addEntry(with: PackFixture.asset, fileURL: source.appendingPathComponent(PackFixture.asset))

        for item in extra {
            let file = base.appendingPathComponent("extra-\(UUID().uuidString)")
            try item.content.write(to: file)
            try archive.addEntry(with: item.path, fileURL: file)
        }
        return zipURL
    }

    private func sha(of url: URL) throws -> String {
        try Sha256Hex.ofFile(url)
    }

    func testInstallsValidPack() throws {
        let zip = try makeZip()
        let manager = VoicePackManager(root: root)

        let library = try manager.install(archive: zip, expectedSha256: try sha(of: zip))

        XCTAssertEqual(library.id, PackFixture.packId)
        XCTAssertEqual(library.clips.count, 1)
        XCTAssertEqual(manager.installedPacks(), [PackFixture.packId])
        let audio = root
            .appendingPathComponent(PackFixture.packId, isDirectory: true)
            .appendingPathComponent(PackFixture.asset)
        XCTAssertTrue(FileManager.default.fileExists(atPath: audio.path))
        // Sin carpetas temporales de instalación sobrantes.
        let entries = try FileManager.default.contentsOfDirectory(atPath: root.path)
        XCTAssertEqual(entries, [PackFixture.packId])
    }

    func testWrongArchiveShaIsRejected() throws {
        let zip = try makeZip()
        let manager = VoicePackManager(root: root)

        XCTAssertThrowsError(try manager.install(archive: zip, expectedSha256: String(repeating: "0", count: 64))) { error in
            guard case VoiceError.checksumMismatch = error else {
                return XCTFail("Se esperaba checksumMismatch, llegó \(error)")
            }
        }
        XCTAssertEqual(manager.installedPacks(), [])
    }

    func testPathTraversalEntryIsRejected() throws {
        let evilContent = Data("no debo existir fuera del pack".utf8)
        let zip = try makeZip(extra: [(path: "../evil", content: evilContent)])
        let manager = VoicePackManager(root: root)

        XCTAssertThrowsError(try manager.install(archive: zip, expectedSha256: try sha(of: zip))) { error in
            XCTAssertEqual(error as? VoiceError, .unsafeEntry("../evil"))
        }
        // Nada se instala y nada se escribe fuera de la carpeta de voces.
        XCTAssertEqual(manager.installedPacks(), [])
        XCTAssertFalse(FileManager.default.fileExists(atPath: base.appendingPathComponent("evil").path))
    }

    func testUninstallRemovesPack() throws {
        let zip = try makeZip()
        let manager = VoicePackManager(root: root)
        _ = try manager.install(archive: zip, expectedSha256: try sha(of: zip))

        try manager.uninstall(id: PackFixture.packId)
        XCTAssertEqual(manager.installedPacks(), [])
        XCTAssertThrowsError(try manager.uninstall(id: PackFixture.packId))
    }
}
