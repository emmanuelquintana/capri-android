import XCTest
@testable import Capri

/// Cobertura del puente web: cada método de bridge-methods.txt (las 107 llamadas
/// CapriNative.invoke de Android) debe tener un handler registrado en CapriBridge.makeDefault().
///
/// Requisito para CapriBridge (no editado aquí): la instancia debe exponer
///   var registeredMethods: Set<String>
/// con los nombres de todos los handlers registrados (p. ej. "app:open").
final class BridgeCoverageTests: XCTestCase {
    /// Lee bridge-methods.txt de los recursos de la prueba: un método por línea.
    private func bridgeMethods() throws -> [String] {
        let url = try XCTUnwrap(
            Bundle(for: BridgeCoverageTests.self).url(forResource: "bridge-methods", withExtension: "txt"),
            "Falta bridge-methods.txt en los recursos de CapriTests")
        let text = try String(contentsOf: url, encoding: .utf8)
        return text.split(whereSeparator: \.isNewline)
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
    }

    func testListHasExpectedSize() throws {
        let methods = try bridgeMethods()
        XCTAssertEqual(methods.count, 107, "bridge-methods.txt cambió de tamaño: revisar la lista")
        XCTAssertEqual(Set(methods).count, methods.count, "métodos duplicados en bridge-methods.txt")
    }

    func testEveryBridgeMethodHasRegisteredHandler() throws {
        let methods = try bridgeMethods()
        let registered = CapriBridge.makeDefault().registeredMethods
        let missing = methods.filter { !registered.contains($0) }.sorted()
        XCTAssertTrue(missing.isEmpty,
                      "Sin handler registrado en CapriBridge.makeDefault(): \(missing.joined(separator: ", "))")
    }

    func testWebRendererAndAndroidPagesAreInBundle() {
        let root = AssetStore.bundleAssetsRoot()
        let required = [
            "capri/src/renderer/index.html",
            "android/host.js",
            "android/closet.html",
            "android/games.html",
        ]
        for relative in required {
            let path = root.appendingPathComponent(relative).path
            XCTAssertTrue(FileManager.default.fileExists(atPath: path),
                          "Falta \(relative) en el bundle (\(root.path))")
        }
    }
}
