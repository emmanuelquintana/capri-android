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
            bytes: 5_085_493,
            sha: "a8a5f9eb9526ffafcf0c55d48faadb505c60af417af83f4ff165b68cd9ec30df",
            clips: 300,
            version: "9.2.0"
        ),
        VoicePack(
            lang: "en-US",
            id: "capri-clips-en-US-private-production",
            file: "capri-clips-en-US.zip",
            bytes: 4_710_546,
            sha: "7377e7c9b52dd96b43f62a3b46607104cea5310d68444bdca3290513688aeefe",
            clips: 302,
            version: "9.2.0"
        ),
    ]

    /// Donde se descargan los packs: `<channel>/<file>`.
    public static let channel = "https://github.com/emmanuelquintana/capri-android/releases/download/capri-voz-9.2.0"
}
