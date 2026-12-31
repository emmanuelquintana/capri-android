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

/// Mismos valores que `CapriVoice.PACKS` y `CapriVoice.CHANNEL` en CapriVoice.kt (9.13.0).
public enum VoiceCatalog {
    public static let packs: [VoicePack] = [
        VoicePack(
            lang: "es-MX",
            id: "capri-clips-es-MX-private-production",
            file: "capri-clips-es-MX.zip",
            bytes: 15_722_886,
            sha: "da9239e0b1c333f271dbcdf5aa4543c16c459cd52f58f7698fe343f46aa13125",
            clips: 1141,
            version: "9.13.0"
        ),
        VoicePack(
            lang: "en-US",
            id: "capri-clips-en-US-private-production",
            file: "capri-clips-en-US.zip",
            bytes: 14_385_458,
            sha: "18cd7aa031af812562fa650258b1129af4adad86f779e4b7acce9f2629b20e99",
            clips: 1143,
            version: "9.13.0"
        ),
    ]

    /// Donde se descargan los packs: `<channel>/<file>`.
    public static let channel = "https://github.com/emmanuelquintana/capri-android/releases/download/capri-voz-9.13.0"
}
