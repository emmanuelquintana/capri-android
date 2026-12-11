import CryptoKit
import Foundation
import ImageIO

/// Skins de la comunidad (Skins.kt): la imagen se baja solo cuando el usuario la añade. Se comprueba (https del sitio o
/// su R2, tamaño, SHA-256 y PNG de 240×420) y se guarda en Application Support/capri/skins con su índice (index.json).
enum SkinStore {
    static let site = "https://capri-web-sdkn.vercel.app"
    private static let host = "capri-web-sdkn.vercel.app"
    private static let maxBytes = 3 * 1024 * 1024
    private static let lock = NSLock()

    /// Carpeta de las skins (creada si falta).
    static var directory: URL {
        let dir = BridgeStorage.directory.appendingPathComponent("skins", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private static var indexURL: URL {
        directory.appendingPathComponent("index.json")
    }

    /// Las skins de este teléfono, con sus créditos: [{id, name, author, authorUrl, method, added, desc, own2, sha256}].
    static func list() -> [[String: Any]] {
        lock.lock()
        defer { lock.unlock() }
        return readIndex()
    }

    /// Lo mismo como texto JSON (lo que lee la página).
    static func listJSON() -> String {
        JSONText.make(list())
    }

    /// Un id propio de esta instalación para los corazones (no el del teléfono), como Skins.device.
    static func device() -> String {
        let defaults = UserDefaults.standard
        if let saved = defaults.string(forKey: "skinsId") {
            return saved
        }
        let id = UUID().uuidString
        defaults.set(id, forKey: "skinsId")
        return id
    }

    /// Baja una skin que la tienda listó y la guarda. Devuelve nil si quedó, o el motivo (mismas palabras que Skins.add).
    static func add(_ meta: [String: Any]) async -> String? {
        let id = meta["id"] as? String ?? ""
        guard isValidID(id) else { return "id" }
        guard let image = meta["image"] as? String, let url = URL(string: image) else { return "url" }
        guard url.scheme == "https", let imageHost = url.host, imageHost == host || imageHost.hasSuffix(".r2.dev") else {
            return "url"
        }
        let want = (meta["sha256"] as? String ?? "").lowercased()
        let size = (meta["bytes"] as? NSNumber)?.intValue ?? 0
        guard want.count == 64, size > 0, size <= maxBytes else { return "meta" }

        let result: (Data, URLResponse)
        do {
            result = try await URLSession.shared.data(from: url)
        } catch {
            return "net"
        }
        guard (result.1 as? HTTPURLResponse)?.statusCode == 200 else { return "http" }
        let bytes = result.0
        guard bytes.count == size, bytes.count <= maxBytes else { return "size" }
        let got = SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
        guard got == want else { return "sha" }
        guard let dims = pngSize(bytes), dims.0 == 240, dims.1 == 420 else { return "png" }

        lock.lock()
        defer { lock.unlock() }
        do {
            try bytes.write(to: directory.appendingPathComponent("\(id).png"), options: .atomic)
        } catch {
            return "disk"
        }
        var entry: [String: Any] = [:]
        for key in ["id", "name", "author", "authorUrl", "method", "added", "desc", "own2", "sha256"] {
            if let value = meta[key], !(value is NSNull) {
                entry[key] = value
            }
        }
        var next = readIndex().filter { ($0["id"] as? String) != id }
        next.append(entry)
        writeIndex(next)
        return nil
    }

    /// Quita una skin de este teléfono (su imagen y su fila del índice).
    static func drop(_ id: String) {
        guard isValidID(id) else { return }
        lock.lock()
        defer { lock.unlock() }
        try? FileManager.default.removeItem(at: directory.appendingPathComponent("\(id).png"))
        writeIndex(readIndex().filter { ($0["id"] as? String) != id })
    }

    /// Vuelve a bajar cada skin guardada (mismas comprobaciones). Devuelve cuántas se renovaron.
    static func refreshAll() async -> Int {
        let ids = Set(list().compactMap { $0["id"] as? String })
        guard !ids.isEmpty, let all = await fetchStore() else { return 0 }
        var renewed = 0
        for meta in all where ids.contains(meta["id"] as? String ?? "") {
            if await add(meta) == nil {
                renewed += 1
            }
        }
        return renewed
    }

    /// La lista de la tienda (/api/skins), o nil si no se pudo leer.
    static func fetchStore() async -> [[String: Any]]? {
        guard let url = URL(string: "\(site)/api/skins?sort=new&lang=en") else { return nil }
        guard let result = try? await URLSession.shared.data(from: url) else { return nil }
        let json = (try? JSONSerialization.jsonObject(with: result.0)) as? [String: Any]
        return json?["skins"] as? [[String: Any]]
    }

    /// El archivo que la capa web pide en /skins/<nombre>: index.json, fx.json (FxStore) o <id>.png, nunca otra cosa.
    static func servedFile(_ name: String) -> URL? {
        if name == "fx.json" {
            return FxStore.servedFile(name)
        }
        if name == "index.json" {
            return FileManager.default.fileExists(atPath: indexURL.path) ? indexURL : nil
        }
        guard name.hasSuffix(".png") else { return nil }
        let id = String(name.dropLast(4))
        guard isValidID(id) else { return nil }
        let file = directory.appendingPathComponent(name)
        return FileManager.default.fileExists(atPath: file.path) ? file : nil
    }

    // MARK: - Privado (llamar con `lock` tomado cuando escribe)

    private static func isValidID(_ id: String) -> Bool {
        id.range(of: "^[a-z0-9][a-z0-9-]{1,40}$", options: .regularExpression) != nil
    }

    private static func readIndex() -> [[String: Any]] {
        guard let data = try? Data(contentsOf: indexURL),
              let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
            return []
        }
        return list
    }

    private static func writeIndex(_ list: [[String: Any]]) {
        guard let data = try? JSONSerialization.data(withJSONObject: list, options: []) else { return }
        try? data.write(to: indexURL, options: .atomic)
    }

    private static func pngSize(_ data: Data) -> (Int, Int)? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let type = CGImageSourceGetType(source) as String?,
              type == "public.png",
              let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              let width = props[kCGImagePropertyPixelWidth] as? Int,
              let height = props[kCGImagePropertyPixelHeight] as? Int else {
            return nil
        }
        return (width, height)
    }
}
