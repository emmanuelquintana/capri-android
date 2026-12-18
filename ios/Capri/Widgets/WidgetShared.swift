import Foundation

// Compartido por la app y por el target CapriWidgets (project.yml lo lista en las dos). Solo Foundation.
//
// Lo que la app escribe y el widget lee. Requiere el App Group `suite`; en la variante Sideload el entitlement
// no está (ver docs/ios/APPLE_LIMITATIONS.md): si el suite no se comparte, el widget ve «sin datos» y muestra su
// estado neutro. Las claves de fechas: sueño en epoch ms (como sleep.json); pomodoro en epoch s.
enum WidgetShared {
    static let suite = "group.io.github.emmanuelquintana.capri.ios"
    /// Está puesta desde la primera escritura: si falta, el widget no tiene datos y muestra el estado neutro.
    static let updated = "widget.updated"
    static let sleepOn = "widget.sleep.on"
    static let sleepStart = "widget.sleep.start"
    static let pomoOn = "widget.pomo.on"
    static let pomoTitle = "widget.pomo.title"
    static let pomoFocus = "widget.pomo.focus"
    static let pomoBreak = "widget.pomo.break"
    static let pomoEnd = "widget.pomo.end"
    static let nextTitle = "widget.next.title"
    static let nextStart = "widget.next.start"
}

/// Los enlaces de los botones del widget. Abren Capri (iOS no deja ejecutar acciones sin abrir la app aquí).
enum WidgetURL {
    static let scheme = "capri"
    static let sleepStart = URL(string: "capri://sleep/start")!
    static let sleepStop = URL(string: "capri://sleep/stop")!
    static let pomodoroStart = URL(string: "capri://pomodoro/start")!
    static let pomodoroStop = URL(string: "capri://pomodoro/stop")!
    static let open = URL(string: "capri://open")!
}
