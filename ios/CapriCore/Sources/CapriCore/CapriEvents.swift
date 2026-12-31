import Foundation

/// Eventos que la app envía al motor del personaje.
/// Los rawValue son el contrato con la app: no cambiarlos.
public enum CapriEvent: String, CaseIterable, Sendable {
    case idle
    case pet
    case drag
    case move
    case anger
    case greeting
    case greetingReturn = "greeting.return"
    case morning
    case goodbye
    case sleep
    case wake
}

/// Humor visible del personaje. Determina la expresión base; la animación
/// concreta sale de `CharacterEngine`.
public enum CapriMood: String, CaseIterable, Sendable {
    case calm
    case happy
    case angry
    case sleepy
    case shy
    case surprised
}
