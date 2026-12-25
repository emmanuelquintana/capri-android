import Foundation

// (1.18) Widgets a tu medida. Compartido por la app y por CapriWidgets (project.yml lo lista en las dos). Solo Foundation.
//
// Los diseños los manda la página con widget:sync (CustomWidgetHandlers.swift) y los lee la extensión. La forma es la de
// toNative() en app/src/main/assets/android/widgets-core.js: {id, name, size, face, bg, panel, accent, text, sub,
// rows:[{m, text?}], buttons:[…]}. Nada se guarda ni se lee tal cual: cada diseño se rehace solo con sus claves y se
// comprueba (id, tamaño, filas, botones, colores), así que un valor raro se descarta y no llega al widget.
// Sin App Group compartido, load() devuelve [] y los widgets muestran su tarjeta neutra.

/// Lo que una configuración de widget elige: el id del diseño (o nil, que es «el primero de su tamaño»).
/// Lo cumple el intent de cada tamaño (CustomDesignIntents.swift).
protocol CustomDesignChoice {
    var designId: String? { get }
}

struct CustomRow {
    /// clock | date | battery | next | line | status | text (los mismos que Kotlin dibuja).
    let m: String
    /// Solo para «text»: el texto fijo que puso la persona.
    let text: String
}

struct CustomDesign {
    let id: String
    let name: String
    /// s (2x2), m (4x2) o l (4x4).
    let size: String
    let face: Bool
    /// Colores «#RRGGBB»; vacío si el diseño no traía uno válido (el widget usa el de la casa).
    let bg: String
    let panel: String
    let accent: String
    let text: String
    let sub: String
    let rows: [CustomRow]
    let buttons: [String]
}

enum CustomDesignStore {
    /// Como MAX_DESIGNS en widgets-core.js.
    static let maxDesigns = 12
    static let maxName = 24
    static let maxText = 40
    /// Filas y botones que cabe en cada tamaño (SIZES de widgets-core.js).
    static let rowLimit: [String: Int] = ["s": 2, "m": 3, "l": 5]
    static let buttonLimit: [String: Int] = ["s": 0, "m": 2, "l": 4]
    static let modules: Set<String> = ["clock", "date", "battery", "next", "line", "status", "text"]
    static let uniqueModules: Set<String> = ["clock", "date", "battery"]
    static let buttonNames: Set<String> = ["talk", "look", "dress", "app"]
    /// El nombre de cada widget de la extensión, por tamaño (CustomWidgets.swift).
    static let kinds: [String: String] = [
        "s": "CapriSmallCustomWidget",
        "m": "CapriMediumCustomWidget",
        "l": "CapriLargeCustomWidget",
    ]

    /// La clave del JSON en el App Group (WidgetShared.customDesigns).
    private static var key: String { WidgetShared.customDesigns }

    // MARK: - Lectura (widget y app)

    /// Los diseños guardados, ya comprobados. [] si no hay App Group compartido o no hay nada.
    static func load() -> [CustomDesign] {
        guard let defaults = UserDefaults(suiteName: WidgetShared.resolvedSuite) else { return [] }
        return stored(defaults).compactMap(design(from:))
    }

    /// Los diseños de un tamaño ("s", "m" o "l"), para el selector del widget.
    static func list(size: String) -> [CustomDesign] {
        load().filter { $0.size == size }
    }

    static func find(_ id: String) -> CustomDesign? {
        load().first { $0.id == id }
    }

    // MARK: - Escritura (app, widget:sync y widget:remove)

    /// Guarda la lista que mandó la página (máx 12, cada diseño comprobado). false si no hay App Group.
    @discardableResult
    static func save(_ list: [[String: Any]]) -> Bool {
        guard let defaults = UserDefaults(suiteName: WidgetShared.resolvedSuite) else { return false }
        let kept = cleaned(list)
        guard let data = try? JSONSerialization.data(withJSONObject: kept),
              let text = String(data: data, encoding: .utf8) else { return false }
        defaults.set(text, forKey: key)
        return true
    }

    /// Quita un diseño (la página lo borró). Los widgets que lo mostraban pasan a su tarjeta neutra.
    static func remove(_ id: String) {
        guard let defaults = UserDefaults(suiteName: WidgetShared.resolvedSuite) else { return }
        let kept = stored(defaults).filter { ($0["id"] as? String) != id }
        save(kept)
    }

    // MARK: - Comprobación

    /// Lo guardado (JSON) como lista de diccionarios; vacío si no es una lista.
    private static func stored(_ defaults: UserDefaults) -> [[String: Any]] {
        guard let text = defaults.string(forKey: key), let data = text.data(using: .utf8),
              let raw = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return [] }
        return cleaned(raw)
    }

    /// Los diseños válidos, como mucho `maxDesigns`. Lo que no cumple se omite (no tumba la lista).
    static func cleaned(_ list: [[String: Any]]) -> [[String: Any]] {
        Array(list.compactMap(clean(_:)).prefix(maxDesigns))
    }

    /// Un diseño con solo sus claves y sus valores comprobados, o nil si no sirve (id o tamaño malos).
    static func clean(_ raw: [String: Any]) -> [String: Any]? {
        guard let id = raw["id"] as? String, isId(id) else { return nil }
        guard let size = raw["size"] as? String, let rowMax = rowLimit[size] else { return nil }

        var rows: [[String: Any]] = []
        var seen = Set<String>()
        for case let row as [String: Any] in (raw["rows"] as? [Any] ?? []).prefix(30) {
            guard let m = row["m"] as? String, modules.contains(m) else { continue }
            if uniqueModules.contains(m) {
                if seen.contains(m) { continue }
                seen.insert(m)
            }
            if m == "text" {
                let t = plain(row["text"] as? String, maxText)
                if t.isEmpty { continue }
                rows.append(["m": m, "text": t])
            } else {
                rows.append(["m": m])
            }
        }

        var buttons: [String] = []
        for case let b as String in (raw["buttons"] as? [Any] ?? []) {
            if buttonNames.contains(b) && !buttons.contains(b) { buttons.append(b) }
        }

        let name = plain(raw["name"] as? String, maxName)
        return [
            "id": id,
            "name": name.isEmpty ? "Mi widget" : name,
            "size": size,
            "face": raw["face"] as? Bool ?? false,
            "bg": hex(raw["bg"]),
            "panel": hex(raw["panel"]),
            "accent": hex(raw["accent"]),
            "text": hex(raw["text"]),
            "sub": hex(raw["sub"]),
            "rows": Array(rows.prefix(rowMax)),
            "buttons": Array(buttons.prefix(buttonLimit[size] ?? 0)),
        ]
    }

    /// Un diseño comprobado (cleaned) como CustomDesign.
    static func design(from d: [String: Any]) -> CustomDesign? {
        guard let id = d["id"] as? String, let name = d["name"] as? String,
              let size = d["size"] as? String else { return nil }
        let rows: [CustomRow] = (d["rows"] as? [[String: Any]] ?? []).compactMap { row in
            guard let m = row["m"] as? String else { return nil }
            return CustomRow(m: m, text: row["text"] as? String ?? "")
        }
        return CustomDesign(
            id: id, name: name, size: size,
            face: d["face"] as? Bool ?? false,
            bg: d["bg"] as? String ?? "", panel: d["panel"] as? String ?? "",
            accent: d["accent"] as? String ?? "", text: d["text"] as? String ?? "",
            sub: d["sub"] as? String ?? "",
            rows: rows, buttons: d["buttons"] as? [String] ?? [])
    }

    /// «w_» y seis de a-z o 0-9 (ID_RE de widgets-core.js).
    private static func isId(_ id: String) -> Bool {
        guard id.count == 8, id.hasPrefix("w_") else { return false }
        return id.dropFirst(2).allSatisfy { ($0 >= "a" && $0 <= "z") || ($0 >= "0" && $0 <= "9") }
    }

    /// Un color «#RRGGBB» en mayúsculas, o "" si no lo es.
    private static func hex(_ value: Any?) -> String {
        guard let s = value as? String, s.count == 7, s.hasPrefix("#"),
              s.dropFirst().allSatisfy({ $0.isHexDigit }) else { return "" }
        return s.uppercased()
    }

    /// Texto sin control ni corchetes angulares, sin espacios sobrantes, como mucho `max` letras.
    private static func plain(_ value: String?, _ max: Int) -> String {
        guard let value else { return "" }
        var kept = String.UnicodeScalarView()
        for scalar in value.unicodeScalars.prefix(max * 8) {
            if CharacterSet.controlCharacters.contains(scalar) || scalar == "<" || scalar == ">" {
                kept.append(" ")
            } else {
                kept.append(scalar)
            }
        }
        let text = String(kept).trimmingCharacters(in: .whitespacesAndNewlines)
        return String(text.prefix(max))
    }
}
