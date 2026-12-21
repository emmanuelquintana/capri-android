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
            bytes: 7_138_539,
            sha: "63d04b7c9f0855cb920d2bbc6e4433ded552c107d3eeb4c3cc112ef60163cddc",
            clips: 397,
            version: "9.7.0"
        ),
        VoicePack(
            lang: "en-US",
            id: "capri-clips-en-US-private-production",
            file: "capri-clips-en-US.zip",
            bytes: 6_617_947,
            sha: "965011e9456b7291882b5675dcf015ff0f475d6d612bfe56d60e39e5a724c3f8",
            clips: 399,
            version: "9.7.0"
        ),
    ]

    /// Donde se descargan los packs: `<channel>/<file>`.
    public static let channel = "https://github.com/emmanuelquintana/capri-android/releases/download/capri-voz-9.7.0"
}
