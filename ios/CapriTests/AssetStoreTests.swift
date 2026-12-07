import CapriCore
import UIKit
import XCTest
@testable import Capri

final class AssetStoreTests: XCTestCase {
    func testAnimCatalogIsReadableFromBundle() throws {
        let store = AssetStore(bundle: .main)
        let specs = try store.animSpecs()
        XCTAssertFalse(specs.isEmpty)
    }

    /// Cada animación tiene su hoja en capri/anims y su ancho es n * w.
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
