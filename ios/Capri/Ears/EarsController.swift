import CapriCore
import Foundation
import SwiftUI
import UIKit

/// Manda sobre el oído neuronal en iPhone: el ajuste (encendido o no), la bajada de los modelos, la oferta del
/// arranque y el motor mientras el chat está al frente. Los modelos nunca vienen en la app: se bajan si el usuario quiere.
@MainActor
final class EarsController: ObservableObject {
    static let shared = EarsController()

    @Published private(set) var enabled: Bool
    @Published private(set) var busy = false
    @Published private(set) var progress: Double = 0
    @Published private(set) var lastError: String?
    @Published private(set) var listening = false
    /// Se oyó su nombre y está atenta (para mostrarlo en el chat).
    @Published private(set) var awake = false
    /// Cambia al bajar o borrar modelos: para que las vistas se repinten.
    @Published private(set) var revision = 0
    /// (1.18, modo llamada) Lo que digas se atiende sin su nombre, tras hablar ella. Se apaga solo a los 3 min sin voz.
    @Published private(set) var conversation = false
    /// (1.18, conversación seguida) La ventana está abierta: lo que digas sin su nombre va para ella (ChatView muestra «Te sigo escuchando»).
    @Published private(set) var followUpOpen = false
    /// (1.18, practicar idiomas) El idioma que se practica mientras la práctica tiene el micro (nil = no). Lo oído va a la página.
    private(set) var practiceLocale: String?
    /// (1.18, interrumpirla) Aviso del ajuste cuando el teléfono no puede cancelar su propia voz y se apaga solo. Nil = nada que decir.
    @Published private(set) var bargeInNote: String?
    /// (1.17) La red cuesta (datos del celular): se pregunta antes de bajar los modelos (RootView muestra el aviso).
    @Published var confirmCellular = false
    /// La bajada en curso la pidió «Activar»: dice sus frases (setup.s4 al empezar, s5 al terminar, s6 si falla).
    private var announce = false

    private let defaults = UserDefaults.standard
    private static let onKey = "capri.ears2.on"
    private static let loadingKey = "capri.ears2.loading"
    private static let askAfterKey = "capri.ears2.askAfter"
    private static let neverKey = "capri.ears2.never"

    private var engine: EarsEngine?
    private var downloadTask: Task<Void, Never>?
    private var chatVisible = false
    private var chatBusy = false
    private var holdUntil = Date.distantPast
    private var resumeTask: Task<Void, Never>?
    /// Lo que hace el chat con lo que se oyó.
    var onHeard: ((String) -> Void)?
    private var appLang = "es"
    /// (1.18) Cuenta los 3 min sin que nadie hable en el modo conversación.
    private var idleTask: Task<Void, Never>?
    private static let conversationIdleNanos: UInt64 = 180_000_000_000
    /// (1.18) Avisa a CallModeController cuando el modo conversación se apaga solo (silencio, chat cerrado o error del oído).
    var onConversationEnded: (() -> Void)?
    /// (1.18, practicar idiomas) Lo que se oye durante la práctica (texto y locale): lo manda la página ("practice:heard"), no el chat.
    var onPracticeHeard: ((String, String) -> Void)?
    /// (1.18, practicar idiomas) Cuenta los milisegundos del micro de la práctica (practice:listen).
    private var practiceTask: Task<Void, Never>?
    /// (1.18, modo intérprete: interp:lang) El idioma que se interpreta mientras el modo tiene el micro (nil = no). Lo oído va a la página.
    private(set) var interpLocale: String?
    /// (1.18, modo intérprete) Lo oído durante el modo intérprete (texto y locale): lo manda la página ("interp:heard").
    var onInterpHeard: ((String, String) -> Void)?
    /// (1.18, modo intérprete) Cuenta los 10 min de seguridad del modo intérprete (si nadie lo apaga, se apaga solo).
    private var interpTask: Task<Void, Never>?
    private static let interpreterMaxNanos: UInt64 = 600_000_000_000
    /// (1.18, conversación seguida) La ventana que sigue a su respuesta hablada (se cierra sola o con la petición).
    private var followUpTask: Task<Void, Never>?
    /// Cuándo se tomó la última petición tuya en voz: su respuesta hablada puede abrir la ventana (2 min como mucho).
    private var askedByVoiceAt = Date.distantPast
    /// La respuesta que está sonando se pidió en voz, y su tipo («answer» u otra frase suya).
    private var sayHeardByVoice = false
    private var sayKind = ""
    /// Lo que dice ahora (para que no se oiga a sí misma, y para el signo «?»).
    private var spokenText = ""
    /// (1.18, interrumpirla) Ella está hablando ahora (lo dice VoiceSpeaker), y el oído escucha frases de parar.
    private var herSpeaking = false
    private var herStartedAt = Date.distantPast
    private var bargeActive = false

    private init() {
        enabled = UserDefaults.standard.bool(forKey: Self.onKey)
        // Si la vez anterior la app murió cargando los modelos, se apaga solo y se avisa (el motor no sabe fallar con gracia).
        if UserDefaults.standard.bool(forKey: Self.loadingKey) {
            UserDefaults.standard.set(false, forKey: Self.loadingKey)
            UserDefaults.standard.set(false, forKey: Self.onKey)
            enabled = false
            lastError = "El oído neuronal falló al abrirse y se apagó. Puedes volver a probarlo."
        }
    }

    // MARK: - Idioma y modelos

    /// Solo hay español e inglés: el idioma de la app, o ninguno.
    static func supportedLang(_ settingsLanguage: String) -> String? {
        let base = String(settingsLanguage.lowercased().prefix(2))
        return base == "es" || base == "en" ? base : nil
    }

    func setAppLanguage(_ settingsLanguage: String) {
        let lang = Self.supportedLang(settingsLanguage) ?? "es"
        if lang != appLang {
            appLang = lang
            if engine != nil { restart() }
        }
    }

    var langSupported: Bool { EarsPacks.kws(for: appLang) != nil }
    var wantedPacks: [EarsPackID] { EarsPacks.wanted(for: appLang) }
    var ready: Bool {
        _ = revision
        return wantedPacks.allSatisfy { EarsPacks.installed($0) }
    }
    var needMb: Int {
        _ = revision
        return Int((EarsPacks.totalBytes(wantedPacks.filter { !EarsPacks.installed($0) }) + 999_999) / 1_000_000)
    }
    var anyPresent: Bool {
        _ = revision
        return EarsPacks.anyPresent
    }

    // MARK: - Encender y apagar

    func setEnabled(_ on: Bool) {
        enabled = on
        defaults.set(on, forKey: Self.onKey)
        if on {
            lastError = nil
            refresh()
        } else {
            stopEngine()
        }
    }

    /// (1.17) «Activar» de un solo toque: lo enciende y baja todo lo que necesita (el VAD, el detector de su nombre y, si el
    /// teléfono aguanta, Parakeet; si no, el reconocimiento de Apple, que ya viene en iOS). Con datos del celular pregunta antes.
    func activate() {
        guard langSupported else { return }
        setEnabled(true)
        guard !ready, !busy else { return }
        Task { [weak self] in
            let expensive = await SetupVoice.isExpensive()
            guard let self else { return }
            if expensive { self.confirmCellular = true } else { self.startActivation() }
        }
    }

    /// «Continuar» en el aviso de datos del celular.
    func continueOnCellular() {
        confirmCellular = false
        startActivation()
    }

    /// «Cancelar»: se queda encendido y la bajada espera a tener Wi-Fi (desde Ajustes › Voz).
    func cancelCellular() {
        confirmCellular = false
    }

    private func startActivation() {
        announce = true
        SetupVoice.say("setup.s4")
        download(anyNetwork: true)
    }

    /// Borra los modelos del teléfono y lo apaga.
    func deleteModels() {
        downloadTask?.cancel()
        busy = false
        setEnabled(false)
        EarsPacks.deleteAll()
        revision += 1
    }

    // MARK: - Bajada

    func download(anyNetwork: Bool) {
        guard !busy, langSupported else { return }
        let ids = wantedPacks.filter { !EarsPacks.installed($0) }
        guard !ids.isEmpty else { refresh(); return }
        guard EarsPacks.hasSpace(for: ids) else {
            lastError = "No hay sitio en el teléfono para los modelos."
            return
        }
        busy = true
        progress = 0
        lastError = nil
        let total = max(1, EarsPacks.totalBytes(ids))
        downloadTask = Task { [weak self] in
            var done: Int64 = 0
            do {
                for id in ids {
                    let dir = EarsPacks.dir(id)
                    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                    for item in EarsPacks.items(id) {
                        let target = dir.appendingPathComponent(item.savedAs)
                        let part = dir.appendingPathComponent(item.savedAs + ".part")
                        try? FileManager.default.removeItem(at: part)
                        let base = done
                        let downloader = EarsFileDownloader()
                        try await downloader.download(URL(string: item.url)!, to: part, anyNetwork: anyNetwork) { bytes in
                            Task { @MainActor [weak self] in self?.progress = Double(base + bytes) / Double(total) }
                        }
                        let hash = try Sha256Hex.ofFile(part)
                        guard hash == item.sha256 else {
                            try? FileManager.default.removeItem(at: part)
                            throw NSError(domain: "ears2", code: 1, userInfo: [NSLocalizedDescriptionKey: "Un archivo bajó dañado. Prueba otra vez."])
                        }
                        try? FileManager.default.removeItem(at: target)
                        try FileManager.default.moveItem(at: part, to: target)
                        done += item.bytes
                    }
                    EarsPacks.markInstalled(id)
                }
                await MainActor.run {
                    guard let self else { return }
                    self.busy = false
                    self.progress = 1
                    self.revision += 1
                    self.refresh()
                    if self.announce { SetupVoice.say("setup.s5") }
                    self.announce = false
                }
            } catch {
                await MainActor.run {
                    guard let self else { return }
                    self.busy = false
                    if !(error is CancellationError) {
                        self.lastError = error.localizedDescription
                        if self.announce { SetupVoice.say("setup.s6") }
                    }
                    self.announce = false
                    self.revision += 1
                }
            }
        }
    }

    func cancelDownload() {
        downloadTask?.cancel()
    }

    // MARK: - El motor

    /// El chat está (o no) al frente; solo escucha entonces.
    func setChatVisible(_ visible: Bool) {
        chatVisible = visible
        refresh()
    }

    /// El chat está ocupado (Capri contesta o hay dictado): en pausa, y un rato más para no oírse a sí misma.
    func setChatBusy(_ value: Bool) {
        if chatBusy && !value {
            holdUntil = Date().addingTimeInterval(6)
            // Capri (o el dictado) soltó la sesión de audio: el oído la vuelve a tomar.
            engine?.refreshSession()
            resumeTask?.cancel()
            resumeTask = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 6_200_000_000)
                guard !Task.isCancelled else { return }
                self?.applyPause()
            }
        }
        chatBusy = value
        applyPause()
    }

    private func applyPause() {
        // (1.18) mientras ella habla con «interrumpirla» activo, el oído escucha; si no, no se oye a sí misma (y en la llamada,
        // la pausa sigue como antes). La espera de 6 s no corta una ventana abierta.
        let barging = bargeActive && herSpeaking
        let heldByHer = herSpeaking && !conversation
        let hold = Date() < holdUntil && !followUpOpen
        engine?.setPaused(!barging && (chatBusy || heldByHer || hold))
    }

    // MARK: - Modo conversación (1.18, modo llamada)

    /// Enciende el modo conversación: lo siguiente que digas se atiende sin su nombre. Devuelve false si el oído no está
    /// activado y listo (o el chat no está al frente), para que la página lo diga.
    func setConversation(_ on: Bool) -> Bool {
        guard on else {
            dropConversation()
            return false
        }
        if conversation { return true }
        refresh()
        guard engine != nil else { return false }
        endPractice() // (1.18) la llamada toma el micro: la práctica lo suelta
        endInterpreter() // (1.18) y el modo intérprete también
        closeFollowUp() // (1.18) en la llamada no hay ventana: lo que digas se atiende siempre
        conversation = true
        syncConversation()
        armIdle()
        return true
    }

    /// (1.18) El oído atiende sin su nombre mientras dura el modo conversación (la llamada), la ventana de conversación seguida,
    /// la práctica de idiomas o el modo intérprete.
    private func syncConversation() {
        engine?.setConversation(conversation || followUpOpen || practiceLocale != nil || interpLocale != nil)
    }

    // MARK: - Práctica de idiomas (1.18: PracticeHandlers.swift)

    /// Abre el micro para practicar `locale` durante `ms` (lo pide practice:listen). False si el oído no está listo.
    /// Si la llamada ya tiene el micro, no se toma: se atiende como siempre y la práctica no cambia nada.
    func startPractice(locale: String, ms: Int) -> Bool {
        if conversation { return true }
        endInterpreter() // (1.18) la práctica toma el micro: el intérprete lo suelta
        refresh()
        guard engine != nil else { return false }
        practiceLocale = locale
        engine?.setPractice(locale)
        syncConversation()
        practiceTask?.cancel()
        practiceTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(ms) * 1_000_000)
            guard !Task.isCancelled else { return }
            self?.endPractice()
        }
        return true
    }

    /// Suelta el micro de la práctica (ms = 0, o se acabó el tiempo): el oído vuelve a como estaba.
    func endPractice() {
        practiceTask?.cancel()
        practiceTask = nil
        guard practiceLocale != nil else { return }
        practiceLocale = nil
        engine?.setPractice(nil)
        syncConversation()
    }

    // MARK: - Modo intérprete (1.18: InterpreterHandlers.swift)

    /// Abre el micro para interpretar `locale` (lo pide interp:lang). False si la llamada tiene el micro o el oído no está listo.
    /// Usa el mismo cambio de idioma que la práctica; lo oído va a `onInterpHeard` sin su nombre. Se apaga solo a los 10 min.
    func startInterpreter(locale: String) -> Bool {
        if conversation { return false }
        refresh()
        guard engine != nil else { return false }
        endPractice()
        interpLocale = locale
        engine?.setPractice(locale)
        syncConversation()
        interpTask?.cancel()
        interpTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: Self.interpreterMaxNanos)
            guard !Task.isCancelled else { return }
            self?.endInterpreter()
        }
        return true
    }

    /// Suelta el micro del modo intérprete (tag vacío, se acabó el tiempo, o llamada): el oído vuelve a como estaba.
    func endInterpreter() {
        interpTask?.cancel()
        interpTask = nil
        guard interpLocale != nil else { return }
        interpLocale = nil
        engine?.setPractice(nil)
        syncConversation()
    }

    /// (1.18, modo intérprete) Sin oído no hay intérprete: el locale se suelta sin avisar a nadie.
    private func dropInterpreter() {
        interpTask?.cancel()
        interpTask = nil
        interpLocale = nil
    }

    /// Cada voz (la de ella o la tuya) lo mantiene vivo: si nadie habla 3 min, se apaga.
    private func armIdle() {
        idleTask?.cancel()
        idleTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: Self.conversationIdleNanos)
            guard !Task.isCancelled else { return }
            self?.dropConversation()
        }
    }

    /// (1.18, practicar idiomas) Sin oído no hay práctica: el micro y el idioma se sueltan sin avisar a nadie.
    private func dropPractice() {
        practiceTask?.cancel()
        practiceTask = nil
        practiceLocale = nil
    }

    /// Apaga el modo conversación (el oído sigue escuchando con su nombre) y avisa a CallModeController.
    private func dropConversation() {
        guard conversation else { return }
        conversation = false
        idleTask?.cancel()
        idleTask = nil
        syncConversation()
        onConversationEnded?()
    }

    /// (1.18, notas de clase) Mientras Capri toma notas, el oído está parado del todo: el micro es de la grabación, y lo
    /// que se oye no es orden (ni «Capri, …», ni modo llamada). MeetingRecorder lo enciende y lo apaga.
    private(set) var meetingHeld = false

    func setMeetingHold(_ on: Bool) {
        meetingHeld = on
        if on {
            stopEngine()
        } else {
            refresh()
        }
    }

    private func refresh() {
        if enabled, chatVisible, ready, langSupported, engine == nil, !meetingHeld {
            startEngine()
        } else if (!enabled || !chatVisible), engine != nil {
            stopEngine()
        }
    }

    private func restart() {
        stopEngine()
        refresh()
    }

    private func startEngine() {
        let lang = appLang
        let useParakeet = EarsPacks.parakeetFits && EarsPacks.installed(.parakeet)
        let engine = EarsEngine(lang: lang, useParakeet: useParakeet)
        engine.onWake = { [weak self] in
            Task { @MainActor in self?.awake = true }
        }
        engine.onHeard = { [weak self] text in
            Task { @MainActor in
                guard let self else { return }
                self.awake = false
                if self.conversation { self.armIdle() }
                // (1.18, practicar idiomas) lo que se practica es de la página: no pasa por el chat ni por la ventana
                if let locale = self.practiceLocale {
                    if !text.isEmpty { self.onPracticeHeard?(text, locale) }
                    return
                }
                // (1.18, modo intérprete) lo oído también es de la página ("interp:heard"), sin pasar por el chat
                if let locale = self.interpLocale {
                    if !text.isEmpty { self.onInterpHeard?(text, locale) }
                    return
                }
                // (1.18) la ventana de conversación seguida: una petición sin su nombre, o «gracias» que la cierra en silencio
                guard let heard = self.throughFollowUp(text) else { return }
                if !heard.isEmpty { self.askedByVoiceAt = Date() }
                self.onHeard?(heard)
            }
        }
        // (1.18, interrumpirla) lo que se oye mientras ella habla: parar o cambiar de tema (bargeHeard)
        engine.onBarge = { [weak self] text in
            Task { @MainActor in self?.bargeHeard(text) }
        }
        engine.onSpeech = { [weak self] in
            Task { @MainActor in
                guard let self, self.conversation else { return }
                self.armIdle()
            }
        }
        engine.onFailed = { [weak self, weak engine] message in
            Task { @MainActor in
                guard let self, let engine, self.engine === engine else { return }
                self.listening = false
                self.awake = false
                self.lastError = message
                self.engine = nil
                self.dropPractice()
                self.dropInterpreter()
                self.dropConversation()
                self.closeFollowUp()
                self.bargeActive = false
            }
        }
        self.engine = engine
        defaults.set(true, forKey: Self.loadingKey)
        Task.detached { [weak self] in
            do {
                try engine.start()
                await MainActor.run {
                    self?.defaults.set(false, forKey: Self.loadingKey)
                    self?.listening = true
                    self?.applyPause()
                }
            } catch {
                await MainActor.run {
                    guard let self else { return }
                    self.defaults.set(false, forKey: Self.loadingKey)
                    self.engine = nil
                    self.dropPractice()
                    self.dropInterpreter()
                    self.dropConversation()
                    self.closeFollowUp()
                    self.bargeActive = false
                    self.listening = false
                    self.lastError = error.localizedDescription
                }
            }
        }
    }

    private func stopEngine() {
        dropPractice()
        dropInterpreter()
        dropConversation()
        closeFollowUp()
        bargeActive = false
        engine?.stop()
        engine = nil
        listening = false
        awake = false
    }

    // MARK: - Conversación seguida y interrumpirla (1.18: FollowUp.swift, BargeIn.swift)

    /// Ajuste «Interrumpirla hablando» (bargeIn). Apagado por defecto en iPhone: hay que probarlo en un teléfono real.
    private var bargeOn: Bool { AppConfig.shared.flag("bargeIn", false) }

    /// La pantalla encendida, aproximado a «la app está al frente» (con el chat abierto, el oído solo escucha así).
    private var screenOn: Bool { UIApplication.shared.applicationState == .active }

    /// Lo que se oyó (ya sin su nombre si la ventana está abierta): parar la ventana si llegó una petición, o cerrarla en
    /// silencio con «gracias»/«nada». Lo que no parece para ella se descarta y la ventana sigue. Devuelve lo que va al chat, o nil.
    private func throughFollowUp(_ text: String) -> String? {
        guard followUpOpen, !conversation, !text.isEmpty else { return text }
        // su nombre: es una orden, como siempre (no pasa por el filtro de la ventana)
        if text.lowercased().contains("capri") {
            closeFollowUp()
            return text
        }
        if FollowUp.isDismiss(text) {
            closeFollowUp()
            DiagLog.append(level: "I", text: "ears: follow-up closed") // (nunca las palabras)
            return nil
        }
        guard FollowUp.accepts(text, ownSpoken: spokenText) else { return nil }
        closeFollowUp()
        return text
    }

    /// Abre la ventana: lo siguiente que digas, sin su nombre, durante `ms`. Solo si el oído está escuchando.
    private func openFollowUp(_ ms: Int) {
        guard engine != nil else { return }
        followUpTask?.cancel()
        followUpOpen = true
        DiagLog.append(level: "I", text: "ears: follow-up window open (\(ms) ms)") // (nunca las palabras)
        syncConversation()
        applyPause()
        followUpTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(ms) * 1_000_000)
            guard !Task.isCancelled else { return }
            self?.closeFollowUp()
        }
    }

    /// La ventana se cierra: llegó su petición, se acabó el tiempo, o el oído se para (pantalla, chat, llamada).
    private func closeFollowUp() {
        followUpTask?.cancel()
        followUpTask = nil
        guard followUpOpen else { return }
        followUpOpen = false
        syncConversation()
        applyPause()
    }

    /// (1.18) VoiceSpeaker avisa de su voz: empieza («VOICE_STARTED»), acaba («VOICE_FINISHED») o se corta (las demás).
    /// Así sabe si de verdad habló, en vez de inferirlo por el tiempo: la ventana solo sigue a una respuesta hablada.
    func herVoice(state: String, kind: String, text: String) {
        switch state {
        case "VOICE_STARTED":
            herSpeaking = true
            herStartedAt = Date()
            spokenText = text
            sayKind = kind
            // una respuesta a una petición hecha en voz hace 2 min como mucho
            sayHeardByVoice = kind == "answer" && Date().timeIntervalSince(askedByVoiceAt) < 120
            if kind == "answer" { askedByVoiceAt = .distantPast }
            if bargeOn && !conversation && listening { startBarge() }
        case "VOICE_FINISHED":
            herSpeaking = false
            endBarge()
            let byVoice = sayHeardByVoice
            sayHeardByVoice = false
            // (1.18, practicar idiomas) durante la práctica no se abre la ventana: el micro ya es suyo
            let ms = practiceLocale != nil ? 0 : FollowUp.answerMs(setting: AppConfig.shared.string("followUp"), lastSpoken: spokenText,
                                       answer: sayKind == "answer", askedByVoice: byVoice,
                                       live: conversation, screenOn: screenOn, restricted: false)
            if ms > 0 { openFollowUp(ms) }
        default:
            // cortada o con error: no hay ventana
            herSpeaking = false
            sayHeardByVoice = false
            endBarge()
        }
        applyPause()
    }

    /// Mientras ella habla: el oído escucha frases de parar (sin pausa), con la cancelación de eco del micro encendida.
    private func startBarge() {
        guard let engine, listening else { return }
        bargeActive = true
        engine.setBarge(true) { [weak self] ok in
            guard let self, !ok else { return }
            self.bargeUnavailable()
        }
    }

    private func endBarge() {
        guard bargeActive else { return }
        bargeActive = false
        engine?.setBarge(false) { _ in }
    }

    /// El teléfono no puede cancelar su propia voz: «interrumpirla» se apaga y el ajuste lo dice.
    private func bargeUnavailable() {
        AppConfig.shared.set("bargeIn", false)
        bargeInNote = T("Este teléfono no puede cancelar su propia voz, así que «Interrumpirla hablando» se quedó apagado.")
        endBarge()
    }

    /// Lo oído mientras ella habla: «para»-estilo la calla; «mejor otra cosa»-estilo la calla y abre la ventana.
    private func bargeHeard(_ text: String) {
        guard herSpeaking, bargeActive else { return }
        let elapsed = Int(Date().timeIntervalSince(herStartedAt) * 1000)
        let kind = BargeIn.classify(text, spoken: spokenText, elapsedMs: elapsed)
        if kind == .none { return }
        let word = kind == .change ? "change" : "stop"
        DiagLog.append(level: "I", text: "ears: she was interrupted (\(word))") // (nunca las palabras)
        VoiceHandlers.speaker.stopCurrent()
        if kind == .change {
            let ms = FollowUp.changeMs(setting: AppConfig.shared.string("followUp"), lastSpoken: spokenText,
                                       live: conversation, screenOn: screenOn, restricted: false)
            if ms > 0 { openFollowUp(ms) }
        }
    }

    /// Lo que pone el ajuste «Interrumpirla hablando» (Ajustes › Voz › Sus oídos): quita el aviso de antes.
    func setBargeIn(_ on: Bool) {
        bargeInNote = nil
        AppConfig.shared.set("bargeIn", on)
    }

    // MARK: - Oferta del arranque

    /// En iPhone no había oídos antes: se ofrece una vez, y solo si el idioma es español o inglés.
    func shouldOffer() -> Bool {
        guard langSupported, !enabled else { return false }
        if defaults.bool(forKey: Self.neverKey) { return false }
        let after = defaults.double(forKey: Self.askAfterKey)
        return after == 0 || Date().timeIntervalSince1970 >= after
    }

    func offerLater() {
        defaults.set(Date().addingTimeInterval(7 * 86_400).timeIntervalSince1970, forKey: Self.askAfterKey)
    }

    func offerNever() {
        defaults.set(true, forKey: Self.neverKey)
    }

    /// «Sí, bajarlo»: lo enciende y baja todo (con aviso si es con datos del celular).
    func offerAccepted() {
        activate()
    }

    /// (1.17) ¿Se sugiere encenderlo en el aviso de ajustes recomendados? Idioma con oído, apagado y sin «No, gracias».
    var recommendable: Bool {
        langSupported && !enabled && !defaults.bool(forKey: Self.neverKey)
    }
}
