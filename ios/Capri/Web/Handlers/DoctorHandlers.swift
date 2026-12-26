import AVFoundation
import Foundation
import Network
import UIKit

/// «Capri, revísate», «Probar mi configuración» y las respuestas que Android da a los métodos del modo llamada, el
/// dictado y las consultas de la página (Doctor.kt, SelfTest.kt, HostBridge.kt). Solo lo que iOS puede mirar de verdad:
/// el micro (permiso), el volumen, la red, el modo ahorro y su oído. Lo que depende de Android (superposición, ajustes de
/// batería, el PC, las apps abiertas) va como ausente o en false, para que la página no le ofrezca un arreglo que no existe.
enum DoctorHandlers {
    /// Métodos que registra este archivo (se restan de UnsupportedHandlers.names).
    static let handled: Set<String> = [
        "doctor:facts", "doctor:fix", "doctor:fish", "selftest:result",
        "voice:call", "voice:dictate",
        "zen:state", "pilot:state", "sounds:list", "look:changed",
        "appchat:spoken", "pc:cpu",
        // (1.17 candidata 11)
        "alarm:exact", "alarm:askExact", "appchat:undone", "voice:hasName", "voice:quiet",
    ]

    /// El último informe de «Probar mi configuración» (selftest:result). Solo lo escribe el puente, en el hilo del puente.
    static var lastSelfTest: [String: Any]?

    /// El modo llamada («llámame» / «cuelga») y el dictado, tal como los pidió la página. iOS no los atiende aparte: el
    /// oído se pausa con el chat ocupado (EarsController.setChatBusy, desde ChatView), así que aquí solo se recuerda.
    static var callOn = false
    static var dictateOn = false
}

/// Registra los handlers de DoctorHandlers.handled. Se llama desde CapriBridge.makeDefault() antes de UnsupportedHandlers.
func registerDoctorHandlers(_ bridge: CapriBridge) {
    bridge.register("doctor:facts") { _ in
        return await doctorFacts()
    }

    bridge.register("doctor:fix") { args in
        let id = BridgeArgs.string(args, "id")
        return await doctorFix(id)
    }

    bridge.register("doctor:fish") { _ in
        return doctorFish()
    }

    bridge.register("selftest:result") { args in
        DoctorHandlers.lastSelfTest = BridgeArgs.object(args)
        return true
    }

    // Como Ears.setConversation: devuelve lo que quedó, aquí lo que se pidió (no hay modo llamada en iOS todavía).
    bridge.register("voice:call") { args in
        // El oído de iPhone solo atiende cuando dices su nombre: el modo llamada (hablar seguido) aún no existe aquí.
        // Se responde «no» para que la página lo diga («ahora no puedo») en vez de fingir que empezó.
        DoctorHandlers.callOn = false
        return false
    }

    // Como Ears.setDictating: true si el dictado quedó encendido.
    bridge.register("voice:dictate") { args in
        DoctorHandlers.dictateOn = BridgeArgs.bool(args, "on")
        return DoctorHandlers.dictateOn
    }

    // iOS no puede vigilar otras apps (Zen.kt), así que el modo Zen nunca está encendido.
    bridge.register("zen:state") { _ in
        return ["on": false, "until": 0] as [String: Any]
    }

    // Los avisos de iOS salen por notificación, sin el permiso de «alarma exacta» de Android: siempre «a la hora».
    bridge.register("alarm:exact") { _ in true }
    bridge.register("alarm:askExact") { _ in false }
    // (1.17) Lo que «Deshacer» deshizo: ella lo dice como una línea más en el chat nativo (AppChatCenter.deliverUndone).
    bridge.register("appchat:undone") { args in
        let id = BridgeArgs.string(args, "id")
        let text = BridgeArgs.string(args, "text")
        let face = BridgeArgs.string(args, "face")
        if !text.isEmpty {
            await MainActor.run {
                AppChatCenter.shared.deliverUndone(id: id, text: text, face: face.isEmpty ? "aside" : face)
            }
        }
        return NSNull()
    }
    // Sin clip grabado de su nombre en iPhone todavía: no saluda por nombre (la página lo salta). Y iOS no deja leer «No molestar».
    bridge.register("voice:hasName") { _ in false }
    bridge.register("voice:quiet") { _ in false }

    // Pilot existe solo en la APK de Android.
    bridge.register("pilot:state") { _ in
        return false
    }

    // Los sonidos del usuario son archivos de Android: lista vacía (como sounds() sin carpeta).
    bridge.register("sounds:list") { _ in
        return [Any]()
    }

    // Mirar la pantalla (Eyes.kt) no existe en iOS: nunca ha cambiado nada.
    bridge.register("look:changed") { _ in
        return false
    }

    // Lo que Capri dice en la pestaña Chat de Android se oye ahí; en iOS no hay nada que sonar, así que solo se acepta
    // (AppChat.spoken devuelve null).
    bridge.register("appchat:spoken") { _ in
        return NSNull()
    }

    // La temperatura del PC (Actions.cpu): sin enlace con un PC, null.
    bridge.register("pc:cpu") { _ in
        return NSNull()
    }
}

// MARK: - doctor:facts

/// Los datos que mira «Capri, revísate» (Doctor.facts). Claves como en Android; sin «overlay», «unrestricted» ni «sdk»:
/// iOS no los tiene, y la página solo ofrece arreglos para lo que aparece.
private func doctorFacts() async -> [String: Any] {
    // Su oído: el ajuste (la misma clave que EarsController) y si le faltan modelos. El estado vive en el hilo principal.
    let ear = await MainActor.run { () -> (ready: Bool, busy: Bool) in
        (EarsController.shared.ready, EarsController.shared.busy)
    }
    let enabled = UserDefaults.standard.bool(forKey: "capri.ears2.on")
    let notify = await LocalNotice.allowed(askIfNeeded: false)
    let online = await oneShotOnline()

    var facts: [String: Any] = [:]
    facts["mic"] = AVAudioApplication.shared.recordPermission == .granted
    facts["voiceOn"] = enabled
    facts["busy"] = "" // Android: "call", "car" o ""; iOS no tiene ese aviso
    facts["noModel"] = enabled && !ear.ready && !ear.busy
    // Volumen de salida 0...1 (como el de la música en Android). Vale 0 si la sesión de audio aún no está activa.
    facts["volume"] = Double(AVAudioSession.sharedInstance().outputVolume)
    facts["online"] = online
    facts["notify"] = notify
    facts["saver"] = ProcessInfo.processInfo.isLowPowerModeEnabled
    return facts
}

/// Un solo vistazo a la red (NWPathMonitor): la primera ruta que llega dice si hay internet.
private func oneShotOnline() async -> Bool {
    await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
        let monitor = NWPathMonitor()
        let queue = DispatchQueue(label: "capri.doctor.path")
        var answered = false
        monitor.pathUpdateHandler = { path in
            guard !answered else { return }
            answered = true
            monitor.cancel()
            continuation.resume(returning: path.status == .satisfied)
        }
        monitor.start(queue: queue)
    }
}

// MARK: - doctor:fix

/// Un arreglo de la lista cerrada de Doctor.fix. Solo «mic» (abre los Ajustes de la app) y «voice_on» (enciende su oído)
/// hacen algo; el volumen no se puede poner desde una app en iOS. Cualquier otro id no hace nada y devuelve false.
@MainActor
private func doctorFix(_ id: String) async -> Bool {
    switch id {
    case "mic":
        guard let url = URL(string: UIApplication.openSettingsURLString) else { return false }
        return await UIApplication.shared.open(url)
    case "voice_on":
        let ears = EarsController.shared
        guard ears.langSupported else { return false }
        // encendido pero atascado: apagado y encendido otra vez arranca su oído desde cero (como Doctor.fix en Android)
        if ears.enabled { ears.setEnabled(false) }
        ears.activate()
        return true
    default:
        return false
    }
}

// MARK: - doctor:fish

/// «Prueba mi configuración» de Fish (Doctor.fish). iOS no tiene el cliente de Fish (FishVoice), así que no se inventa
/// una petición de red: sin clave, "none" (como Android); con una clave, un fallo genérico de conexión.
private func doctorFish() -> [String: Any] {
    guard let key = AppConfig.shared.sealedString("fishKey") else {
        return ["state": "none"]
    }
    if key.isEmpty {
        return ["state": "badkey"]
    }
    return ["state": "net"]
}
