import XCTest
@testable import CapriCore

final class AnimCatalogTests: XCTestCase {
    /// Ruta al anims.json real del repo. Este archivo está en <repo>/ios/CapriCore/Tests/CapriCoreTests/,
    /// así que subir 4 niveles desde su directorio llega a la raíz del repo.
    private func realAnimsURL() -> URL {
        var url = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        for _ in 0..<4 {
            url = url.deletingLastPathComponent()
        }
        return url.appendingPathComponent("app/src/main/assets/capri/assets/capri/anims/anims.json")
    }

    private func loadRealCatalog() throws -> [String: AnimSpec] {
        let data = try Data(contentsOf: realAnimsURL())
        return try AnimCatalog.decode(data)
    }

    func testDecodesRealAnimsJSON() throws {
        let specs = try loadRealCatalog()
        XCTAssertEqual(specs.count, 72) // (1.17) +4 momentos nuevos de Android
    }

    func testNameIsFilledFromKey() throws {
        let specs = try loadRealCatalog()
        XCTAssertEqual(specs["angry"]?.name, "angry")
        XCTAssertEqual(specs["game-cheer"]?.name, "game-cheer")
    }

    func testAngryValues() throws {
        let angry = try XCTUnwrap(try loadRealCatalog()["angry"])
        XCTAssertEqual(angry.n, 4)
        XCTAssertEqual(angry.w, 140)
        XCTAssertEqual(angry.h, 360)
        XCTAssertEqual(angry.fps, 8)
        XCTAssertTrue(angry.loop)
        XCTAssertEqual(angry.kind, "stand")
    }

    func testEntryWithBodyKeyDecodes() throws {
        // "stretch" trae la clave extra "body", que debe ignorarse.
        let stretch = try XCTUnwrap(try loadRealCatalog()["stretch"])
        XCTAssertEqual(stretch.n, 4)
        XCTAssertEqual(stretch.w, 155)
        XCTAssertEqual(stretch.fps, 4)
        XCTAssertTrue(stretch.loop)
        XCTAssertEqual(stretch.kind, "stand")
    }

    func testFrameRectIsHorizontalStrip() throws {
        let angry = try XCTUnwrap(try loadRealCatalog()["angry"])

        let first = angry.frameRect(index: 0)
        XCTAssertEqual(first.x, 0)
        XCTAssertEqual(first.y, 0)
        XCTAssertEqual(first.w, 140)
        XCTAssertEqual(first.h, 360)

        let third = angry.frameRect(index: 2)
        XCTAssertEqual(third.x, 280)
        XCTAssertEqual(third.y, 0)
        XCTAssertEqual(third.w, 140)
        XCTAssertEqual(third.h, 360)
    }

    func testFrameRectClampsIndexInsideSheet() throws {
        let angry = try XCTUnwrap(try loadRealCatalog()["angry"])
        let last = angry.frameRect(index: 99)
        XCTAssertEqual(last.x, 3 * 140)
        let negative = angry.frameRect(index: -5)
        XCTAssertEqual(negative.x, 0)
    }

    func testInvalidSpecIsRejected() {
        let json = #"{"broken": {"n": 0, "w": 10, "h": 10, "fps": 4, "loop": true, "kind": "stand"}}"#
        XCTAssertThrowsError(try AnimCatalog.decode(Data(json.utf8)))
    }
}
