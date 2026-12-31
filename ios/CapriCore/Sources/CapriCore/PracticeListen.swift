import Foundation

/// Micro de «Practicar idiomas» (1.18; el puente practice:listen, como PracticeMic.kt en Android). Reglas puras, sin reloj
/// ni micro: el puente (PracticeHandlers) las usa y PracticeListenTests las cubre.
public enum PracticeListen {
    /// Lo que dura como mucho una escucha (como LISTEN_MAX_MS en Android).
    public static let maxMs = 60_000

    /// Los idiomas que se pueden practicar (los de Ears.kt en Android).
    public static let languages: Set<String> = ["es", "en", "fr", "pt", "ru", "vi", "ja", "de", "it"]

    /// Los milisegundos pedidos, acotados a 0...maxMs (un valor que no es número cuenta como 0).
    public static func clamp(_ ms: Double) -> Int {
        guard ms.isFinite else { return 0 }
        return Int(min(max(ms, 0), Double(maxMs)))
    }

    /// El locale que se escucha: `raw` (como "en-US") si es un idioma que se practica; si no, el de la app.
    public static func locale(_ raw: String, appLocale: String) -> String {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.range(of: #"^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"#, options: .regularExpression) != nil else {
            return appLocale
        }
        let base = String(text.prefix(while: { $0 != "-" })).lowercased()
        return languages.contains(base) ? text : appLocale
    }

    /// Si el puente debe contestar false: la app bloqueada y una escucha que empieza (ms > 0). Soltar siempre se puede.
    public static func refused(locked: Bool, ms: Int) -> Bool {
        locked && ms > 0
    }
}
