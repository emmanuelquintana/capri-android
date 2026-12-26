import EventKit
import Foundation

/// Las páginas propias de Android que iPhone abre como hoja (WebPage.tool): Mi agenda, listas, pagos y presupuesto,
/// hábitos, rutinas, «Dónde dejé mis cosas», y (1.18) pausas activas, respirar juntas, cuidar mi dinero, cocinar,
/// amigos, diario, hora de salir, medicinas, tu ánimo, su cuarto, escuela y cuentos para dormir. Son los archivos
/// android/<nombre>.html, con el mismo objeto window.CapriPage que PageActivity.Bridge en Android. Momentos y Mis
/// widgets llegan con la 1.18: solo se ofrecen si su archivo está en el bundle (isBundled).
enum ToolPages {
    /// Los nombres que WebPage.tool acepta (los archivos android/<nombre>.html).
    static let names: Set<String> = [
        "calendar", "lists", "bills", "habits", "routines", "places", "moments", "widgets", "automations", "meetings",
        // (1.18) las páginas nuevas de Android: breaks, breathe, care, cook, friends, journal, leave, meds, mood, room, school, stories.
        "breaks", "breathe", "care", "cook", "friends", "journal", "leave", "meds", "mood", "room", "school", "stories",
    ]

    /// Si la página existe en este bundle (assets/android). Momentos y Mis widgets, hasta unir la 1.18.
    static func isBundled(_ name: String) -> Bool {
        names.contains(name)
            && Bundle.main.url(forResource: name, withExtension: "html", subdirectory: "assets/android") != nil
    }

    /// Lo que cada página lee de window.CapriPage. info, done, haptic y log los pone PageSession.make para todas.
    static func setUp(_ session: PageSession, name: String) {
        session.text("info", PageInfo.json())
        // iOS no deja a una app fijar widgets en la pantalla de inicio: la página lo sabe y no lo ofrece.
        session.flag("widgetPin", false)
        switch name {
        case "calendar":
            // Mi agenda lee el calendario del teléfono al cargar, de forma síncrona (WebKit no espera una respuesta):
            // se calcula aquí, con el interruptor de Tú › Tus clases y tu calendario y el permiso de EventKit.
            let on = AppConfig.shared.flag("calendar", false) && granted
            session.flag("calendarOn", on)
            session.text("calendarBetween", JSONText.make(on ? deviceEvents() : []))
        case "bills":
            // Android copia la lista aquí para avisar de los cargos con la app cerrada. iOS aún no hace esos avisos,
            // así que la copia no hace falta: la página guarda su lista en su propio almacén.
            session.forward("billsSync") { _ in NSNull() }
        default:
            break
        }
    }

    private static var granted: Bool {
        EKEventStore.authorizationStatus(for: .event) == .fullAccess
    }

    /// Los eventos de hoy y de los 7 días siguientes, con la forma de CalendarReader.between (title, at, end, allDay).
    /// Mismo criterio: sin los que dijiste que no, sin los que no tienen título, y como mucho 60. Solo lee.
    private static func deviceEvents() -> [[String: Any]] {
        let start = Calendar.current.startOfDay(for: Date())
        guard let end = Calendar.current.date(byAdding: .day, value: 8, to: start) else { return [] }
        let predicate = CalendarReader.store.predicateForEvents(withStart: start, end: end, calendars: nil)
        let events = CalendarReader.store.events(matching: predicate).sorted {
            ($0.startDate ?? .distantPast) < ($1.startDate ?? .distantPast)
        }
        var out: [[String: Any]] = []
        for event in events {
            if out.count >= 60 { break }
            if declined(event) { continue }
            let title = String(((event.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)).prefix(80))
            if title.isEmpty { continue }
            let begin = event.startDate ?? start
            let item: [String: Any] = [
                "title": title,
                "at": millis(begin),
                "end": millis(event.endDate ?? begin),
                "allDay": event.isAllDay,
            ]
            out.append(item)
        }
        return out
    }

    /// Un evento que dijiste que no (tu propia asistencia), como en CalendarReader.
    private static func declined(_ event: EKEvent) -> Bool {
        let me = event.attendees?.first(where: { $0.isCurrentUser })
        return me?.participantStatus == .declined
    }

    private static func millis(_ date: Date) -> Int64 {
        Int64((date.timeIntervalSince1970 * 1000).rounded())
    }
}
