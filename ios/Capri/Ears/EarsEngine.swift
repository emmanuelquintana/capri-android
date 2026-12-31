import AVFoundation
import Foundation
import Speech

/// El oído neuronal de iPhone: el micrófono (AVAudioEngine), el VAD Silero, el detector de «oye Capri» (sherpa-onnx)
/// y, tras oír su nombre, lo que pides escrito por Parakeet (si el teléfono tiene memoria) o por el reconocimiento de Apple.
/// Todo en el teléfono; nada sale de él. Solo escucha mientras la app está al frente y el chat visible.
final class EarsEngine {
    enum Failure: Error, LocalizedError {
        case notReady
        case micDenied
        case audio(String)
        var errorDescription: String? {
            switch self {
            case .notReady: return "Faltan los modelos del oído neuronal"
            case .micDenied: return "Sin permiso de micrófono"
            case .audio(let why): return "No pude abrir el micrófono: \(why)"
            }
        }
    }

    /// Lo que oyó: la petición completa (con su nombre), o vacío si solo dijo el nombre.
    var onHeard: ((String) -> Void)?
    /// Se oyó el nombre (antes de que acabe de pedir): para mostrar que está atenta.
    var onWake: (() -> Void)?
    /// El motor se apagó porque no pudo volver a abrir el micrófono (en el hilo principal).
    var onFailed: ((String) -> Void)?

    private let lang: String
    private let useParakeet: Bool
    private let queue = DispatchQueue(label: "capri.ears2", qos: .userInitiated)
    private let audio = AVAudioEngine()
    private var converter: AVAudioConverter?
    private var running = false
    private var paused = false
    private var observers: [NSObjectProtocol] = []
    /// Solo en `queue`: verdadero mientras se reabre el micro.
    private var reopening = false

    private var vad: SherpaOnnxVoiceActivityDetectorWrapper?
    private var spotter: SherpaOnnxKeywordSpotterWrapper?
    private var parakeet: SherpaOnnxOfflineRecognizer?

    // estado de la escucha (solo en `queue`)
    private var pending: [Float] = []
    private var history: [Float] = []        // los últimos ~3 s, para traer el nombre al principio de la petición
    private var capture: [Float] = []
    private var capturing = false
    private var captureStartedAt = 0
    private var sawSpeech = false
    private var silentFrames = 0
    private var frameCount = 0
    private var quietUntilFrame = 0
    /// (1.18, modo llamada) Tras hablar Capri, lo que digas se atiende SIN su nombre. Solo en `queue`.
    private var conversation = false
    /// Solo en `queue`: si la captura en curso la pidió su nombre (así se pone «Capri, » a lo que no lo trae).
    private var captureNamed = true
    /// (1.18, interrumpirla) Solo en `queue`: mientras ella habla, el oído no busca su nombre; solo recoge frases (onBarge).
    private var bargeOnly = false
    /// Solo en `queue`: la captura en curso es de interrupción (se transcribe y va a onBarge, no al chat).
    private var captureBarge = false
    /// (1.18, practicar idiomas) Solo en `queue`: el locale que se practica (nil = no). Lo que se oye se transcribe con el
    /// reconocimiento de Apple en el aparato en ese locale, nunca con Parakeet.
    private var practiceLocale: String?
    /// Alguien empieza a hablar en el modo conversación (EarsController cuenta ahí los 3 min de silencio). En el hilo principal.
    var onSpeech: (() -> Void)?
    /// (1.18, interrumpirla) Lo que se oyó mientras ella habla (setBarge): sin nombre, tal cual. En el hilo principal.
    var onBarge: ((String) -> Void)?

    private static let rate = 16_000
    private static let frame = 512
    private static let frameMs = 32
    private static let historyFrames = 94          // ~3 s
    private static let waitSpeechFrames = 70       // ~2.2 s para que empiece a pedir tras decir el nombre
    private static let endSilenceFrames = 28       // ~0.9 s de silencio acaba la petición
    private static let maxCaptureFrames = 440      // ~14 s

    init(lang: String, useParakeet: Bool) {
        self.lang = lang
        self.useParakeet = useParakeet
    }

    var isRunning: Bool { running }

    // MARK: - Arranque y paro

    func start() throws {
        guard !running else { return }
        guard let kws = EarsPacks.kws(for: lang), EarsPacks.installed(.silero), EarsPacks.installed(kws) else { throw Failure.notReady }
        if MicInput.permission() == .denied { throw Failure.micDenied }
        try loadModels(kws: kws)

        do {
            try EarsSession.configure()
        } catch {
            throw Failure.audio(error.localizedDescription)
        }
        try installTap()
        running = true
        EarsSession.active = true
        observeRoute()
        queue.async { [weak self] in self?.resetState() }
    }

    func stop() {
        guard running else { return }
        running = false
        removeObservers()
        audio.inputNode.removeTap(onBus: 0)
        audio.stop()
        // (1.18) la cancelación de eco solo vive mientras ella habla: al parar el motor, se quita
        if audio.inputNode.isVoiceProcessingEnabled { try? audio.inputNode.setVoiceProcessingEnabled(false) }
        EarsSession.active = false
        // el audio de la app vuelve a ser el de antes (solo sonar, mezclándose con lo demás)
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        queue.async { [weak self] in
            self?.vad = nil
            self?.spotter = nil
            self?.parakeet = nil
        }
    }

    /// Vuelve a dejar la sesión de escucha (tras hablar Capri o dictar) y reabre el micro si se cayó.
    func refreshSession() {
        EarsSession.restoreIfActive()
        queue.async { [weak self] in
            guard let self, self.running, !self.audio.isRunning else { return }
            self.recover()
        }
    }

    /// Lee el formato del micro, pone el conversor y el tap, y arranca el motor de audio.
    private func installTap() throws {
        let input = audio.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, let target = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Double(Self.rate), channels: 1, interleaved: false),
              let converter = AVAudioConverter(from: format, to: target) else { throw Failure.audio("formato") }
        self.converter = converter
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
            self?.convert(buffer, target: target)
        }
        audio.prepare()
        do {
            try audio.start()
        } catch {
            input.removeTap(onBus: 0)
            throw Failure.audio(error.localizedDescription)
        }
    }

    // MARK: - Interrupciones y cambios de micro

    /// Llamadas, Siri, audífonos que se conectan o se van: iOS para el motor, y aquí se vuelve a abrir.
    private func observeRoute() {
        removeObservers()
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil) { [weak self] note in
            guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  AVAudioSession.InterruptionType(rawValue: raw) == .ended else { return }
            self?.queue.asyncAfter(deadline: .now() + 0.3) { [weak self] in self?.recover() }
        })
        observers.append(center.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: nil) { [weak self] note in
            guard let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                  let reason = AVAudioSession.RouteChangeReason(rawValue: raw) else { return }
            let relevant: [AVAudioSession.RouteChangeReason] = [.newDeviceAvailable, .oldDeviceUnavailable, .override, .categoryChange, .routeConfigurationChange]
            guard relevant.contains(reason) else { return }
            MicInput.apply()
            self?.queue.async { [weak self] in
                guard let self, self.running, !self.audio.isRunning else { return }
                self.recover()
            }
        })
        observers.append(center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: nil) { [weak self] _ in
            self?.queue.async { [weak self] in self?.recover() }
        })
        observers.append(center.addObserver(forName: .AVAudioEngineConfigurationChange, object: audio, queue: nil) { [weak self] _ in
            self?.queue.async { [weak self] in self?.recover() }
        })
    }

    private func removeObservers() {
        for token in observers {
            NotificationCenter.default.removeObserver(token)
        }
        observers.removeAll()
    }

    /// Vuelve a abrir el micro (solo en `queue`). Si ya lo está reabriendo, no hace nada.
    private func recover() {
        guard running, !reopening else { return }
        reopening = true
        reopen(attempt: 1)
    }

    private func reopen(attempt: Int) {
        guard running else {
            reopening = false
            return
        }
        audio.inputNode.removeTap(onBus: 0)
        audio.stop()
        do {
            try EarsSession.configure()
            try installTap()
            reopening = false
        } catch {
            if attempt < 3 {
                queue.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.reopen(attempt: attempt + 1) }
            } else {
                reopening = false
                fail()
            }
        }
    }

    /// No se pudo volver a abrir el micro: se apaga y se avisa (en el hilo principal).
    private func fail() {
        running = false
        removeObservers()
        audio.inputNode.removeTap(onBus: 0)
        audio.stop()
        EarsSession.active = false
        let message = "No pude volver a abrir el micrófono"
        DispatchQueue.main.async { [weak self] in self?.onFailed?(message) }
    }

    /// En pausa no oye (Capri está hablando o escribiendo, o hay dictado): se descarta lo que llega.
    func setPaused(_ value: Bool) {
        queue.async { [weak self] in
            guard let self else { return }
            self.paused = value
            if value { self.resetState() }
        }
    }

    /// (1.18, interrumpirla hablando) Mientras ella habla: el oído solo recoge frases tuyas (onBarge), sin buscar su nombre,
    /// y la cancelación de eco del micro (procesamiento de voz de AVAudioEngine) se enciende solo entonces. `done` dice, en el
    /// hilo principal, si el teléfono pudo; si no, el oído sigue como antes (sin interrumpir).
    func setBarge(_ on: Bool, done: @escaping (Bool) -> Void) {
        queue.async { [weak self] in
            guard let self else { return }
            self.bargeOnly = on
            self.resetState()
            let ok = self.setVoiceProcessing(on)
            DispatchQueue.main.async { done(ok) }
        }
    }

    /// Solo en `queue`. Reabre el micro con o sin el procesamiento de voz (hay que parar el motor para cambiarlo).
    /// Falso si el teléfono no lo da: entonces el micro queda como antes, sin cancelar eco.
    private func setVoiceProcessing(_ on: Bool) -> Bool {
        guard running else { return false }
        if audio.inputNode.isVoiceProcessingEnabled == on { return true }
        audio.inputNode.removeTap(onBus: 0)
        audio.stop()
        var ok = true
        do {
            try EarsSession.configure()
            try audio.inputNode.setVoiceProcessingEnabled(on)
        } catch {
            ok = false
            try? audio.inputNode.setVoiceProcessingEnabled(false)
        }
        do {
            try installTap()
        } catch {
            // el micro no volvió a abrir: se reintenta como cuando iOS lo cierra
            recover()
            return false
        }
        return ok
    }

    // MARK: - Modelos

    private func loadModels(kws: EarsPackID) throws {
        var vadConfig = sherpaOnnxVadModelConfig(
            sileroVad: sherpaOnnxSileroVadModelConfig(model: EarsPacks.path(.silero, "silero_vad.onnx"), threshold: 0.5,
                                                      minSilenceDuration: 0.3, minSpeechDuration: 0.1, windowSize: 512),
            sampleRate: Int32(Self.rate), numThreads: 1, provider: "cpu")
        vad = SherpaOnnxVoiceActivityDetectorWrapper(config: &vadConfig, buffer_size_in_seconds: 30)

        let keywordsURL = EarsPacks.root.appendingPathComponent(lang == "en" ? "keywords-en.txt" : "keywords-es.txt")
        try? FileManager.default.createDirectory(at: EarsPacks.root, withIntermediateDirectories: true)
        try Self.keywords(for: lang).write(to: keywordsURL, atomically: true, encoding: .utf8)
        var kwsConfig = sherpaOnnxKeywordSpotterConfig(
            featConfig: sherpaOnnxFeatureConfig(sampleRate: Self.rate, featureDim: 80),
            modelConfig: sherpaOnnxOnlineModelConfig(
                tokens: EarsPacks.path(kws, "tokens.txt"),
                transducer: sherpaOnnxOnlineTransducerModelConfig(
                    encoder: EarsPacks.path(kws, "encoder.int8.onnx"),
                    decoder: EarsPacks.path(kws, "decoder.int8.onnx"),
                    joiner: EarsPacks.path(kws, "joiner.int8.onnx")),
                numThreads: 1, provider: "cpu", debug: 0),
            keywordsFile: keywordsURL.path, keywordsScore: 2.0, keywordsThreshold: 0.05)
        spotter = SherpaOnnxKeywordSpotterWrapper(config: &kwsConfig)

        if useParakeet {
            parakeet = Self.makeParakeet()
        }
    }

    /// El reconocedor Parakeet, si está bajado. Lo usan el oído y las notas de clase (MeetingTranscriber): un solo sitio.
    static func makeParakeet() -> SherpaOnnxOfflineRecognizer? {
        guard EarsPacks.installed(.parakeet) else { return nil }
        var asr = sherpaOnnxOfflineRecognizerConfig(
            featConfig: sherpaOnnxFeatureConfig(sampleRate: rate, featureDim: 80),
            modelConfig: sherpaOnnxOfflineModelConfig(
                tokens: EarsPacks.path(.parakeet, "tokens.txt"),
                transducer: sherpaOnnxOfflineTransducerModelConfig(
                    encoder: EarsPacks.path(.parakeet, "encoder.int8.onnx"),
                    decoder: EarsPacks.path(.parakeet, "decoder.int8.onnx"),
                    joiner: EarsPacks.path(.parakeet, "joiner.int8.onnx")),
                numThreads: 2, provider: "cpu", debug: 0, modelType: "nemo_transducer"),
            decodingMethod: "greedy_search")
        return SherpaOnnxOfflineRecognizer(config: &asr)
    }

    /// Las palabras de activación (los mismos que en Android: assets/ears2/keywords-*.txt).
    private static func keywords(for lang: String) -> String {
        if lang == "en" {
            return """
            ▁HE Y ▁CA P RI :2.0 #0.05 @hey_capri
            ▁O K ▁CA P RI :2.0 #0.05 @ok_capri
            ▁HI ▁CA P RI :2.0 #0.05 @hi_capri
            ▁CA P RI :2.0 #0.05 @capri

            """
        }
        return """
        ▁o ye ▁ca p ri :2.0 #0.05 @oye_capri
        ▁he y ▁ca p ri :2.0 #0.05 @hey_capri
        ▁ho la ▁ca p ri :2.0 #0.05 @hola_capri
        ▁ca p ri :2.0 #0.05 @capri
        ▁e y ▁ca p ri :2.0 #0.05 @ey_capri

        """
    }

    // MARK: - Audio

    private func convert(_ buffer: AVAudioPCMBuffer, target: AVAudioFormat) {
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

    private func resetState() {
        pending.removeAll(keepingCapacity: true)
        history.removeAll(keepingCapacity: true)
        capture.removeAll(keepingCapacity: true)
        capturing = false
        captureBarge = false
        sawSpeech = false
        silentFrames = 0
        vad?.reset()
        spotter?.reset()
    }

    private func feed(_ samples: [Float]) {
        guard running, !paused else { return }
        pending.append(contentsOf: samples)
        while pending.count >= Self.frame {
            let frame = Array(pending.prefix(Self.frame))
            pending.removeFirst(Self.frame)
            handle(frame)
        }
    }

    private func handle(_ frame: [Float]) {
        guard let vad, let spotter else { return }
        frameCount += 1
        vad.acceptWaveform(samples: frame)
        while !vad.isEmpty() { vad.pop() } // (la memoria del VAD no crece)
        let speaking = vad.isSpeechDetected()

        if capturing {
            capture.append(contentsOf: frame)
            if speaking {
                sawSpeech = true
                silentFrames = 0
            } else {
                silentFrames += 1
            }
            let waited = frameCount - captureStartedAt
            let done = (sawSpeech && silentFrames >= Self.endSilenceFrames)
                || (!sawSpeech && waited >= Self.waitSpeechFrames)
                || waited >= Self.maxCaptureFrames
            if done { finishCapture(nameOnly: !sawSpeech) }
            return
        }

        history.append(contentsOf: frame)
        let keep = Self.historyFrames * Self.frame
        if history.count > keep { history.removeFirst(history.count - keep) }
        if frameCount < quietUntilFrame { return }

        // (1.18, interrumpirla) ella habla: solo se recoge lo que empiece a decirse (no su nombre ni su propia voz como orden)
        if bargeOnly {
            if speaking {
                capturing = true
                captureStartedAt = frameCount
                sawSpeech = true
                silentFrames = 0
                captureBarge = true
                capture = history
            }
            return
        }

        // (1.18, modo conversación) se empieza a hablar sin su nombre: la petición arranca con lo que se acaba de oír
        if conversation, speaking {
            capturing = true
            captureStartedAt = frameCount
            sawSpeech = true
            silentFrames = 0
            captureNamed = false
            capture = history
            DispatchQueue.main.async { [weak self] in self?.onSpeech?() }
            return
        }

        spotter.acceptWaveform(samples: frame)
        var hit = ""
        while spotter.isReady() {
            spotter.decode()
            let result = spotter.getResult()
            let keyword = result.keyword.trimmingCharacters(in: .whitespaces)
            if !keyword.isEmpty {
                hit = keyword
                spotter.reset()
                break
            }
        }
        guard !hit.isEmpty else { return }
        // «capri» a secas, sin nada delante, es la que más se confunde con ruido: se acepta, pero solo con voz detectada
        if hit == "capri" && !speaking && !sawSpeech { return }
        capturing = true
        captureStartedAt = frameCount
        sawSpeech = speaking
        silentFrames = 0
        captureNamed = true
        capture = history
        DispatchQueue.main.async { [weak self] in self?.onWake?() }
    }

    private func finishCapture(nameOnly: Bool) {
        let samples = capture
        let barge = captureBarge
        captureBarge = false
        capturing = false
        capture.removeAll(keepingCapacity: true)
        history.removeAll(keepingCapacity: true)
        vad?.reset()
        spotter?.reset()
        quietUntilFrame = frameCount + 60 // ~2 s sin oír de nuevo, para no repetirse
        if nameOnly {
            if !barge { DispatchQueue.main.async { [weak self] in self?.onHeard?("") } }
            return
        }
        let lang = self.lang
        let addName = captureNamed
        // (1.18, practicar idiomas) lo que se practica: Apple en el aparato, en su locale (el audio no sale del teléfono)
        if let locale = practiceLocale {
            Task { [weak self] in
                let text = await EarsEngine.appleTranscribe(samples, lang: lang, onDeviceOnly: true, localeId: locale)
                self?.queue.async { self?.practiceHeard(text, barge: barge) }
            }
            return
        }
        if barge {
            if let parakeet {
                let text = parakeet.decode(samples: samples, sampleRate: Self.rate).text.trimmingCharacters(in: .whitespacesAndNewlines)
                deliverBarge(text)
            } else {
                Task { [weak self] in
                    let text = await EarsEngine.appleTranscribe(samples, lang: lang)
                    self?.queue.async { self?.deliverBarge(text) }
                }
            }
            return
        }
        if let parakeet {
            let text = parakeet.decode(samples: samples, sampleRate: Self.rate).text.trimmingCharacters(in: .whitespacesAndNewlines)
            deliver(text, addName: addName)
        } else {
            Task { [weak self] in
                let text = await EarsEngine.appleTranscribe(samples, lang: lang)
                self?.queue.async { self?.deliver(text, addName: addName) }
            }
        }
    }

    /// (1.18) Modo conversación encendido o apagado (en `queue`). Apagado, lo siguiente vuelve a pedir su nombre.
    func setConversation(_ on: Bool) {
        queue.async { [weak self] in
            self?.conversation = on
        }
    }

    /// (1.18, practicar idiomas) El locale que se practica (nil = se acabó). Lo que se oye después va a `onHeard` tal cual,
    /// sin «Capri, », y se transcribe en ese locale (en `queue`).
    func setPractice(_ locale: String?) {
        queue.async { [weak self] in
            guard let self, self.practiceLocale != locale else { return }
            self.practiceLocale = locale
            self.resetState()
        }
    }

    /// (1.18, practicar idiomas) Lo transcrito en la práctica (en `queue`): con barge, es una interrupción; si no, lo que dijiste.
    private func practiceHeard(_ text: String, barge: Bool) {
        if barge {
            deliverBarge(text)
        } else {
            deliver(text, addName: false)
        }
    }

    /// (1.18, interrumpirla) Lo oído mientras ella habla, sin nombre añadido: EarsController decide si es parar o cambiar.
    private func deliverBarge(_ text: String) {
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        DispatchQueue.main.async { [weak self] in self?.onBarge?(clean) }
    }

    private func deliver(_ text: String, addName: Bool = true) {
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        // si el texto no trae su nombre, se le pone (el detector ya oyó que la llamaste); en el modo conversación no hace falta
        let named = clean.lowercased().contains("capri")
        let heard = (named || !addName) ? clean : "Capri, \(clean)"
        DispatchQueue.main.async { [weak self] in self?.onHeard?(heard) }
    }

    // MARK: - Reconocimiento de Apple (teléfonos con poca memoria)

    /// (1.18, practicar idiomas) Si el teléfono reconoce `localeId` en el aparato, sin mandar el audio a Apple, y si el
    /// permiso de voz no está negado. Sin esto la práctica no empieza: el audio no debe salir del teléfono.
    static func practiceOnDevice(_ localeId: String) -> Bool {
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeId)) else { return false }
        let status = SFSpeechRecognizer.authorizationStatus()
        return recognizer.supportsOnDeviceRecognition && status != .denied && status != .restricted
    }

    /// `onDeviceOnly` (notas de clase, práctica): si el teléfono no lo hace en su propio reconocedor, no se manda nada a Apple: "".
    /// `localeId` (práctica) elige el idioma; si no, el de `lang`.
    static func appleTranscribe(_ samples: [Float], lang: String, onDeviceOnly: Bool = false, localeId: String? = nil) async -> String {
        guard await AppleSpeechRecognizer.requestSpeechAuthorization(),
              let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeId ?? (lang == "en" ? "en-US" : "es-MX"))),
              recognizer.isAvailable,
              !onDeviceOnly || recognizer.supportsOnDeviceRecognition,
              let format = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Double(rate), channels: 1, interleaved: false),
              let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)),
              let channel = buffer.floatChannelData?[0] else { return "" }
        for (i, s) in samples.enumerated() { channel[i] = s }
        buffer.frameLength = AVAudioFrameCount(samples.count)
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = false
        if recognizer.supportsOnDeviceRecognition { request.requiresOnDeviceRecognition = true }
        request.append(buffer)
        request.endAudio()
        return await withCheckedContinuation { (cont: CheckedContinuation<String, Never>) in
            var done = false
            recognizer.recognitionTask(with: request) { result, error in
                if done { return }
                if let result, result.isFinal {
                    done = true
                    cont.resume(returning: result.bestTranscription.formattedString)
                } else if error != nil {
                    done = true
                    cont.resume(returning: "")
                }
            }
        }
    }
}
