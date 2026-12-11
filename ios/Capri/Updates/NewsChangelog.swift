import Foundation

// MARK: - Registro de cambios

/// Un cambio de CHANGELOG.md. Las líneas que son solo un título en negrita («**🛠 Errores corregidos**») son encabezados.
struct NewsChange: Identifiable {
    let id: Int
    let text: String
    let isHeading: Bool
}

/// Una versión del registro, con sus líneas en el orden del archivo (lo nuevo primero).
struct NewsRelease: Identifiable {
    let id: String
    let lines: [NewsChange]

    /// Cuenta como Android: los cambios, sin los encabezados.
    var changeCount: Int {
        lines.filter { !$0.isHeading }.count
    }
}

/// Lee CHANGELOG.md del bundle (el mismo archivo que Android incluye en el APK) y deja las 8 últimas versiones,
/// como la lista de Android. Si el archivo no está en el bundle, la lista sale vacía.
enum NewsChangelog {
    static func load() -> [NewsRelease] {
        guard let url = Bundle.main.url(forResource: "CHANGELOG", withExtension: "md"),
              let text = try? String(contentsOf: url, encoding: .utf8) else {
            return []
        }
        return Array(parse(text).prefix(8))
    }

    /// Formato: «## 1.13.11» abre una versión y «- texto» es un cambio.
    static func parse(_ text: String) -> [NewsRelease] {
        var releases: [NewsRelease] = []
        var version: String?
        var lines: [NewsChange] = []

        for raw in text.components(separatedBy: .newlines) {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.hasPrefix("## ") {
                if let current = version {
                    releases.append(NewsRelease(id: current, lines: lines))
                }
                version = String(line.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                lines = []
            } else if line.hasPrefix("- "), version != nil {
                let body = String(line.dropFirst(2)).trimmingCharacters(in: .whitespaces)
                let isHeading = body.count > 4 && body.hasPrefix("**") && body.hasSuffix("**")
                lines.append(NewsChange(id: lines.count, text: body, isHeading: isHeading))
            }
        }
        if let current = version {
            releases.append(NewsRelease(id: current, lines: lines))
        }
        return releases
    }
}
