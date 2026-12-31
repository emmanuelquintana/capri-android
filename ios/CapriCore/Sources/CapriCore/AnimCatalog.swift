import Foundation

/// Una animación de `anims.json`: tira horizontal de `n` cuadros de `w`×`h` píxeles.
public struct AnimSpec: Codable, Equatable, Sendable {
    public let name: String
    public let n: Int
    public let w: Int
    public let h: Int
    public let fps: Double
    public let loop: Bool
    public let kind: String

    public init(name: String, n: Int, w: Int, h: Int, fps: Double, loop: Bool, kind: String) {
        self.name = name
        self.n = n
        self.w = w
        self.h = h
        self.fps = fps
        self.loop = loop
        self.kind = kind
    }

    /// Rectángulo del cuadro `index` en la tira horizontal (x = index*w, y = 0).
    /// El índice se acota a 0..<n para no leer fuera de la hoja.
    public func frameRect(index: Int) -> (x: Int, y: Int, w: Int, h: Int) {
        let clamped = min(max(index, 0), max(n - 1, 0))
        return (x: clamped * w, y: 0, w: w, h: h)
    }
}

public enum AnimCatalogError: Error, Equatable {
    case invalidSpec(String)
}

public enum AnimCatalog {
    /// Forma de cada entrada en el JSON. La clave del diccionario es el nombre.
    /// Las claves que no conocemos (p. ej. `body`) se ignoran.
    private struct RawSpec: Decodable {
        let n: Int
        let w: Int
        let h: Int
        let fps: Double
        let loop: Bool
        let kind: String
    }

    /// Lee `anims.json` (clave = nombre de la animación).
    public static func decode(_ data: Data) throws -> [String: AnimSpec] {
        let raw = try JSONDecoder().decode([String: RawSpec].self, from: data)
        var result: [String: AnimSpec] = [:]
        for (name, spec) in raw {
            guard spec.n >= 1, spec.w >= 1, spec.h >= 1, spec.fps > 0 else {
                throw AnimCatalogError.invalidSpec(name)
            }
            result[name] = AnimSpec(
                name: name,
                n: spec.n,
                w: spec.w,
                h: spec.h,
                fps: spec.fps,
                loop: spec.loop,
                kind: spec.kind
            )
        }
        return result
    }
}
