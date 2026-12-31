import CapriCore
import Foundation

/// Métodos de las notas de clase en el puente (1.18). Mismas formas JSON que HostBridge.kt de Android: los rechazos de
/// meeting:start y los fallos van como {ok: false, code: …} (no como error), y así los lee meeting.js.
enum MeetingHandlers {
    /// Métodos que registra este archivo. UnsupportedHandlers debe quitarlos.
    static let handled: Set<String> = ["meeting:start", "meeting:pause", "meeting:stop", "meeting:take", "meeting:state"]
}

/// Registra los handlers de las notas de clase en el puente. Llamar una vez, al crear el puente (antes de los no soportados).
func registerMeetingHandlers(_ bridge: CapriBridge) {
    // {lang} se ignora, como en Android: el idioma del oído es el de la app (es o en).
    bridge.register("meeting:start") { _ in
        if let code = await MeetingRecorder.shared.start() {
            return ["ok": false, "code": code]
        }
        return ["ok": true]
    }

    bridge.register("meeting:pause") { args in
        let on = BridgeArgs.bool(args, "on")
        if let code = await MainActor.run(body: { MeetingRecorder.shared.setPaused(on) }) {
            return ["ok": false, "code": code]
        }
        return ["ok": true, "paused": on]
    }

    bridge.register("meeting:stop") { _ in
        if AppLock.shared.isLocked {
            return ["ok": false, "code": "locked"]
        }
        let result = await MeetingRecorder.shared.stop()
        return ["ok": true, "seconds": result.seconds, "text": result.text]
    }

    bridge.register("meeting:take") { _ in
        if AppLock.shared.isLocked {
            return ["ok": false, "code": "locked"]
        }
        let taken = await MainActor.run(body: { MeetingRecorder.shared.take() })
        return ["text": taken.text, "seq": taken.seq]
    }

    bridge.register("meeting:state") { _ in
        await MainActor.run(body: { MeetingRecorder.shared.state() })
    }
}
