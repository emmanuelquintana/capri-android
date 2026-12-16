import Foundation

/// Un pack de voz del catálogo V8 (nombres, tamaños y huellas; sin audio).
public struct VoicePack: Equatable, Sendable {
    public let lang: String
    public let id: String
    public let file: String
    public let bytes: Int
    public let sha: String
    public let clips: Int
    public let version: String

    public init(lang: String, id: String, file: String, bytes: Int, sha: String, clips: Int, version: String) {
        self.lang = lang
        self.id = id
        self.file = file
        self.bytes = bytes
        self.sha = sha
        self.clips = clips
        self.version = version
    }
}

/// Mismos valores que `CapriVoice.PACKS` y `CapriVoice.CHANNEL` en CapriVoice.kt (9.2.0).
public enum VoiceCatalog {
    public static let packs: [VoicePack] = [
        VoicePack(
            lang: "es-MX",
            id: "capri-clips-es-MX-private-production",
            file: "capri-clips-es-MX.zip",
            bytes: 6_674_802,
            sha: "80a22317a5350215b5313d68861ade4654b37ef35eab0cb038b663caf5cf3493",
            clips: 380,
            version: "9.5.0"
        ),
        VoicePack(
            lang: "en-US",
            id: "capri-clips-en-US-private-production",
            file: "capri-clips-en-US.zip",
            bytes: 6_201_401,
            sha: "2bda1c19959b27bb384a4f65886eb408810d1f4d368efd292926837d1128f138",
            clips: 382,
            version: "9.5.0"
        ),
    ]

    /// Donde se descargan los packs: `<channel>/<file>`.
    public static let channel = "https://github.com/emmanuelquintana/capri-android/releases/download/capri-voz-9.5.0"
}
