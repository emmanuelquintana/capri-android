import Foundation

/// Los ajustes que le van a este teléfono (1.17, como Recommended.kt en Android): el modo de rendimiento y el oído neuronal.
/// Todo puro y sin UIKit, para poder probarlo. En iPhone el motor del oído lo decide la memoria (Parakeet o el
/// reconocimiento de Apple), así que aquí solo se elige si se enciende.
public enum RecommendedSettings {
    public enum Key: String, Sendable { case perf, ears }

    public struct Profile: Equatable, Sendable {
        /// "auto", "lite" o "ultra" (el ajuste perfMode).
        public let perfMode: String
        /// "auto" u "off" (el ajuste motion).
        public let motion: String
        /// Parakeet cabe (6 GB o más de memoria); si no, el reconocimiento de Apple.
        public let parakeet: Bool
        public let lowEnd: Bool
    }

    /// Un renglón del aviso de arranque. [current] es lo guardado y [recommended] lo que le va al teléfono.
    public struct Row: Equatable, Sendable {
        public let key: Key
        public let current: String
        public let recommended: String
    }

    /// La memoria del teléfono manda: menos de 2,5 GB (iPhone 8 y anteriores) va ultra ligero y sin animaciones;
    /// con menos de 3,5 GB (los de 3 GB) o solo 2 núcleos, ligero; el resto, automático.
    public static func compute(ramBytes: UInt64, cores: Int) -> Profile {
        let gb = Double(ramBytes) / 1_000_000_000
        var perf = "auto"
        var motion = "auto"
        if gb < 2.5 {
            perf = "ultra"
            motion = "off"
        } else if gb < 3.5 || cores <= 2 {
            perf = "lite"
        }
        return Profile(perfMode: perf, motion: motion, parakeet: gb >= 5.5, lowEnd: perf != "auto")
    }

    /// Solo los renglones donde lo guardado difiere de lo recomendado. El oído solo se sugiere si el idioma lo tiene,
    /// no está encendido y no dijo «No, gracias».
    public static func rows(profile: Profile, savedPerf: String?, earsOn: Bool, earsAllowed: Bool) -> [Row] {
        var out: [Row] = []
        let saved = savedPerf ?? "auto"
        if saved != profile.perfMode { out.append(Row(key: .perf, current: saved, recommended: profile.perfMode)) }
        if earsAllowed, !earsOn {
            out.append(Row(key: .ears, current: "off", recommended: profile.parakeet ? "parakeet" : "apple"))
        }
        return out
    }

    /// «1.17» de «1.17.0-beta».
    public static func majorMinor(of version: String) -> String {
        version.split(separator: "-").first.map(String.init)?.split(separator: ".").prefix(2).joined(separator: ".") ?? ""
    }

    /// Una vez por versión menor: nunca visto, o visto en una anterior.
    public static func due(seen: String?, current: String) -> Bool {
        seen != majorMinor(of: current)
    }
}
