import AVFoundation
import CapriCore
import Foundation
import Speech

/// Escribe las ventanas con el oído local del teléfono: Parakeet si el teléfono lo tiene, si no el reconocimiento de Apple
/// en el propio teléfono (nunca en la red). Nil = el oído no puede escribir (motivo «mic» en la sesión).
actor MeetingTranscriber {
    private let lang: String
    private let useParakeet: Bool
    private var parakeet: SherpaOnnxOfflineRecognizer?
    private var loaded = false

    init(lang: String, useParakeet: Bool) {
        self.lang = lang
        self.useParakeet = useParakeet
    }

    func transcribe(_ samples: [Float]) async -> String? {
        if useParakeet {
            if !loaded {
                parakeet = EarsEngine.makeParakeet()
                loaded = true
            }
            guard let parakeet else { return nil }
            return parakeet.decode(samples: samples, sampleRate: MeetingRules.rate).text
                .trimmingCharacters(in: .whitespacesAndNewlines)
        }
        return await EarsEngine.appleTranscribe(samples, lang: lang, onDeviceOnly: true)
    }

    /// Si el reconocimiento de Apple puede escribir en el teléfono, sin red, en este idioma.
    static func appleOnDeviceAvailable(lang: String) -> Bool {
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: lang == "en" ? "en-US" : "es-MX")) else {
            return false
        }
        return recognizer.isAvailable && recognizer.supportsOnDeviceRecognition
    }
}

/// Una sesión de notas de clase (1.18): el micro (MeetingCapture), la transcripción y el texto, todo en RAM.
/// No isolada del hilo principal: la transcripción y el micro corren en sus hilos. Lo que la página necesita sale por
/// `meeting:text` (CapriBridge.shared.emit), que puede llamarse desde cualquier hilo.
final class MeetingSession: @unchecked Sendable {
    let startedAt = Date()
    private let lock = NSLock()
    private let transcriber: MeetingTranscriber
    private let capture = MeetingCapture()
    // Protegido por `lock`.
    private var text = ""
    private var seq = 0
    private var inFlight = 0
    private var tasks: [Task<Void, Never>] = []
    private var failed: String?
    private var endedAt: Date?

    init(lang: String, useParakeet: Bool) {
        transcriber = MeetingTranscriber(lang: lang, useParakeet: useParakeet)
        capture.onPiece = { [weak self] piece in self?.submit(piece) }
        capture.onFailure = { [weak self] why in self?.fail(why) }
    }

    // MARK: - Micro

    /// Abre el micro y la sesión de audio de Capri. Lanza si iOS no lo da.
    func start() throws {
        try capture.start()
        EarsSession.active = true // la voz y el dictado vuelven a esta sesión en vez de soltar el micro
    }

    func pause() {
        capture.pause()
    }

    func resume() throws {
        try capture.resume()
    }

    /// Para el micro y entrega lo último. El texto de las ventanas en curso llega con `drain()`.
    func stopCapture() {
        capture.stop()
    }

    var silentSeconds: Double { capture.silentSeconds }

    func markVoice() { capture.markVoice() }

    /// Motivo del fallo del micro o del oído, o nil.
    var failure: String? {
        lock.lock()
        defer { lock.unlock() }
        return failed
    }

    private func fail(_ why: String) {
        lock.lock()
        if failed == nil { failed = why }
        lock.unlock()
    }

    // MARK: - Ventanas

    /// Solo se llama desde el micro (su cola). Si ya hay demasiadas ventanas esperando, la nueva se descarta y se pone a cero.
    private func submit(_ piece: MeetingPiece) {
        lock.lock()
        guard MeetingRules.shouldAccept(inFlight: inFlight) else {
            lock.unlock()
            piece.wipe()
            DiagLog.append(level: "W", text: "meeting: the text is behind, a piece was skipped")
            return
        }
        inFlight += 1
        let transcriber = self.transcriber
        let task = Task { [weak self] in
            let said = await transcriber.transcribe(piece.samples)
            piece.wipe()
            self?.received(said)
        }
        tasks.append(task)
        lock.unlock()
    }

    private func received(_ said: String?) {
        var emitted: (seq: Int, said: String)?
        lock.lock()
        inFlight -= 1
        if let said {
            if !said.isEmpty {
                seq += 1
                text += said + " "
                emitted = (seq, said)
            }
        } else if failed == nil {
            failed = "mic"
        }
        let t = Int(Date().timeIntervalSince(startedAt))
        lock.unlock()
        if let done = emitted {
            CapriBridge.shared.emit("meeting:text", ["seq": done.seq, "t": t, "text": done.said])
        }
    }

    /// Espera a que se escriban las ventanas que quedaban (después de stopCapture).
    func drain() async {
        lock.lock()
        let pending = tasks
        lock.unlock()
        for task in pending {
            await task.value
        }
    }

    // MARK: - Texto y tiempo

    func markEnded() {
        lock.lock()
        endedAt = Date()
        lock.unlock()
    }

    var isEnded: Bool {
        lock.lock()
        defer { lock.unlock() }
        return endedAt != nil
    }

    /// Segundos desde el principio (la pausa cuenta: como MeetingRecorder de Android).
    var wallSeconds: Int {
        lock.lock()
        let end = endedAt ?? Date()
        lock.unlock()
        return max(0, Int(end.timeIntervalSince(startedAt)))
    }

    /// Lo que hay hasta ahora, sin borrarlo (meeting:take).
    func snapshot() -> (text: String, seq: Int) {
        lock.lock()
        defer { lock.unlock() }
        return (text.trimmingCharacters(in: .whitespacesAndNewlines), seq)
    }

    var chars: Int {
        lock.lock()
        defer { lock.unlock() }
        return text.count
    }

    /// Entrega todo el texto y lo borra de la RAM (meeting:stop).
    func takeText() -> String {
        lock.lock()
        defer { lock.unlock() }
        let all = text.trimmingCharacters(in: .whitespacesAndNewlines)
        text = ""
        return all
    }
}
