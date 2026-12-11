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
            bytes: 5_161_523,
            sha: "cd22164f10e6ae38279c50c20abed3b026feb068327f21af5bbd27e5c699fb83",
            clips: 303,
            version: "9.3.0"
        ),
        VoicePack(
            lang: "en-US",
            id: "capri-clips-en-US-private-production",
            file: "capri-clips-en-US.zip",
            bytes: 4_772_717,
            sha: "0edbde285923df4f48bff20bbdad977a3a25b053c4015c590641c80408f8fb6d",
            clips: 305,
            version: "9.3.0"
        ),
    ]

    /// Donde se descargan los packs: `<channel>/<file>`.
    public static let channel = "https://github.com/emmanuelquintana/capri-android/releases/download/capri-voz-9.3.0"
}
