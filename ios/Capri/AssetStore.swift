import CapriCore
import Foundation
import SpriteKit
import UIKit

/// Ficha de un traje de wardrobe/catalog.json.
struct OutfitEntry: Decodable, Identifiable, Equatable {
    let id: String
    let cat: String
    let since: String
    let n: [String: String]

    /// Nombre en el idioma elegido; si falta, español; si falta, el id.
    func name(for language: String) -> String {
        n[language] ?? n["es"] ?? id
    }
}

private struct OutfitCatalogFile: Decodable {
    let v: Int
    let outfits: [OutfitEntry]
}

enum AssetError: LocalizedError {
    case missing(String)
    case unreadable(String)

    var errorDescription: String? {
        switch self {
        case .missing(let path): return "Falta el recurso \(path)"
        case .unreadable(let path): return "No se pudo leer \(path)"
        }
    }
}

/// Acceso a los recursos compartidos. El bundle incluye todo app/src/main/assets como carpeta «assets»
/// (folder reference); la parte de personaje vive en assets/capri/assets/capri.
/// Nunca copia PNG: lee del bundle y cachea texturas de SpriteKit.
/// No es de MainActor para poder usarse desde pruebas; la app lo usa desde el hilo principal.
final class AssetStore {
    static let shared = AssetStore()

    /// Raíz de todo app/src/main/assets dentro del bundle principal: Bundle.resourceURL/assets.
    static func bundleAssetsRoot() -> URL {
        (Bundle.main.resourceURL ?? Bundle.main.bundleURL)
            .appendingPathComponent("assets", isDirectory: true)
    }

    private let bundle: Bundle
    private var imageCache: [String: SKTexture] = [:]
    private var frameCache: [String: [SKTexture]] = [:]
    private var specCache: [String: AnimSpec]?

    init(bundle: Bundle = .main) {
        self.bundle = bundle
    }

    /// URL de un recurso relativo a la raíz del personaje (assets/capri/assets/capri),
    /// por ejemplo "anims/love.png". Nil si no existe.
    func url(for relativePath: String) -> URL? {
        guard let resources = bundle.resourceURL else { return nil }
        let url = resources
            .appendingPathComponent("assets", isDirectory: true)
            .appendingPathComponent("capri", isDirectory: true)
            .appendingPathComponent("assets", isDirectory: true)
            .appendingPathComponent("capri", isDirectory: true)
            .appendingPathComponent(relativePath)
        return FileManager.default.fileExists(atPath: url.path) ? url : nil
    }

    /// Catálogo de animaciones (anims/anims.json), clave = nombre de la animación.
    func animSpecs() throws -> [String: AnimSpec] {
        if let specCache { return specCache }
        guard let url = url(for: "anims/anims.json") else {
            throw AssetError.missing("anims/anims.json")
        }
        let data = try Data(contentsOf: url)
        let specs = try AnimCatalog.decode(data)
        specCache = specs
        return specs
    }

    /// Trajes de wardrobe/catalog.json.
    func outfits() throws -> [OutfitEntry] {
        guard let url = url(for: "wardrobe/catalog.json") else {
            throw AssetError.missing("wardrobe/catalog.json")
        }
        let file = try JSONDecoder().decode(OutfitCatalogFile.self, from: Data(contentsOf: url))
        return file.outfits
    }

    /// Silueta de un traje: "default" usa capri-full.png; el resto wardrobe/outfit-<id>.png.
    func silhouetteURL(outfit: String) -> URL? {
        if outfit == "default" {
            return url(for: "capri-full.png")
        }
        return url(for: "wardrobe/outfit-\(outfit).png") ?? url(for: "capri-full.png")
    }

    /// Textura de una imagen completa (silueta o sprite), cacheada.
    func imageTexture(relativePath: String) -> SKTexture? {
        if let cached = imageCache[relativePath] { return cached }
        guard let url = url(for: relativePath),
              let image = UIImage(contentsOfFile: url.path) else { return nil }
        let texture = SKTexture(image: image)
        imageCache[relativePath] = texture
        return texture
    }

    /// Cuadros de una animación: tira horizontal de n cuadros de w x h, recortada con rectángulos normalizados.
    func frameTextures(for spec: AnimSpec) throws -> [SKTexture] {
        if let cached = frameCache[spec.name] { return cached }
        let path = "anims/\(spec.name).png"
        guard let sheet = imageTexture(relativePath: path) else {
            throw AssetError.missing(path)
        }
        let full = sheet.size()
        guard full.width > 0, full.height > 0 else {
            throw AssetError.unreadable(path)
        }
        var frames: [SKTexture] = []
        for index in 0..<max(spec.n, 1) {
            let r = spec.frameRect(index: index)
            // SpriteKit tiene el origen abajo-izquierda; el PNG lo tiene arriba-izquierda.
            let normalized = CGRect(
                x: CGFloat(r.x) / full.width,
                y: (full.height - CGFloat(r.y + r.h)) / full.height,
                width: CGFloat(r.w) / full.width,
                height: CGFloat(r.h) / full.height)
            frames.append(SKTexture(rect: normalized, in: sheet))
        }
        frameCache[spec.name] = frames
        return frames
    }
}
