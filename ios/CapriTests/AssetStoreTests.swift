import CapriCore
import UIKit
import XCTest
@testable import Capri

final class AssetStoreTests: XCTestCase {
    /// El bundle trae todo app/src/main/assets como «assets»; la raíz del personaje está dentro.
    func testBundleAssetsRootContainsCharacterRoot() {
        let root = AssetStore.bundleAssetsRoot()
        XCTAssertEqual(root.lastPathComponent, "assets")
        let anims = root.appendingPathComponent("capri/assets/capri/anims/anims.json").path
        XCTAssertTrue(FileManager.default.fileExists(atPath: anims), "Falta \(anims) en el bundle")
    }

    /// Las rutas del personaje (url(for:)) resuelven dentro de assets/capri/assets/capri.
    func testUrlForResolvesUnderCharacterRoot() throws {
        let store = AssetStore(bundle: .main)
        let url = try XCTUnwrap(store.url(for: "anims/anims.json"))
        XCTAssertTrue(url.path.hasSuffix("/assets/capri/assets/capri/anims/anims.json"), url.path)
        XCTAssertTrue(url.path.hasPrefix(AssetStore.bundleAssetsRoot().path), url.path)
    }

    func testAnimCatalogIsReadableFromBundle() throws {
        let store = AssetStore(bundle: .main)
        let specs = try store.animSpecs()
        XCTAssertFalse(specs.isEmpty)
    }

    /// Cada animación tiene su hoja en assets/capri/assets/capri/anims y su ancho es n * w.
    func testEveryAnimationHasSheetWithExpectedWidth() throws {
        let store = AssetStore(bundle: .main)
        let specs = try store.animSpecs()
        for (name, spec) in specs.sorted(by: { $0.key < $1.key }) {
            let url = try XCTUnwrap(store.url(for: "anims/\(name).png"),
                                    "Falta anims/\(name).png en el bundle")
            let image = try XCTUnwrap(UIImage(contentsOfFile: url.path)?.cgImage,
                                      "No se pudo leer \(name).png")
            XCTAssertEqual(image.width, spec.n * spec.w, "Ancho de la hoja de \(name)")
            XCTAssertEqual(image.height, spec.h, "Alto de la hoja de \(name)")
        }
    }

    func testFrameRectsStayInsideSheet() throws {
        let store = AssetStore(bundle: .main)
        let specs = try store.animSpecs()
        for (name, spec) in specs {
            let url = try XCTUnwrap(store.url(for: "anims/\(name).png"))
            let image = try XCTUnwrap(UIImage(contentsOfFile: url.path)?.cgImage)
            for index in 0..<spec.n {
                let r = spec.frameRect(index: index)
                XCTAssertLessThanOrEqual(r.x + r.w, image.width, "Cuadro \(index) de \(name) se sale por la derecha")
                XCTAssertLessThanOrEqual(r.y + r.h, image.height, "Cuadro \(index) de \(name) se sale por abajo")
            }
        }
    }

    func testEveryOutfitHasASilhouette() throws {
        let store = AssetStore(bundle: .main)
        let outfits = try store.outfits()
        XCTAssertFalse(outfits.isEmpty)
        for outfit in outfits {
            let url = try XCTUnwrap(store.silhouetteURL(outfit: outfit.id), "Sin silueta para \(outfit.id)")
            XCTAssertTrue(FileManager.default.fileExists(atPath: url.path), "No existe \(url.lastPathComponent)")
        }
    }
}
