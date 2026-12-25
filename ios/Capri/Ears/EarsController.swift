import CapriCore
import Foundation
import SwiftUI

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
        engine?.setPaused(chatBusy || Date() < holdUntil)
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
        guard let engine else { return false }
        engine.setConversation(true)
        conversation = true
        armIdle()
        return true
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

    /// Apaga el modo conversación (el oído sigue escuchando con su nombre) y avisa a CallModeController.
    private func dropConversation() {
        guard conversation else { return }
        conversation = false
        idleTask?.cancel()
        idleTask = nil
        engine?.setConversation(false)
        onConversationEnded?()
    }

    private func refresh() {
        if enabled, chatVisible, ready, langSupported, engine == nil {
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
                self.onHeard?(text)
            }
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
                self.dropConversation()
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
                    self.dropConversation()
                    self.listening = false
                    self.lastError = error.localizedDescription
                }
            }
        }
    }

    private func stopEngine() {
        dropConversation()
        engine?.stop()
        engine = nil
        listening = false
        awake = false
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
