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
            if !ready { download(anyNetwork: false) }
            refresh()
        } else {
            stopEngine()
        }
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
                }
            } catch {
                await MainActor.run {
                    guard let self else { return }
                    self.busy = false
                    if !(error is CancellationError) {
                        self.lastError = error.localizedDescription
                    }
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
                self.onHeard?(text)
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
                    self.listening = false
                    self.lastError = error.localizedDescription
                }
            }
        }
    }

    private func stopEngine() {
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

    /// «Sí, bajarlo»: lo enciende y baja con Wi-Fi.
    func offerAccepted() {
        setEnabled(true)
    }
}
