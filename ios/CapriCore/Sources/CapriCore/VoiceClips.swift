import Foundation

public enum VoiceError: Error, Equatable {
    case invalidManifest(String)
    case invalidClip(String)
    case missingAsset(String)
    case sizeMismatch(String)
    case checksumMismatch(String)
    case invalidArchive(String)
    case unsafeEntry(String)
    case alreadyInstalled(String)
    case notInstalled(String)
    case invalidPackId(String)
}

public struct VoiceClip: Equatable, Sendable {
    public let id: String
    public let eventId: String
    public let emotion: String
    public let language: String
    public let asset: String
    public let bytes: Int
    public let sha256: String
    public let text: String
    public let durationMs: Int
    public let animationHint: String

    public init(
        id: String,
        eventId: String,
        emotion: String,
        language: String,
        asset: String,
        bytes: Int,
        sha256: String,
        text: String,
        durationMs: Int,
        animationHint: String
    ) {
        self.id = id
        self.eventId = eventId
        self.emotion = emotion
        self.language = language
        self.asset = asset
        self.bytes = bytes
        self.sha256 = sha256
        self.text = text
        self.durationMs = durationMs
        self.animationHint = animationHint
    }
}

/// Forma del manifest.json (las mismas claves que lee VoiceClips.kt).
private struct ManifestFile: Decodable {
    let schemaVersion: Int
    let id: String
    let language: String
    let scope: String
    let version: String
    let clips: [ManifestClip]
}

private struct ManifestClip: Decodable {
    let id: String
    let eventId: String
    let language: String
    let emotion: String
    let animationHint: String
    let durationMs: Int
    let asset: String
    let bytes: Int
    let sha256: String
    let text: String?
    let eventType: String
    let status: String
}

/// Un pack de frases ya validado en disco: manifest.json + clips.
public final class VoiceClipLibrary: Sendable {
    // (1.17.3) 1 MiB y 900 frases quedaron cortos: los paquetes 9.13.0 traen 1141 y 1143 frases y su manifest pesa ~840 KB
    private static let maxManifestBytes = 4 * 1024 * 1024
    private static let maxClipBytes = 20_000_000
    private static let maxPackBytes = 75 * 1024 * 1024
    private static let maxClipsPerPack = 4000
    private static let maxDurationMs = 40_000
    private static let languages: Set<String> = ["es-MX", "en-US"]
    private static let scopes: Set<String> = ["demo", "production", "private-pilot", "private-production"]

    public let directory: URL
    public let id: String
    public let language: String
    public let scope: String
    public let version: String
    public let clips: [VoiceClip]

    /// Lee y valida `manifest.json` de `directory`. No comprueba los audios: eso es `verify()`.
    public init(directory: URL) throws {
        let root = directory.standardizedFileURL
        let manifestURL = root.appendingPathComponent("manifest.json")
        guard try VoiceClipLibrary.fileSize(manifestURL) <= VoiceClipLibrary.maxManifestBytes else {
            throw VoiceError.invalidManifest("manifest demasiado grande")
        }
        let file: ManifestFile
        do {
            let data = try Data(contentsOf: manifestURL)
            file = try JSONDecoder().decode(ManifestFile.self, from: data)
        } catch {
            throw VoiceError.invalidManifest("\(error)")
        }

        guard file.schemaVersion == 1 else {
            throw VoiceError.invalidManifest("schemaVersion distinto de 1")
        }
        guard VoiceClipLibrary.languages.contains(file.language),
              VoiceClipLibrary.scopes.contains(file.scope) else {
            throw VoiceError.invalidManifest("idioma o ámbito no admitidos")
        }
        guard file.id == "capri-clips-\(file.language)-\(file.scope)" else {
            throw VoiceError.invalidManifest("id no coincide con idioma y ámbito")
        }
        guard VoiceClipLibrary.isToken(file.version) else {
            throw VoiceError.invalidManifest("versión no válida")
        }
        guard (1...VoiceClipLibrary.maxClipsPerPack).contains(file.clips.count) else {
            throw VoiceError.invalidManifest("número de clips fuera de rango")
        }

        let isPrivate = file.scope.hasPrefix("private-")
        var clips: [VoiceClip] = []
        for row in file.clips {
            let text = row.text ?? ""
            let hasText = !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            let statusOk = isPrivate
                ? (row.status == "technical-pass" && hasText)
                : (row.status == "approved")
            guard statusOk else {
                throw VoiceError.invalidClip(row.id)
            }
            let namesOk = VoiceClipLibrary.isToken(row.id)
                && VoiceClipLibrary.isToken(row.eventId)
                && VoiceClipLibrary.isToken(row.emotion)
                && VoiceClipLibrary.isToken(row.eventType)
                && row.id == "\(row.eventId).\(row.emotion)"
                && row.language == file.language
            guard namesOk else {
                throw VoiceError.invalidClip(row.id)
            }
            let assetOk = row.asset == "\(file.language)/\(row.eventType)/\(row.id).opus"
                && !row.asset.hasPrefix("/")
                && !row.asset.contains("..")
            let numbersOk = Sha256Hex.isWellFormed(row.sha256)
                && (1...VoiceClipLibrary.maxClipBytes).contains(row.bytes)
                && (1...VoiceClipLibrary.maxDurationMs).contains(row.durationMs)
            guard assetOk, numbersOk else {
                throw VoiceError.invalidClip(row.id)
            }
            clips.append(VoiceClip(
                id: row.id,
                eventId: row.eventId,
                emotion: row.emotion,
                language: row.language,
                asset: row.asset,
                bytes: row.bytes,
                sha256: row.sha256,
                text: text,
                durationMs: row.durationMs,
                animationHint: row.animationHint
            ))
        }

        let uniqueIds = Set(clips.map { $0.id }).count == clips.count
        let uniqueShas = Set(clips.map { $0.sha256 }).count == clips.count
        let total = clips.reduce(0) { $0 + $1.bytes }
        guard uniqueIds, uniqueShas, total <= VoiceClipLibrary.maxPackBytes else {
            throw VoiceError.invalidManifest("ids o sha repetidos, o pack demasiado grande")
        }

        self.directory = root
        self.id = file.id
        self.language = file.language
        self.scope = file.scope
        self.version = file.version
        self.clips = clips
    }

    public func variants(eventId: String) -> [VoiceClip] {
        clips.filter { $0.eventId == eventId }
    }

    /// Devuelve la URL del audio si existe, mide `bytes` y su SHA-256 coincide con el manifest.
    public func assetURL(_ clip: VoiceClip) throws -> URL {
        guard clips.contains(clip) else {
            throw VoiceError.invalidClip(clip.id)
        }
        guard !clip.asset.hasPrefix("/"), !clip.asset.contains("..") else {
            throw VoiceError.invalidClip(clip.id)
        }
        let url = directory.appendingPathComponent(clip.asset)
        guard FileManager.default.fileExists(atPath: url.path) else {
            throw VoiceError.missingAsset(clip.asset)
        }
        guard try VoiceClipLibrary.fileSize(url) == clip.bytes else {
            throw VoiceError.sizeMismatch(clip.asset)
        }
        guard try Sha256Hex.ofFile(url) == clip.sha256 else {
            throw VoiceError.checksumMismatch(clip.asset)
        }
        return url
    }

    /// Comprueba todos los audios del pack.
    public func verify() throws {
        for clip in clips {
            _ = try assetURL(clip)
        }
    }

    /// Token de nombres: segmentos [a-z0-9_] separados por `.` o `-` (como clipToken en Kotlin).
    static func isToken(_ value: String) -> Bool {
        let parts = value.split(omittingEmptySubsequences: false) { $0 == "." || $0 == "-" }
        return !parts.isEmpty && parts.allSatisfy { part in
            !part.isEmpty && part.allSatisfy { ch in
                ("a"..."z").contains(ch) || ("0"..."9").contains(ch) || ch == "_"
            }
        }
    }

    static func fileSize(_ url: URL) throws -> Int {
        let values = try url.resourceValues(forKeys: [.fileSizeKey])
        guard let size = values.fileSize else {
            throw VoiceError.missingAsset(url.lastPathComponent)
        }
        return size
    }
}
