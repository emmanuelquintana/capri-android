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
        let lang = ChatProviderText.lang()
        // Los 9 idiomas: changelog/<idioma>.md (el español es CHANGELOG.md, el mismo archivo que Android incluye en el APK).
        let localized = lang == "es" ? nil : Bundle.main.url(forResource: lang, withExtension: "md", subdirectory: "changelog")
        guard let url = localized ?? Bundle.main.url(forResource: "CHANGELOG", withExtension: "md"),
              let text = try? String(contentsOf: url, encoding: .utf8) else {
            return []
        }
        return Array(parse(text).prefix(8)).map(onlyWhatIPhoneHas)
    }

    /// (1.17) Los cambios de la 1.17.0 que iPhone sí tiene, por su posición en el registro (es igual en los 9 idiomas:
    /// 75 líneas). Lo que solo existe en Android (cuenta, enlace con la PC, avisos de correo y de llamadas, modo llamada,
    /// tamaño, Android 7…) no se muestra. Otras versiones se dejan tal cual.
    static let iPhone117: Set<Int> = [
        0, 2, 3, 5, 6, 7, 9, 11, 13, 17, 24, 26, 28, 32, 33, 35, 36, 38, 42, 46, 47, 48, 50, 56, 57, 59, 60, 64, 65, 66, 68, 69,
    ]

    static func onlyWhatIPhoneHas(_ release: NewsRelease) -> NewsRelease {
        guard release.id == "1.17.0", release.lines.count == 75 else { return release }
        let kept = release.lines.enumerated().filter { iPhone117.contains($0.offset) }.map(\.element)
        return NewsRelease(id: release.id, lines: kept)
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
