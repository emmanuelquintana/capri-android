import Foundation

// Compartido por la app y por el target CapriWidgets (project.yml lo lista en las dos). Solo Foundation.
//
// Lo que la app escribe y el widget lee. Requiere el App Group del nombre de `resolvedSuite`; en la variante
// Sideload el entitlement no está (ver docs/ios/APPLE_LIMITATIONS.md). Sin App Group compartido, los widgets
// muestran su estado neutro («Abre Capri…»): no es un error de la app.
// Las claves de fechas: sueño en epoch ms (como sleep.json); pomodoro en epoch s.
enum WidgetShared {
    /// El nombre fijo del App Group (el de la firma normal).
    static let suite = "group.io.github.emmanuelquintana.capri.ios"

    /// (1.18) SideStore/AltStore cambian el App Group al firmar y lo avisan con la clave `ALTAppGroups` (arreglo de
    /// textos) del Info.plist de la app y del widget. Se usa el primero; si no hay clave (firma normal), `suite`.
    static let resolvedSuite: String = {
        let groups = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String]
        if let first = groups?.first, !first.isEmpty { return first }
        return suite
    }()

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
    /// (1.18) Widgets a tu medida: batería en % (-1 si no se sabe), la frase del momento, si Capri está en línea
    /// (el oído) y los diseños (JSON, CustomDesignStore.swift). Las escribe WidgetSync.device() y widget:sync.
    static let batteryLevel = "widget.battery"
    static let line = "widget.line"
    static let online = "widget.online"
    static let customDesigns = "widget.custom.designs"
}

/// Los enlaces de los botones del widget. Abren Capri (iOS no deja ejecutar acciones sin abrir la app aquí).
enum WidgetURL {
    static let scheme = "capri"
    static let sleepStart = URL(string: "capri://sleep/start")!
    static let sleepStop = URL(string: "capri://sleep/stop")!
    static let pomodoroStart = URL(string: "capri://pomodoro/start")!
    static let pomodoroStop = URL(string: "capri://pomodoro/stop")!
    static let open = URL(string: "capri://open")!
    /// (1.18) Los botones de los widgets a tu medida. «talk» abre el chat; los demás abren la app.
    static let talk = URL(string: "capri://talk")!
    static let look = URL(string: "capri://look")!
    static let dress = URL(string: "capri://dress")!
}
