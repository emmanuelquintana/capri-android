import AVFoundation
import CapriCore
import Speech

enum SpeechRecognitionError: LocalizedError {
    case notAuthorized
    case microphoneDenied
    case unavailable

    var errorDescription: String? {
        switch self {
        case .notAuthorized: return "Sin permiso de reconocimiento de voz"
        case .microphoneDenied: return "Sin permiso de micrófono"
        case .unavailable: return "El reconocimiento de voz no está disponible para este idioma"
        }
    }
}

/// Reconocimiento con Speech.framework: parciales en streaming, on-device si el sistema lo permite.
/// Nunca devuelve texto simulado: sin permisos o sin reconocedor, lanza error.
final class AppleSpeechRecognizer: SpeechRecognizing {
    let events: AsyncStream<SpeechEvent>
    private let continuation: AsyncStream<SpeechEvent>.Continuation
    private let audioEngine = AVAudioEngine()
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?

    init() {
        let pair = AsyncStream<SpeechEvent>.makeStream()
        events = pair.stream
        continuation = pair.continuation
    }

    /// Empieza a escuchar en el locale indicado (p. ej. "es-MX" o "en-US").
    func start(language: String) async throws {
        task?.cancel()
        teardown()
        guard await AppleSpeechRecognizer.requestSpeechAuthorization() else {
            throw SpeechRecognitionError.notAuthorized
        }
        guard await AppleSpeechRecognizer.requestMicrophoneAuthorization() else {
            throw SpeechRecognitionError.microphoneDenied
        }
        guard let speech = SFSpeechRecognizer(locale: Locale(identifier: language)),
              speech.isAvailable else {
            throw SpeechRecognitionError.unavailable
        }

        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        if speech.supportsOnDeviceRecognition {
            req.requiresOnDeviceRecognition = true
        }

        do {
            let audioSession = AVAudioSession.sharedInstance()
            try audioSession.setCategory(.record, mode: .measurement, options: [.duckOthers, .allowBluetooth])
            try audioSession.setActive(true, options: .notifyOthersOnDeactivation)
            MicInput.apply()

            let input = audioEngine.inputNode
            let format = input.outputFormat(forBus: 0)
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak req] buffer, _ in
                req?.append(buffer)
            }
            audioEngine.prepare()
            try audioEngine.start()
        } catch {
            teardown()
            throw error
        }

        recognizer = speech
        request = req
        task = speech.recognitionTask(with: req) { [weak self] result, error in
            guard let self else { return }
            if let result {
                let text = result.bestTranscription.formattedString
                self.continuation.yield(result.isFinal ? .final(text) : .partial(text))
            }
            if let error {
                self.continuation.yield(.error(error.localizedDescription))
            }
            if error != nil || (result?.isFinal ?? false) {
                self.teardown()
            }
        }
    }

    /// Termina la captura; el reconocedor entrega el resultado final después.
    func stop() {
        stopEngine()
        request?.endAudio()
    }

    private func stopEngine() {
        guard audioEngine.isRunning else { return }
        audioEngine.stop()
        audioEngine.inputNode.removeTap(onBus: 0)
        continuation.yield(.endOfSpeech)
    }

    private func teardown() {
        stopEngine()
        task = nil
        request = nil
        recognizer = nil
        if EarsSession.active {
            // Sus oídos siguen escuchando: vuelve a su sesión en vez de soltar el micro.
            EarsSession.restoreIfActive()
        } else {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }

    static func requestSpeechAuthorization() async -> Bool {
        if SFSpeechRecognizer.authorizationStatus() == .authorized {
            return true
        }
        return await withCheckedContinuation { cont in
            SFSpeechRecognizer.requestAuthorization { status in
                cont.resume(returning: status == .authorized)
            }
        }
    }

    static func requestMicrophoneAuthorization() async -> Bool {
        if AVAudioApplication.shared.recordPermission == .granted {
            return true
        }
        return await withCheckedContinuation { cont in
            AVAudioApplication.requestRecordPermission { granted in
                cont.resume(returning: granted)
            }
        }
    }
}
