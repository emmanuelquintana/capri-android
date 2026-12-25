import AVFoundation
import CallKit
import CapriCore
import Foundation
import Speech
import SwiftUI
import UIKit

/// «Capri, toma notas de la clase / de la reunión» en iPhone (1.18; MeetingRecorder.kt de Android).
///
/// Lo que importa: el audio nunca se guarda (ni archivo, ni caché, ni red); solo viven en RAM ventanas de hasta 25 s, que el
/// oído local escribe y luego se ponen a cero. El texto se queda en la RAM hasta que la página lo recoja (meeting:take/stop).
/// Mientras graba, el oído de «Capri, …» y el modo llamada están parados (EarsController.setMeetingHold): lo que se oye no es orden.
///
/// Segundo plano (honesto): empieza solo con la app abierta (`background` si no). Después, la sesión de audio (playAndRecord,
/// UIBackgroundModes audio en Info.plist) debería seguir con la app en segundo plano, con el indicador naranja del micro.
/// Eso solo se confirma en un iPhone real. Una llamada o Siri la pausan y avisan; no se reanuda sola.
/// Aviso permanente: la barra roja del chat (MeetingBar). En iOS no hay notificación persistente de la app que se pueda
/// dejar (las notificaciones locales se borran y no duran mientras graba), así que la barra es el aviso.
@MainActor
final class MeetingRecorder: ObservableObject {
    static let shared = MeetingRecorder()

    /// Está tomando notas (la barra roja del chat).
    @Published private(set) var active = false
    @Published private(set) var paused = false
    /// Por qué está en pausa sin que lo pidieras (una llamada, Siri, otra app). Nil si no.
    @Published private(set) var pauseNote: String?

    private var session: MeetingSession?
    /// El cierre en curso (se espera la última ventana antes de devolver el texto).
    private var closing: Task<Void, Never>?
    private var starting = false
    private var pausedSince: Date?
    private var pausedTotal: TimeInterval = 0
    private var timer: Timer?
    private var interruptionObserver: NSObjectProtocol?
    /// Las llamadas del teléfono (CallKit): solo se consulta, sin delegado. Una llamada del teléfono para la grabación.
    private let callObserver = CXCallObserver()

    private init() {}

    // MARK: - Lo que pide la página (meeting:*)

    /// meeting:start. Nil si empieza; si no, el motivo del rechazo, como en Android: busy, locked, call, nomic, noears, background.
    /// Un fallo del micro al abrirse devuelve «mic» (la página lo muestra como fallo general).
    func start() async -> String? {
        if starting { return "busy" }
        if let session, !session.isEnded { return "busy" }
        starting = true
        defer { starting = false }

        // Solo hay oído local en español e inglés; la lengua es la de la app (como Ears2.appLang de Android).
        let lang = EarsController.supportedLang(L10n.lang())
        let parakeet = EarsPacks.parakeetFits && EarsPacks.installed(.parakeet)
        var ears = false
        if let lang, let kws = EarsPacks.kws(for: lang) {
            ears = EarsPacks.installed(.silero) && EarsPacks.installed(kws)
                && (parakeet || MeetingTranscriber.appleOnDeviceAvailable(lang: lang))
        }
        if MicInput.permission() != .granted {
            _ = await MicInput.ensurePermission()
        }
        let inCall = CallModeController.shared.on || EarsController.shared.conversation
            || callObserver.calls.contains { !$0.hasEnded }
        if let why = MeetingRules.refusal(busy: false, locked: AppLock.shared.isLocked, inCall: inCall,
                                          micGranted: MicInput.permission() == .granted, earsReady: ears,
                                          inForeground: UIApplication.shared.applicationState == .active) {
            return why
        }
        guard let lang else { return "noears" }
        // Sin Parakeet, el oído escribe con el reconocimiento de Apple: hace falta su permiso (y que sea en el teléfono).
        if !parakeet, SFSpeechRecognizer.authorizationStatus() != .authorized {
            guard await AppleSpeechRecognizer.requestSpeechAuthorization() else { return "noears" }
        }

        // El oído se para antes de abrir el micro: el micro es solo de la grabación.
        EarsController.shared.setMeetingHold(true)
        UIDevice.current.isBatteryMonitoringEnabled = true
        let made = MeetingSession(lang: lang, useParakeet: parakeet)
        do {
            try made.start()
        } catch {
            made.stopCapture()
            EarsController.shared.setMeetingHold(false)
            return "mic"
        }
        session = made
        closing = nil
        pausedTotal = 0
        pausedSince = nil
        paused = false
        pauseNote = nil
        active = true
        observeInterruptions()
        startTimer()
        return nil
    }

    /// meeting:pause {on}. Nil si se hizo; si no: none (no hay grabación) o mic (el micro no volvió).
    func setPaused(_ on: Bool) -> String? {
        guard let session, !session.isEnded, closing == nil else { return "none" }
        if on == paused { return nil }
        if on {
            session.pause()
            pausedSince = Date()
            paused = true
        } else {
            do {
                try session.resume()
            } catch {
                _ = end("mic")
                return "mic"
            }
            if let since = pausedSince {
                pausedTotal += Date().timeIntervalSince(since)
            }
            pausedSince = nil
            paused = false
            pauseNote = nil
        }
        CapriBridge.shared.emit("meeting:paused", ["on": on])
        return nil
    }

    /// meeting:stop: para, espera la última ventana y devuelve el texto (que deja de estar en la RAM).
    func stop() async -> (seconds: Int, text: String) {
        guard let session else { return (0, "") }
        if !session.isEnded, let task = end("user") {
            await task.value
        }
        let result = (seconds: session.wallSeconds, text: session.takeText())
        self.session = nil
        return result
    }

    /// meeting:take: lo que hay hasta ahora, sin parar nada (la página se recargó).
    func take() -> (text: String, seq: Int) {
        guard let session else { return ("", 0) }
        return session.snapshot()
    }

    /// meeting:state.
    func state() -> [String: Any] {
        guard let session, !session.isEnded else {
            return ["active": false, "paused": false, "seconds": 0, "chars": 0]
        }
        return ["active": true, "paused": paused, "seconds": session.wallSeconds, "chars": session.chars]
    }

    // MARK: - La barra del chat

    /// Pausa o sigue (el botón de la barra roja).
    func togglePause() {
        _ = setPaused(!paused)
    }

    /// Parar desde la barra roja: el texto queda para la página (como la notificación de Android).
    func requestStop() {
        _ = end("user")
    }

    /// Segundos que se muestran en la barra: sin contar las pausas.
    func recordedSeconds(now: Date) -> Int {
        guard let session else { return 0 }
        var away = pausedTotal
        if let pausedSince {
            away += now.timeIntervalSince(pausedSince)
        }
        return max(0, Int(now.timeIntervalSince(session.startedAt) - away))
    }

    static func clock(_ seconds: Int) -> String {
        String(format: "%02d:%02d", seconds / 60, seconds % 60)
    }

    // MARK: - Cierre

    /// Para la sesión por la razón dada (user, silence, limit, mic, battery, call, locked). Una sola vez.
    @discardableResult
    func end(_ reason: String) -> Task<Void, Never>? {
        if let closing { return closing }
        guard let session, !session.isEnded else { return nil }
        let task = Task { await self.close(session, reason) }
        closing = task
        return task
    }

    private func close(_ session: MeetingSession, _ reason: String) async {
        timer?.invalidate()
        timer = nil
        removeInterruptionObserver()
        session.stopCapture()
        await session.drain()
        session.markEnded()
        // La sesión vuelve a ser la de antes; el oído (si está encendido) la retoma al soltar el micro.
        EarsSession.active = false
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        active = false
        paused = false
        pauseNote = nil
        pausedSince = nil
        closing = nil
        EarsController.shared.setMeetingHold(false)
        CapriBridge.shared.emit("meeting:end", ["reason": reason])
    }

    // MARK: - Vigilancia (cada segundo)

    private func startTimer() {
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.watch() }
        }
    }

    /// Lo que para la grabación sola: el micro, el bloqueo, una llamada (de Capri o del teléfono), el tope, el silencio o la batería.
    private func watch() {
        guard let session, closing == nil, !session.isEnded else { return }
        if let why = session.failure {
            _ = end(why)
            return
        }
        if AppLock.shared.isLocked {
            _ = end("locked")
            return
        }
        if CallModeController.shared.on || EarsController.shared.conversation || callObserver.calls.contains(where: { !$0.hasEnded }) {
            _ = end("call")
            return
        }
        if paused {
            session.markVoice() // la pausa no es silencio
        }
        if let why = MeetingRules.endReason(elapsed: session.wallSeconds, silent: Int(session.silentSeconds), battery: batteryPercent()) {
            _ = end(why)
        }
    }

    private func batteryPercent() -> Int? {
        let level = UIDevice.current.batteryLevel
        guard level >= 0 else { return nil }
        return Int((level * 100).rounded())
    }

    // MARK: - Interrupciones (llamada, Siri, otra app)

    private func observeInterruptions() {
        removeInterruptionObserver()
        interruptionObserver = NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil) { note in
            guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
            Task { @MainActor in MeetingRecorder.shared.interrupted() }
        }
    }

    private func removeInterruptionObserver() {
        if let interruptionObserver {
            NotificationCenter.default.removeObserver(interruptionObserver)
        }
        interruptionObserver = nil
    }

    /// Algo se llevó el audio: la grabación se pausa y avisa. No se reanuda sola: lo decides tú con «Seguir».
    private func interrupted() {
        guard active, !paused, let session, closing == nil, !session.isEnded else { return }
        session.pause()
        pausedSince = Date()
        paused = true
        pauseNote = T("Se interrumpió la grabación (una llamada, Siri u otra app). Toca Seguir para continuar.")
        CapriBridge.shared.emit("meeting:paused", ["on": true])
    }
}
