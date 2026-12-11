import XCTest
@testable import Capri

/// Efectos de la comunidad (FxStore): las mismas validaciones que Skins.fxAdd en Android.
/// Las pruebas que guardan algo lo quitan al terminar (el almacén es el de la app de la prueba).
final class FxStoreTests: XCTestCase {
    private let id = "fx-prueba-lluvia"

    private func entry(id: String? = nil, name: Any = "Lluvia rosa", spec: [String: Any]? = nil) -> [String: Any] {
        [
            "id": id ?? self.id,
            "name": name,
            "author": "Ana",
            "authorUrl": "https://example.com/ana",
            "added": "2026-12-10T10:00:00Z",
            "sha256": String(repeating: "a", count: 64),
            "spec": spec ?? ["shape": "heart", "colors": ["#ff6fa3"], "count": 20],
        ]
    }

    private func stored() -> [String: Any]? {
        FxStore.list().first { ($0["id"] as? String) == id }
    }

    override func setUp() {
        super.setUp()
        FxStore.drop(id)
    }

    override func tearDown() {
        FxStore.drop(id)
        super.tearDown()
    }

    func testRejectsBadIDs() {
        XCTAssertEqual(FxStore.add(entry(id: "lluvia")), "id")
        XCTAssertEqual(FxStore.add(entry(id: "fx-a")), "id")
        XCTAssertEqual(FxStore.add(entry(id: "fx-Lluvia")), "id")
        XCTAssertEqual(FxStore.add(entry(id: "fx-lluvia\n")), "id")
    }

    func testRejectsSpecWithoutShapeColorsOrCount() {
        XCTAssertEqual(FxStore.add(entry(spec: ["shape": "heart", "colors": ["#ff6fa3"]])), "spec")
        XCTAssertEqual(FxStore.add(entry(spec: ["colors": ["#ff6fa3"], "count": 20])), "spec")
        XCTAssertEqual(FxStore.add({ var e = entry(); e.removeValue(forKey: "spec"); return e }()), "spec")
    }

    func testRejectsSpecOver600Bytes() {
        let big: [String: Any] = ["shape": "heart", "colors": ["#ff6fa3"], "count": 20, "desc": String(repeating: "x", count: 700)]
        XCTAssertEqual(FxStore.add(entry(spec: big)), "big")
    }

    func testRejectsEmptyName() {
        XCTAssertEqual(FxStore.add(entry(name: "")), "name")
        XCTAssertEqual(FxStore.add(entry(name: "   ")), "name")
        XCTAssertNil(stored())
    }

    func testCutsNameToSixtyCharacters() {
        XCTAssertNil(FxStore.add(entry(name: String(repeating: "n", count: 80))))
        XCTAssertEqual((stored()?["name"] as? String)?.count, 60)
    }

    func testKeepsOnlyHTTPSAuthorUrl() {
        var http = entry()
        http["authorUrl"] = "http://example.com/ana"
        XCTAssertNil(FxStore.add(http))
        XCTAssertNil(stored()?["authorUrl"])
    }

    func testAddListAndDrop() {
        XCTAssertNil(FxStore.add(entry()))
        XCTAssertNotNil(stored())
        XCTAssertEqual(stored()?["authorUrl"] as? String, "https://example.com/ana")
        XCTAssertEqual(stored()?["sha256"] as? String, String(repeating: "a", count: 64))
        XCTAssertTrue(FxStore.listJSON().contains(id))

        // añadir otra vez reemplaza la fila, no la duplica
        XCTAssertNil(FxStore.add(entry()))
        XCTAssertEqual(FxStore.list().filter { ($0["id"] as? String) == id }.count, 1)

        FxStore.drop(id)
        XCTAssertNil(stored())
    }

    func testServesOnlyFxJSON() {
        XCTAssertNil(FxStore.servedFile("index.json"))
        XCTAssertNil(FxStore.servedFile("../fx.json"))
        XCTAssertNil(FxStore.servedFile("fx-lluvia.png"))
    }

    func testAcceptsV2AndRejectsBadLayers() {
        let layer: [String: Any] = ["type": "particles", "shape": "circle", "colors": ["#ffffff"]]
        XCTAssertNil(FxStore.add(entry(id: "fx-v2-ok", spec: ["v": 2, "layers": [layer]])))
        XCTAssertEqual(FxStore.add(entry(spec: ["v": 2, "layers": []])), "spec")
        XCTAssertEqual(FxStore.add(entry(spec: ["v": 2, "layers": Array(repeating: layer, count: 7)])), "spec")
        XCTAssertEqual(FxStore.add(entry(spec: ["v": 3, "layers": [layer]])), "spec")
        FxStore.drop("fx-v2-ok")
    }
}
