import CapriCore
import CommonCrypto
import CryptoKit
import Foundation

/// Build de Emma (el canal beta de iOS). Sellada con su código, como en Android (Beta.kt y tools/beta/seal.py).
///
/// Formato: b"CPB1" | salt (16) | iv (16) | AES-256-CTR | HMAC-SHA256 (32) de todo lo anterior.
/// Claves: PBKDF2-HMAC-SHA256(código, salt, 100 000 vueltas, 64 bytes) = clave AES (32) | clave MAC (32).
/// El MAC se comprueba sobre el archivo entero, en trozos, antes de descifrar un solo byte.
///
/// El código vive en el Keychain (servicio «capri.beta»). Nunca se escribe en un registro ni en pantalla.
enum Beta {
    /// Carpeta de la release `ios-beta` de GitHub (el tag que publica el CI de iOS).
    static let base = URL(string: "https://github.com/emmanuelquintana/capri-android/releases/download/ios-beta/")!
    private static let manifestName = "m.bin"

    private static let secrets = KeychainSecretStore(service: "capri.beta")
    private static let codeKey = "code"
    private static let onKey = "capri.beta.on"

    private static let magic: [UInt8] = Array("CPB1".utf8)
    private static let headerSize = 36
    private static let tagSize = 32
    private static let rounds = 100_000
    private static let chunkSize = 1 << 20

    /// La forma del código: 4 grupos de 5 letras/cifras (A-Z, 2-7).
    private static let shape = "^[A-Z2-7]{5}(-[A-Z2-7]{5}){3}$"

    // MARK: - Código y estado

    /// true si Emma ya envió un código válido (el código está en el Keychain).
    static var unlocked: Bool {
        storedCode != nil
    }

    /// Canal beta activado. Solo puede estar activado si está desbloqueado; por defecto sí, al desbloquear.
    static var on: Bool {
        get {
            unlocked && (UserDefaults.standard.object(forKey: onKey) as? Bool ?? true)
        }
        set {
            UserDefaults.standard.set(newValue, forKey: onKey)
        }
    }

    /// Vuelve a bloquear: borra el código del Keychain y el interruptor.
    static func forget() {
        try? secrets.delete(codeKey)
        UserDefaults.standard.removeObject(forKey: onKey)
    }

    /// true si el texto tiene la forma del código (tras quitar espacios y pasar a mayúsculas).
    static func looksLikeCode(_ text: String) -> Bool {
        let normalized = normalize(text)
        return normalized.range(of: shape, options: .regularExpression) != nil
    }

    /// Comprueba el código contra el canal real y lo guarda solo si lo abre.
    /// Devuelve nil si quedó desbloqueado; si no, el motivo en español (un código equivocado dice solo eso).
    static func unlock(_ text: String) async -> String? {
        guard looksLikeCode(text) else { return "Código no válido" }
        let code = normalize(text)
        do {
            _ = try await manifest(code: code)
        } catch BetaError.wrongCode {
            return "Código no válido"
        } catch {
            return "No se pudo comprobar: \(error.localizedDescription)"
        }
        do {
            try secrets.set(codeKey, code)
        } catch {
            return "No se pudo guardar el código"
        }
        on = true
        return nil
    }

    /// La beta más nueva si está activada, desbloqueada y es más nueva que esta build. nil en cualquier otro caso.
    static func latest() async -> BetaRelease? {
        guard on, let code = storedCode else { return nil }
        do {
            let m = try await manifest(code: code)
            guard m.build > installedBuild, isSafeName(m.ipa) else { return nil }
            return BetaRelease(
                version: m.version,
                build: m.build,
                size: m.size ?? 0,
                sha256: m.sha256.lowercased(),
                ipaName: m.ipa,
                notes: m.notes ?? "",
                commit: m.commit ?? ""
            )
        } catch {
            return nil
        }
    }

    /// Descarga la IPA sellada, comprueba su SHA-256 con el del manifiesto, la abre y la deja en `Caches/Capri-iOS-beta.ipa`.
    /// `progress` va de 0 a 1 y puede llegar desde otro hilo.
    static func download(_ release: BetaRelease, progress: @escaping (Double) -> Void) async throws -> URL {
        guard let code = storedCode else { throw BetaError.locked }
        guard isSafeName(release.ipaName) else { throw BetaError.badManifest }
        let fm = FileManager.default
        let sealedURL = fm.temporaryDirectory.appendingPathComponent("capri-beta-\(UUID().uuidString).bin")
        defer { try? fm.removeItem(at: sealedURL) }

        try await fetchFile(base.appendingPathComponent(release.ipaName), to: sealedURL, progress: progress)
        guard try sha256Hex(of: sealedURL) == release.sha256.lowercased() else { throw BetaError.hashMismatch }

        let caches = try fm.url(for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let out = caches.appendingPathComponent("Capri-iOS-beta.ipa")
        try? fm.removeItem(at: out)
        do {
            try unseal(code: code, from: sealedURL, to: out)
        } catch {
            try? fm.removeItem(at: out)
            throw error
        }
        return out
    }

    // MARK: - Manifiesto

    private struct Manifest: Decodable {
        let version: String
        let build: Int
        let ipa: String
        let size: Int64?
        let sha256: String
        let commit: String?
        let notes: String?
    }

    /// Descarga m.bin, lo abre con el código y lee el JSON.
    private static func manifest(code: String) async throws -> Manifest {
        let sealed = try await fetchBytes(base.appendingPathComponent(manifestName))
        guard sealed.count < 1 << 20 else { throw BetaError.badManifest }

        let fm = FileManager.default
        let id = UUID().uuidString
        let sealedURL = fm.temporaryDirectory.appendingPathComponent("capri-m-\(id).bin")
        let plainURL = fm.temporaryDirectory.appendingPathComponent("capri-m-\(id).json")
        defer {
            try? fm.removeItem(at: sealedURL)
            try? fm.removeItem(at: plainURL)
        }
        try sealed.write(to: sealedURL)
        try unseal(code: code, from: sealedURL, to: plainURL)
        let json = try Data(contentsOf: plainURL)
        return try JSONDecoder().decode(Manifest.self, from: json)
    }

    // MARK: - Red

    private static func fetchBytes(_ url: URL) async throws -> Data {
        var request = URLRequest(url: url)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 30
        let (data, response) = try await URLSession.shared.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else { throw BetaError.http(status) }
        return data
    }

    /// Descarga a `destination` con progreso (delegado de URLSession, redirecciones por defecto).
    private static func fetchFile(_ url: URL, to destination: URL, progress: @escaping (Double) -> Void) async throws {
        var request = URLRequest(url: url)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        let delegate = BetaDownloadDelegate(destination: destination, progress: progress)
        let session = URLSession(configuration: .default, delegate: delegate, delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            delegate.continuation = continuation
            session.downloadTask(with: request).resume()
        }
    }

    // MARK: - Desellado

    /// Abre `sealed` en `out`. Lanza `BetaError.wrongCode` si el código no es el bueno o el archivo fue tocado.
    private static func unseal(code: String, from sealed: URL, to out: URL) throws {
        let input = try FileHandle(forReadingFrom: sealed)
        defer { try? input.close() }
        let size = Int(try input.seekToEnd())
        guard size >= headerSize + tagSize else { throw BetaError.notSealed }

        try input.seek(toOffset: 0)
        let head = [UInt8](try readExact(input, headerSize))
        guard Array(head[0..<4]) == magic else { throw BetaError.notSealed }
        let salt = Array(head[4..<20])
        let iv = Array(head[20..<36])
        let keys = try deriveKeys(code: code, salt: salt)
        let aesKey = Array(keys[0..<32])
        let macKey = SymmetricKey(data: Data(keys[32..<64]))

        try input.seek(toOffset: UInt64(size - tagSize))
        let tag = [UInt8](try readExact(input, tagSize))

        // 1. El MAC sobre todo el archivo, antes de descifrar nada.
        var mac = HMAC<SHA256>(key: macKey)
        try input.seek(toOffset: 0)
        var macLeft = size - tagSize
        while macLeft > 0 {
            let data = try input.read(upToCount: min(chunkSize, macLeft)) ?? Data()
            guard !data.isEmpty else { throw BetaError.damaged }
            mac.update(data: data)
            macLeft -= data.count
        }
        guard sameBytes(Array(mac.finalize()), tag) else { throw BetaError.wrongCode }

        // 2. AES-256-CTR en trozos hacia el archivo de salida.
        let fm = FileManager.default
        try? fm.removeItem(at: out)
        guard fm.createFile(atPath: out.path, contents: nil) else { throw BetaError.io }
        let output = try FileHandle(forWritingTo: out)
        defer { try? output.close() }

        var cryptor: CCCryptorRef?
        let made = CCCryptorCreateWithMode(
            CCOperation(kCCDecrypt),
            CCMode(kCCModeCTR),
            CCAlgorithm(kCCAlgorithmAES),
            CCPadding(ccNoPadding),
            iv,
            aesKey,
            aesKey.count,
            nil,
            0,
            0,
            CCModeOptions(kCCModeOptionCTR_BE),
            &cryptor
        )
        guard made == 0, let c = cryptor else { throw BetaError.crypto }
        defer { CCCryptorRelease(c) }

        try input.seek(toOffset: UInt64(headerSize))
        var left = size - headerSize - tagSize
        while left > 0 {
            let data = try input.read(upToCount: min(chunkSize, left)) ?? Data()
            guard !data.isEmpty else { throw BetaError.damaged }
            let chunk = [UInt8](data)
            var plain = [UInt8](repeating: 0, count: chunk.count)
            let plainCount = plain.count
            var moved = 0
            let status = CCCryptorUpdate(c, chunk, chunk.count, &plain, plainCount, &moved)
            guard status == 0 else { throw BetaError.crypto }
            try output.write(contentsOf: Data(plain[0..<moved]))
            left -= chunk.count
        }
    }

    /// PBKDF2-HMAC-SHA256: 64 bytes, la mitad para AES y la otra mitad para el MAC.
    private static func deriveKeys(code: String, salt: [UInt8]) throws -> [UInt8] {
        var keys = [UInt8](repeating: 0, count: 64)
        let keyCount = keys.count
        let status = CCKeyDerivationPBKDF(
            CCPBKDFAlgorithm(kCCPBKDF2),
            code,
            code.utf8.count,
            salt,
            salt.count,
            CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
            UInt32(rounds),
            &keys,
            keyCount
        )
        guard status == 0 else { throw BetaError.crypto }
        return keys
    }

    private static func readExact(_ handle: FileHandle, _ count: Int) throws -> Data {
        var out = Data()
        while out.count < count {
            let part = try handle.read(upToCount: count - out.count) ?? Data()
            guard !part.isEmpty else { throw BetaError.damaged }
            out.append(part)
        }
        return out
    }

    /// Comparación sin atajos por la primera diferencia.
    private static func sameBytes(_ a: [UInt8], _ b: [UInt8]) -> Bool {
        guard a.count == b.count else { return false }
        var diff: UInt8 = 0
        for i in 0..<a.count {
            diff |= a[i] ^ b[i]
        }
        return diff == 0
    }

    private static func sha256Hex(of url: URL) throws -> String {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        var hash = SHA256()
        while let chunk = try handle.read(upToCount: chunkSize), !chunk.isEmpty {
            hash.update(data: chunk)
        }
        return hash.finalize().map { String(format: "%02x", $0) }.joined()
    }

    // MARK: - Ayudas

    private static var storedCode: String? {
        (try? secrets.get(codeKey)) ?? nil
    }

    private static func normalize(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
            .uppercased()
            .replacingOccurrences(of: " ", with: "")
    }

    /// El build instalado (CFBundleVersion): el de CI para las betas.
    private static var installedBuild: Int {
        let raw = (Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String) ?? ""
        return Int(raw) ?? 0
    }

    /// Un nombre de archivo sin rutas (el manifiesto no puede mandar a otra carpeta).
    private static func isSafeName(_ name: String) -> Bool {
        !name.isEmpty && name != "." && name != ".." && !name.contains("/") && !name.contains("\\")
    }
}

/// La beta que ofrece el canal.
struct BetaRelease: Equatable {
    let version: String
    let build: Int
    let size: Int64
    /// SHA-256 del archivo SELLADO (el que se descarga), en minúsculas.
    let sha256: String
    let ipaName: String
    let notes: String
    let commit: String
}

enum BetaError: LocalizedError {
    case locked
    case notSealed
    case damaged
    /// Código equivocado o archivo alterado (el MAC no coincide).
    case wrongCode
    case badManifest
    case http(Int)
    case hashMismatch
    case crypto
    case io

    var errorDescription: String? {
        switch self {
        case .locked: return "Canal bloqueado"
        case .notSealed: return "El archivo no está sellado"
        case .damaged: return "El archivo está dañado"
        case .wrongCode: return "Código no válido"
        case .badManifest: return "Manifiesto no válido"
        case .http(let status): return "HTTP \(status)"
        case .hashMismatch: return "El archivo no coincide con el manifiesto"
        case .crypto: return "Error de cifrado"
        case .io: return "No se pudo escribir el archivo"
        }
    }
}

/// Recibe la descarga a un archivo, avisa del progreso (con pasos de medio punto) y termina la continuación.
private final class BetaDownloadDelegate: NSObject, URLSessionDownloadDelegate {
    let destination: URL
    let progress: (Double) -> Void
    var continuation: CheckedContinuation<Void, Error>?
    private var lastReported = -1.0

    init(destination: URL, progress: @escaping (Double) -> Void) {
        self.destination = destination
        self.progress = progress
    }

    func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didWriteData bytesWritten: Int64,
        totalBytesWritten: Int64,
        totalBytesExpectedToWrite: Int64
    ) {
        guard totalBytesExpectedToWrite > 0 else { return }
        let fraction = min(1, Double(totalBytesWritten) / Double(totalBytesExpectedToWrite))
        if fraction - lastReported >= 0.005 || fraction >= 1 {
            lastReported = fraction
            progress(fraction)
        }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        let status = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else {
            finish(.failure(BetaError.http(status)))
            return
        }
        do {
            try? FileManager.default.removeItem(at: destination)
            try FileManager.default.moveItem(at: location, to: destination)
            finish(.success(()))
        } catch {
            finish(.failure(error))
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        if let error {
            finish(.failure(error))
        }
    }

    /// Solo la primera llamada cuenta: la continuación se usa una vez.
    private func finish(_ result: Result<Void, Error>) {
        guard let continuation else { return }
        self.continuation = nil
        switch result {
        case .success:
            continuation.resume()
        case .failure(let error):
            continuation.resume(throwing: error)
        }
    }
}
