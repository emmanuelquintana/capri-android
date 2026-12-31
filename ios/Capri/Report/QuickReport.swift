import CapriCore
import Foundation
import SwiftUI
import UIKit

/// (1.18) «Reportar con un toque» en iPhone (QuickReport.kt). Un toque prepara el reporte: la versión, el iPhone, iOS,
/// la memoria, si los oídos están encendidos y las últimas 3 líneas del registro, limpias, sin chats, claves, nombre
/// ni correo. La hoja (QuickReportSheet) muestra exactamente lo que va, y solo se envía al tocar «Enviar».
/// Tres entradas: Ajustes › Reportar un fallo (manual), un fallo de respuesta del chat (report:quick) y un cierre
/// inesperado, que se pregunta una vez por cierre cuando la pantalla lleva unos 9 s tranquila.
///
/// Cierre inesperado sin SDK de terceros: al abrir la app (o volver a ella) se deja una marca con la hora en
/// UserDefaults; al pasar a segundo plano se quita. Si al abrir sigue la marca, la sesión anterior no terminó bien.
/// El primer arranque y el cambio de versión (una actualización) no cuentan.
@MainActor
final class QuickReport: ObservableObject {
    static let shared = QuickReport()

    /// Lo que la hoja va a reportar (nil si no hay ninguno pendiente).
    @Published private(set) var pending: Pending?
    /// La pregunta de cierre ya se hizo en este arranque (nunca dos veces).
    private(set) var crashAsked = false

    struct Pending: Equatable {
        let kind: String
        let code: String
    }

    /// Lo que va en el reporte, reunido una sola vez: la hoja lo muestra y «Enviar» manda exactamente esto.
    struct Payload: Equatable {
        let version: String
        let device: String
        let system: String
        let memoryMB: Int
        let earsOn: Bool
        let tail: [String]
        let text: String
    }

    private enum Keys {
        /// Hora de la sesión en curso (0 cuando se cerró bien).
        static let openedAt = "quickReport.openedAt"
        /// Versión de la última sesión, para no contar las actualizaciones.
        static let version = "quickReport.version"
        /// Hora del cierre inesperado que aún no se ha preguntado.
        static let crashAt = "quickReport.crashAt"
        /// Hora del último cierre ya preguntado (una vez por cierre).
        static let crashAsked = "quickReport.crashAsked"
    }

    /// Segundos seguidos con la pantalla tranquila antes de preguntar por un cierre.
    private static let quietSeconds = 9

    private let defaults = UserDefaults.standard
    private var started = false
    private var asking: Task<Void, Never>?

    /// Al arrancar la app (RootView): mira si la sesión anterior terminó mal y deja la marca de esta.
    func start() {
        guard !started else { return }
        started = true
        let version = Self.appVersion
        let known = defaults.string(forKey: Keys.version)
        let openedAt = defaults.double(forKey: Keys.openedAt)
        defaults.set(version, forKey: Keys.version)
        // Primer arranque o actualización: la marca vieja no cuenta. Solo una sesión de esta versión que no cerró bien.
        if known == version, openedAt > 0 {
            defaults.set(openedAt, forKey: Keys.crashAt)
        }
        opened()
        let crashAt = defaults.double(forKey: Keys.crashAt)
        if crashAt > 0, crashAt != defaults.double(forKey: Keys.crashAsked) {
            askCrashWhenQuiet()
        }
    }

    /// La app vuelve a estar en primer plano: la sesión en curso queda marcada.
    func opened() {
        defaults.set(Date().timeIntervalSince1970, forKey: Keys.openedAt)
    }

    /// La app pasa a segundo plano: la sesión terminó bien, así que se quita la marca.
    func leftApp() {
        defaults.set(0.0, forKey: Keys.openedAt)
    }

    /// Abre la hoja con lo que se va a reportar (Ajustes, un fallo del chat o un cierre). Nada se envía aquí.
    func request(kind: String, code: String) {
        pending = Pending(
            kind: QuickReportCore.kindOf(kind),
            code: QuickReportCore.isValidCode(code) ? code : "")
        AppNavigator.shared.sheet = .quickReport
    }

    /// La hoja se cierra (cancelar, enviar o deslizar): se olvida lo pendiente.
    func finish() {
        pending = nil
    }

    /// Reúne lo que va en el reporte. Las líneas del registro pasan por la misma limpieza que el envío (sin correos,
    /// claves ni tu nombre) y se recortan a 120 caracteres, como en Android.
    func payload(for pending: Pending) -> Payload {
        let name = AppConfig.shared.string("userName") ?? ""
        let tail = DiagLog.lines().suffix(3).map { line in
            String(ReportClient.clean(line, name: name).prefix(120))
        }
        return Payload(
            version: Self.appVersion,
            device: Self.machine,
            system: UIDevice.current.systemVersion,
            memoryMB: Int(ProcessInfo.processInfo.physicalMemory / 1_048_576),
            earsOn: EarsController.shared.enabled,
            tail: tail,
            text: QuickReportCore.quickText(kind: pending.kind, code: pending.code))
    }

    /// Envía el reporte tal como se mostró, con el mismo envío que Ajustes (ReportClient: su límite y sus errores).
    func send(_ payload: Payload) async -> String {
        await ReportClient.send(
            text: payload.text,
            log: payload.tail.joined(separator: "\n"),
            device: payload.device)
    }

    /// Las palabras de cada resultado de ReportClient («ok», «rate», «off», «net» o «bad»).
    static func message(for result: String) -> (text: String, good: Bool) {
        switch result {
        case "ok":
            return (T("Enviado. Gracias, choom: Emma lo va a revisar."), true)
        case "rate":
            return (T("Ya enviaste varios. Prueba de nuevo en una hora."), false)
        case "off":
            return (T("Ahora mismo no se están recibiendo reportes. Prueba más tarde."), false)
        case "net":
            return (T("Sin conexión. Revisa tu internet y prueba otra vez."), false)
        default:
            return (T("No se pudo enviar. Prueba más tarde."), false)
        }
    }

    /// Espera a que la pantalla lleve unos segundos tranquila (sin hoja abierta y con la app en primer plano)
    /// y entonces pregunta por el cierre. Si no se queda tranquila en un rato, no pregunta en este arranque.
    private func askCrashWhenQuiet() {
        asking?.cancel()
        asking = Task { [weak self] in
            var quiet = 0
            var waited = 0
            while quiet < QuickReport.quietSeconds, waited < 600 {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                guard let self, !Task.isCancelled else { return }
                waited += 1
                quiet = self.isQuiet ? quiet + 1 : 0
            }
            guard quiet >= QuickReport.quietSeconds else { return }
            self?.presentCrash()
        }
    }

    private var isQuiet: Bool {
        UIApplication.shared.applicationState == .active && AppNavigator.shared.sheet == nil
    }

    private func presentCrash() {
        guard !crashAsked else { return }
        let stamp = defaults.double(forKey: Keys.crashAt)
        guard stamp > 0, stamp != defaults.double(forKey: Keys.crashAsked) else { return }
        crashAsked = true
        defaults.set(stamp, forKey: Keys.crashAsked)
        request(kind: "crash", code: "")
    }

    /// La versión de la app (CFBundleShortVersionString).
    private static var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
    }

    /// El modelo del iPhone tal como lo da el sistema (p. ej. «iPhone15,2»), como el «Modelo» de Android.
    private static var machine: String {
        var info = utsname()
        _ = uname(&info)
        return withUnsafeBytes(of: &info.machine) { raw in
            String(decoding: raw.prefix { $0 != 0 }, as: UTF8.self)
        }
    }
}
