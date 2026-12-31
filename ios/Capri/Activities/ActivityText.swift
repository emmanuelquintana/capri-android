import Foundation

// Las frases de Capri para los avisos de actividades y de modo zen (las mismas de strings.xml, en español, como el
// resto de la interfaz iOS). Sin SwiftUI: se pueden probar.

enum ActivityText {
    /// Quién es «tú» en el aviso: tu nombre (userName) o «choom».
    static func who(_ name: String?) -> String {
        let trimmed = (name ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? "choom" : trimmed
    }

    /// Aviso una hora antes de una clase (agenda_class_title / agenda_class_text).
    static func classSoon(name: String, time: String, who: String) -> (title: String, text: String) {
        ("📚 ¡Hoy hay clase, \(who)!",
         "\(name) a las \(time). Agarra tus cosas, come algo y no llegues tarde. Yo te aparto el lugar.")
    }

    /// Aviso una hora antes de cualquier otra actividad (agenda_soon_title / agenda_soon_text).
    static func soon(label: String, time: String) -> (title: String, text: String) {
        ("⏰ A las \(time): \(label)", "Ya casi, choom. Te aviso con tiempo para que no corras.")
    }

    /// Empieza la actividad (act_start_title / act_start_pomo / act_start_text).
    static func start(label: String, focus: Int, rest: Int, length: Int, pomodoro: Bool) -> (title: String, text: String) {
        let text = pomodoro
            ? "Foco de \(focus) min y descanso de \(rest) min. Tú puedes, choom."
            : "\(length) min. Sin distracciones."
        return ("▶ Empieza: \(label)", text)
    }

    /// Empieza un bloque de foco (act_focus_title / act_focus_text).
    static func focus(label: String, minutes: Int) -> (title: String, text: String) {
        ("🎯 Foco: \(label)", "\(minutes) min de foco. Vamos.")
    }

    /// Empieza el descanso (act_break_title / act_break_text).
    static func rest(minutes: Int) -> (title: String, text: String) {
        ("☕ Descanso", "\(minutes) min. Levántate, bebe agua.")
    }

    /// Terminaste (act_end_title / act_end_text).
    static func end(label: String, who: String) -> (title: String, text: String) {
        ("🏁 Terminaste: \(label)", "¡Bien hecho, \(who)! Lo lograste.")
    }

    // MARK: Modo zen (strings_zen.xml, sin los desbloqueos: iPhone no los cuenta)

    static let zenEndTitle = "Modo Zen terminado"

    /// Al terminar: sin abrir Capri durante la sesión, felicitación; si no, cuántas veces volviste.
    static func zenEnd(opens: Int) -> String {
        if opens == 0 {
            return "Cero veces que volviste a abrirme, choom. Preem. Eso es zen."
        }
        return "Volviste a abrirme \(opens) \(opens == 1 ? "vez" : "veces"). La próxima, más limpio."
    }
}
