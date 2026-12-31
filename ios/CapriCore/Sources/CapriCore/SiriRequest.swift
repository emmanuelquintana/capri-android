import Foundation

/// Petición que llega desde Siri o Atajos por la URL `capri://`. Tipo puro, sin UIKit: solo decide qué pide la URL.
/// `capri://talk` abre Capri y empieza a escucharte (dictado); `capri://ask?text=…` abre Capri y manda ese texto al chat.
/// Cualquier otra URL (otro esquema u otro host, como `capri://sleep/start`) no es una petición de Siri y devuelve nil.
public enum SiriRequest: Equatable, Sendable {
    case listen          // abrir Capri y empezar a escucharte (dictado)
    case ask(String)     // abrir Capri y mandarle este mensaje al chat

    /// Largo máximo del texto, en caracteres (no en bytes).
    public static let maxLength = 2000

    /// El esquema de las URL de Siri y Atajos.
    public static let scheme = "capri"

    // MARK: - Texto

    /// Quita espacios y saltos de línea de los extremos; nil si queda vacío; corta a `maxLength` caracteres.
    public static func clean(_ text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        return String(trimmed.prefix(maxLength))
    }

    /// `.ask(limpio)` o nil si el texto queda vacío. Se llama `fromText` porque `ask` ya es el nombre del caso del enum.
    public static func fromText(_ text: String) -> SiriRequest? {
        guard let cleaned = clean(text) else { return nil }
        return .ask(cleaned)
    }

    // MARK: - URL

    /// `capri://talk` -> `.listen`. `capri://ask?text=Hola` -> `.ask("Hola")`; sin texto o con texto vacío -> `.listen`.
    /// Cualquier otro esquema o host -> nil. Esquema y host sin distinguir mayúsculas.
    public static func parse(_ url: URL) -> SiriRequest? {
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              components.scheme?.lowercased() == scheme,
              let host = components.host?.lowercased() else { return nil }
        switch host {
        case "talk":
            return .listen
        case "ask":
            // queryItems ya des-escapa el valor; un "+" se queda como "+" (no es un espacio en una URL de Atajos).
            let text = components.queryItems?.first(where: { $0.name == "text" })?.value ?? ""
            return fromText(text) ?? .listen
        default:
            return nil
        }
    }

    /// La URL que representa la petición (para Atajos «Abrir URL»): `.listen` -> `capri://talk`; `.ask(t)` -> `capri://ask?text=<t>`.
    public var url: URL? {
        switch self {
        case .listen:
            return URL(string: "\(SiriRequest.scheme)://talk")
        case .ask(let text):
            var components = URLComponents()
            components.scheme = SiriRequest.scheme
            components.host = "ask"
            components.queryItems = [URLQueryItem(name: "text", value: text)]
            return components.url
        }
    }
}
