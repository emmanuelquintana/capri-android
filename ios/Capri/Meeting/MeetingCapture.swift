import AVFoundation
import CapriCore
import Foundation

/// Una ventana de sonido en RAM (hasta 25 s). Es la única dueña de sus muestras: al terminar de transcribirla se pone a cero.
/// Nunca se escribe en un archivo, una caché ni la red.
final class MeetingPiece: @unchecked Sendable {
    private(set) var samples: [Float]

    init(_ samples: [Float]) {
        self.samples = samples
    }

    func wipe() {
        MeetingRules.zero(&samples, samples.count)
    }
}

/// El micrófono de las notas de clase (1.18). Captura a 16 kHz mono, corta ventanas y las entrega a la sesión (MeetingSession).
/// No está aislada en el hilo principal (como EarsEngine): su trabajo va en su propia cola, y no espera a nadie.
/// Usa la sesión de audio de Capri (EarsSession.configure, playAndRecord), así que sigue con la app en segundo plano mientras
/// iOS la deje (UIBackgroundModes audio, ya en Info.plist). Lo que no sea voz no se transcribe.
final class MeetingCapture {
    enum Failure: Error { case mic }

    /// Una ventana con voz, lista para transcribir. Se llama desde la cola de audio.
    var onPiece: ((MeetingPiece) -> Void)?
    /// El micro se cayó y no volvió a abrirse (motivo «mic»). Se llama desde la cola de audio.
    var onFailure: ((String) -> Void)?

    private let queue = DispatchQueue(label: "capri.meeting.audio", qos: .userInitiated)
    private let engine = AVAudioEngine()
    private let lock = NSLock()
    /// Último momento con voz (reloj del sistema). Protegido por `lock`.
    private var lastVoice = ProcessInfo.processInfo.systemUptime

    // Solo en `queue` (converter lo fija open(), que también corre allí).
    private var converter: AVAudioConverter?
    private var window: [Float] = []
    private var running = false
    private var observer: NSObjectProtocol?

    /// Segundos seguidos sin voz.
    var silentSeconds: Double {
        lock.lock()
        defer { lock.unlock() }
        return ProcessInfo.processInfo.systemUptime - lastVoice
    }

    /// Cuenta como voz desde ahora (la pausa no es silencio).
    func markVoice() {
        lock.lock()
        lastVoice = ProcessInfo.processInfo.systemUptime
        lock.unlock()
    }

    /// Abre el micro y empieza a cortar ventanas. Lanza si iOS no lo da.
    func start() throws {
        try queue.sync {
            try self.open()
            self.running = true
            self.observeConfiguration()
        }
    }

    /// Pausa: lo oído hasta ahora se entrega (si tiene voz) y el micro se suelta.
    func pause() {
        queue.sync {
            self.flush()
            self.halt()
        }
    }

    /// Vuelve a abrir el micro tras una pausa.
    func resume() throws {
        try queue.sync {
            try self.open()
            self.running = true
        }
    }

    /// Para del todo: entrega lo último, suelta el micro y deja de observar.
    func stop() {
        queue.sync {
            self.flush()
            self.halt()
            self.unobserveConfiguration()
        }
    }

    // MARK: - Micro (solo en `queue`)

    private func open() throws {
        try EarsSession.configure()
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0,
              let target = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Double(MeetingRules.rate), channels: 1, interleaved: false),
              let made = AVAudioConverter(from: format, to: target) else {
            throw Failure.mic
        }
        converter = made
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
            self?.convert(buffer, to: target)
        }
        engine.prepare()
        do {
            try engine.start()
        } catch {
            input.removeTap(onBus: 0)
            throw Failure.mic
        }
    }

    private func halt() {
        running = false
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
    }

    /// El motor se para cuando cambia la ruta del audio (un auricular, otra app): se vuelve a abrir, hasta 3 veces.
    private func observeConfiguration() {
        unobserveConfiguration()
        observer = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) { [weak self] _ in
            self?.queue.async { [weak self] in self?.reopen(attempt: 1) }
        }
    }

    private func unobserveConfiguration() {
        if let observer {
            NotificationCenter.default.removeObserver(observer)
        }
        observer = nil
    }

    private func reopen(attempt: Int) {
        guard running else { return }
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        do {
            try open()
        } catch {
            if attempt < 3 {
                queue.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.reopen(attempt: attempt + 1) }
            } else {
                running = false
                onFailure?("mic")
            }
        }
    }

    // MARK: - Audio (el hilo de audio convierte; la cola corta)

    /// Hilo de audio: pasa el búfer a 16 kHz mono y lo manda a la cola.
    private func convert(_ buffer: AVAudioPCMBuffer, to target: AVAudioFormat) {
        guard let converter else { return }
        let ratio = target.sampleRate / buffer.format.sampleRate
        let capacity = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 32
        guard let out = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: capacity) else { return }
        var supplied = false
        var error: NSError?
        converter.convert(to: out, error: &error) { _, status in
            if supplied {
                status.pointee = .noDataNow
                return nil
            }
            supplied = true
            status.pointee = .haveData
            return buffer
        }
        guard error == nil, out.frameLength > 0, let data = out.floatChannelData?[0] else { return }
        let samples = Array(UnsafeBufferPointer(start: data, count: Int(out.frameLength)))
        queue.async { [weak self] in self?.feed(samples) }
    }

    /// Solo en `queue`: llena la ventana; al llegar a 25 s la corta en el momento más callado de sus últimos 3 s.
    private func feed(_ samples: [Float]) {
        guard running else { return }
        var i = 0
        while i < samples.count {
            let room = MeetingRules.windowSamples - window.count
            let take = min(samples.count - i, room)
            window.append(contentsOf: samples[i..<(i + take)])
            i += take
            if window.count == MeetingRules.windowSamples {
                let cut = MeetingRules.cutAt(window, n: window.count)
                let head = Array(window[0..<cut])
                MeetingRules.zero(&window, cut)
                window.removeFirst(cut)
                hand(head)
            }
        }
    }

    /// Solo en `queue`: lo que tiene voz pasa a la sesión; el silencio se descarta (y cuenta para los 15 min).
    private func hand(_ piece: [Float]) {
        guard piece.count >= MeetingRules.minPieceSamples, MeetingRules.isVoiced(piece) else { return }
        markVoice()
        onPiece?(MeetingPiece(piece))
    }

    /// Solo en `queue`: lo que queda en la ventana, al parar o pausar.
    private func flush() {
        guard !window.isEmpty else { return }
        let rest = window
        window = []
        hand(rest)
    }
}
