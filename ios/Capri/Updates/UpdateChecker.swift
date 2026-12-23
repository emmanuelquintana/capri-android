import Foundation
import UIKit

/// Comprueba si hay una versión nueva de Capri para iOS.
///
/// Lee las releases de GitHub (etiquetas `ios-v*`), compara la versión instalada con la más nueva y, si hay
/// una mayor, la deja en `available`. iOS no permite que una app se reinstale a sí misma: el aviso lleva a
/// SideStore (que instala la actualización y renueva la firma) o a la página de la release.
@MainActor
final class UpdateChecker: ObservableObject {
    static let shared = UpdateChecker()

    /// Una versión publicada más nueva que la instalada.
    struct Release: Equatable {
        let version: String
        let notes: String
        let pageURL: URL
        let downloadURL: URL?
    }

    /// Catálogo de SideStore/AltStore publicado en la rama `ios-source` (lo genera scripts/ios/make_source.py).
    static let sourceURL = URL(string: "https://raw.githubusercontent.com/emmanuelquintana/capri-android/ios-source/ios-source.json")!
    static let releasesPageURL = URL(string: "https://github.com/emmanuelquintana/capri-android/releases")!

    private static let releasesAPI = URL(string: "https://api.github.com/repos/emmanuelquintana/capri-android/releases?per_page=100")!
    private static let tagPrefix = "ios-v"
    private static let ipaName = "Capri-iOS-Sideload.ipa"
    private static let minInterval: TimeInterval = 3 * 60 * 60
    private static let lastCheckKey = "capri.update.lastCheck"
    private static let queryValueAllowed = CharacterSet(
        charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~"
    )

    /// Versión instalada (CFBundleShortVersionString), p. ej. «0.1.0».
    static var currentVersion: String {
        (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "0.0.0"
    }

    /// Versión más nueva publicada, o nil si no hay ninguna o la instalada está al día.
    @Published private(set) var available: Release?
    /// true mientras se consulta GitHub.
    @Published private(set) var checking = false
    /// Mensaje de la última consulta fallida; nil si la última fue bien.
    @Published private(set) var lastError: String?
    /// «Más tarde»: oculta el aviso hasta el próximo arranque (no se guarda en disco).
    @Published private(set) var dismissed = false
    /// La beta más nueva (canal de Emma), o nil si el canal está bloqueado, apagado o al día.
    @Published private(set) var beta: BetaRelease?

    private let defaults: UserDefaults
    private let session: URLSession

    init(defaults: UserDefaults = .standard, session: URLSession = .shared) {
        self.defaults = defaults
        self.session = session
    }

    /// Consulta GitHub. Sin `force`, no vuelve a consultar antes de 3 horas desde la última consulta correcta.
    func check(force: Bool = false) async {
        if checking { return }
        checking = true
        defer { checking = false }
        // La beta no se limita por las 3 horas: el manifiesto es pequeño y solo existe si Emma desbloqueó el canal.
        await refreshBeta()
        if !force,
           let last = defaults.object(forKey: UpdateChecker.lastCheckKey) as? Date,
           Date().timeIntervalSince(last) < UpdateChecker.minInterval {
            return
        }
        do {
            var request = URLRequest(url: UpdateChecker.releasesAPI)
            request.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
            request.timeoutInterval = 15
            let (data, response) = try await session.data(for: request)
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard code == 200 else {
                lastError = code == 403 || code == 429
                    ? "GitHub limita las consultas desde esta conexión (código \(code)); prueba en unos minutos"
                    : "GitHub respondió con el código \(code)"
                return
            }
            let decoder = JSONDecoder()
            decoder.keyDecodingStrategy = .convertFromSnakeCase
            let releases = try decoder.decode([GHRelease].self, from: data)
            available = UpdateChecker.newerRelease(in: releases, than: UpdateChecker.currentVersion)
            defaults.set(Date(), forKey: UpdateChecker.lastCheckKey)
            lastError = nil
        } catch {
            lastError = "No hay conexión con GitHub"
        }
    }

    /// «Más tarde»: el aviso no vuelve a mostrarse hasta el próximo arranque.
    func dismissForLaunch() {
        dismissed = true
    }

    /// Vuelve a mirar la beta (al desbloquear, al cambiar el interruptor o al olvidar el código).
    func refreshBeta() async {
        beta = await Beta.latest()
    }

    /// Texto de estado para la pantalla de Novedades, p. ej. «Versión 0.1.0 · al día».
    func status() -> String {
        if checking { return "Buscando actualizaciones…" }
        if let release = available { return "Hay una versión nueva: \(release.version)" }
        if let error = lastError { return "No pude comprobarlo: \(error)" }
        return "Versión \(UpdateChecker.currentVersion) · al día"
    }

    /// Abre el catálogo en SideStore; si no está instalada, prueba AltStore; si tampoco, abre la página de la release.
    func openInSideStore() {
        let encoded = UpdateChecker.sourceURL.absoluteString
            .addingPercentEncoding(withAllowedCharacters: UpdateChecker.queryValueAllowed) ?? ""
        let candidates = ["sidestore", "altstore"].compactMap { URL(string: "\($0)://source?url=\(encoded)") }
        tryOpen(candidates, index: 0)
    }

    /// Abre la página de la release (o la lista de releases si todavía no hay una más nueva).
    func openReleasePage() {
        let url = available?.pageURL ?? UpdateChecker.releasesPageURL
        UIApplication.shared.open(url, options: [:], completionHandler: nil)
    }

    private func tryOpen(_ candidates: [URL], index: Int) {
        guard index < candidates.count else {
            openReleasePage()
            return
        }
        UIApplication.shared.open(candidates[index], options: [:]) { [weak self] opened in
            if opened { return }
            Task { @MainActor in
                self?.tryOpen(candidates, index: index + 1)
            }
        }
    }

    /// La release más nueva (no borrador, etiqueta `ios-v…`) si es mayor que `current`.
    private static func newerRelease(in releases: [GHRelease], than current: String) -> Release? {
        guard let installed = UpdateVersion(current) else { return nil }
        var best: (version: UpdateVersion, text: String, release: GHRelease)?
        for item in releases where item.draft != true && item.tagName.hasPrefix(tagPrefix) {
            let text = String(item.tagName.dropFirst(tagPrefix.count))
            guard let candidate = UpdateVersion(text) else { continue }
            if let current = best, !(candidate > current.version) { continue }
            best = (candidate, text, item)
        }
        guard let found = best, found.version > installed else { return nil }
        let ipa = found.release.assets?.first(where: { $0.name == ipaName })?.browserDownloadUrl
        return Release(
            version: found.text,
            notes: (found.release.body ?? "").trimmingCharacters(in: .whitespacesAndNewlines),
            pageURL: found.release.htmlUrl ?? releasesPageURL,
            downloadURL: ipa
        )
    }
}

/// Campos de la API de GitHub que usamos (con convertFromSnakeCase).
private struct GHRelease: Decodable {
    let tagName: String
    let body: String?
    let htmlUrl: URL?
    let draft: Bool?
    let assets: [GHAsset]?
}

private struct GHAsset: Decodable {
    let name: String
    let browserDownloadUrl: URL
}

/// Versión semántica sencilla: núcleo numérico (X.Y.Z) y sufijo de prerelease (alpha.1, beta.2…).
/// Sin sufijo gana a con sufijo: 1.0.0 > 1.0.0-beta.1.
private struct UpdateVersion: Comparable {
    let core: [Int]
    let pre: [String]

    init?(_ raw: String) {
        var text = raw.trimmingCharacters(in: .whitespaces)
        if text.hasPrefix("v") { text.removeFirst() }
        if let plus = text.firstIndex(of: "+") { text = String(text[..<plus]) }
        let halves = text.split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard let head = halves.first else { return nil }
        var numbers: [Int] = []
        for part in head.split(separator: ".") {
            guard let n = Int(part) else { return nil }
            numbers.append(n)
        }
        guard !numbers.isEmpty else { return nil }
        core = numbers
        pre = halves.count > 1 ? halves[1].split(separator: ".").map { String($0) } : []
    }

    static func < (lhs: UpdateVersion, rhs: UpdateVersion) -> Bool {
        let count = max(lhs.core.count, rhs.core.count)
        for i in 0..<count {
            let a = i < lhs.core.count ? lhs.core[i] : 0
            let b = i < rhs.core.count ? rhs.core[i] : 0
            if a != b { return a < b }
        }
        if lhs.pre.isEmpty || rhs.pre.isEmpty {
            return !lhs.pre.isEmpty && rhs.pre.isEmpty
        }
        for (x, y) in zip(lhs.pre, rhs.pre) where x != y {
            if let nx = Int(x), let ny = Int(y) { return nx < ny }
            return x < y
        }
        return lhs.pre.count < rhs.pre.count
    }
}
