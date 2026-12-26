import Foundation

/// (1.17.2) Los textos de las pantallas nativas de Ajustes, en los 9 idiomas de la app. La clave es el texto en español
/// tal como está escrito en el código; `T("…")` da el de la lengua de la app (inglés si falta, y si no el español).
/// La tabla es L10n/settings-strings.json (tools/ios/l10n/build.py la arma con los strings de Android y las
/// traducciones nuevas; tools/ios/l10n/check.py falla si queda un texto fijo sin pasar por T()).
enum L10n {
    static let langs = ["es", "en", "fr", "pt", "ru", "vi", "ja", "de", "it"]

    /// español → idioma → texto
    static let table: [String: [String: String]] = {
        guard let url = Bundle.main.url(forResource: "settings-strings", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: [String: String]] else { return [:] }
        return json
    }()

    private static let lock = NSLock()
    private static var cachedLang = "es"
    private static var cachedAt = Date.distantPast

    /// El idioma de la app. Se lee del ajuste cada par de segundos (T() se llama muchas veces por pantalla).
    static func lang() -> String {
        lock.lock()
        defer { lock.unlock() }
        if Date().timeIntervalSince(cachedAt) > 2 {
            cachedLang = Ui17Text.lang()
            cachedAt = Date()
        }
        return cachedLang
    }

    static func t(_ es: String, lang: String? = nil) -> String {
        let code = lang ?? L10n.lang()
        if code == "es" { return es }
        guard let row = table[es] else { return es }
        return row[code] ?? row["en"] ?? es
    }
}

/// El texto de la pantalla en el idioma de la app (ver L10n).
func T(_ es: String) -> String {
    L10n.t(es)
}
