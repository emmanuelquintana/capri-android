import Foundation

/// Efectos de la comunidad (1.15.0, Skins.kt fxList/fxAdd/fxDrop/fxRestore): solo la receta, sin imagen. Viven en
/// fx.json, en la carpeta de las skins (Application Support/capri/skins), y la página los lee como /skins/fx.json.
/// Las validaciones son las de Skins.fxAdd; la receta completa (rangos, colores) la corta la página (fx-community.js).
enum FxStore {
    private static let maxCount = 100
    private static let specMax = 600
    private static let lock = NSLock()

    private static var fileURL: URL {
        let fm = FileManager.default
        var dir = SkinStore.directory
        if (try? fm.createDirectory(at: dir, withIntermediateDirectories: true)) == nil {
            // Sin Application Support (p. ej. un host de pruebas sin sandbox completo): carpeta temporal.
            dir = fm.temporaryDirectory.appendingPathComponent("capri-fx", isDirectory: true)
        }
        return dir.appendingPathComponent("fx.json")
    }

    /// Los efectos de este teléfono: [{id, name, author, authorUrl, added, desc, spec, sha256}].
    static func list() -> [[String: Any]] {
        lock.lock()
        defer { lock.unlock() }
        return readList()
    }

    /// Lo mismo como texto JSON (lo que lee la tienda con bridge.fxList()).
    static func listJSON() -> String {
        JSONText.make(list())
    }

    /// Guarda un efecto que la tienda listó (no hay nada que bajar: la receta ya viene en la entrada).
    /// Devuelve nil si quedó, o el motivo (mismas palabras que Skins.fxAdd).
    static func add(_ meta: [String: Any]) -> String? {
        let id = meta["id"] as? String ?? ""
        guard isValidID(id) else { return "id" }
        guard let spec = meta["spec"] as? [String: Any] else { return "spec" }
        guard spec["shape"] != nil, spec["colors"] != nil, spec["count"] != nil else { return "spec" }
        guard JSONSerialization.isValidJSONObject(spec),
              let specData = try? JSONSerialization.data(withJSONObject: spec, options: [.sortedKeys]),
              specData.count <= specMax
        else { return "big" }
        guard let rawName = short(meta["name"]) else { return "name" }
        if let text = rawName as? String, text.isEmpty { return "name" }
        let name: Any = plain(rawName)
        let author: Any = plain(short(meta["author"]))

        var keep: [String: Any] = [
            "id": id,
            "name": name,
            "author": author,
            "spec": spec,
            "sha256": String(((meta["sha256"] as? String) ?? "").lowercased().prefix(64)),
        ]
        if let desc = short(meta["desc"], 300) {
            keep["desc"] = desc
        }
        if let url = meta["authorUrl"] as? String, url.hasPrefix("https://"), url.count <= 200 {
            keep["authorUrl"] = url
        }
        let added = String(((meta["added"] as? String) ?? "").prefix(40))
        if !added.isEmpty {
            keep["added"] = added
        }

        lock.lock()
        defer { lock.unlock() }
        var next = readList().filter { ($0["id"] as? String) != id }
        guard next.count < maxCount else { return "max" }
        next.append(keep)
        guard writeList(next) else { return "disk " + lastWriteError }
        return nil
    }

    /// Quita un efecto de este teléfono (si lo llevaba puesto, ya no sale nada).
    static func drop(_ id: String) {
        guard isValidID(id) else { return }
        lock.lock()
        defer { lock.unlock() }
        _ = writeList(readList().filter { ($0["id"] as? String) != id })
    }

    /// Pide a la tienda las recetas que la cuenta tenía y que este teléfono no tiene (como Skins.fxRestore).
    /// Las que la tienda ya no lista se quedan fuera. Devuelve cuántas se añadieron.
    static func restore(_ wanted: [[String: Any]]) async -> Int {
        let have = Set(list().compactMap { $0["id"] as? String })
        let ids = Set(wanted.compactMap { $0["id"] as? String }.filter { isValidID($0) && !have.contains($0) })
        guard !ids.isEmpty, let all = await fetchStore() else { return 0 }
        var added = 0
        for meta in all where ids.contains(meta["id"] as? String ?? "") {
            if add(meta) == nil {
                added += 1
            }
        }
        return added
    }

    /// La lista de efectos de la tienda (/api/effects), o nil si no se pudo leer.
    static func fetchStore() async -> [[String: Any]]? {
        guard let url = URL(string: "\(SkinStore.site)/api/effects?sort=new&lang=en") else { return nil }
        guard let result = try? await URLSession.shared.data(from: url) else { return nil }
        let json = (try? JSONSerialization.jsonObject(with: result.0)) as? [String: Any]
        return json?["effects"] as? [[String: Any]]
    }

    /// El archivo que la capa web pide en /skins/<nombre>: solo fx.json (o nil si aún no hay ninguno).
    static func servedFile(_ name: String) -> URL? {
        guard name == "fx.json", FileManager.default.fileExists(atPath: fileURL.path) else { return nil }
        return fileURL
    }

    // MARK: - Privado (llamar con `lock` tomado cuando escribe)

    private static func isValidID(_ id: String) -> Bool {
        id.range(of: "^fx-[a-z0-9][a-z0-9-]{1,36}\\z", options: .regularExpression) != nil
    }

    /// Nombre, autor o texto cortado a `max` caracteres: un texto, o uno por idioma (como Skins.short).
    private static func short(_ value: Any?, _ max: Int = 60) -> Any? {
        if let text = value as? String {
            return String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(max))
        }
        if let object = value as? [String: Any] {
            var out: [String: String] = [:]
            for (key, item) in object {
                let text = ((item as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                out[key] = String(text.prefix(max))
            }
            return out
        }
        return nil
    }

    /// Un texto o un diccionario de textos, nunca un Optional escondido dentro de Any (JSONSerialization lo rechaza).
    private static func plain(_ value: Any?) -> Any {
        if let text = value as? String { return text }
        if let map = value as? [String: String] { return map }
        return ""
    }

    private static func readList() -> [[String: Any]] {
        guard let data = try? Data(contentsOf: fileURL),
              let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
            return []
        }
        return list
    }

    static var lastWriteError = ""

    private static func writeList(_ list: [[String: Any]]) -> Bool {
        guard JSONSerialization.isValidJSONObject(list) else {
            lastWriteError = "json invalido: \(list)"
            return false
        }
        do {
            let data = try JSONSerialization.data(withJSONObject: list, options: [])
            let url = fileURL
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try data.write(to: url)
            return true
        } catch {
            lastWriteError = "\(error) en \(fileURL.path)"
            return false
        }
    }
}
