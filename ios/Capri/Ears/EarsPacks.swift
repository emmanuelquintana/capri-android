import CapriCore
import Foundation

/// Paquetes de modelos del oído neuronal (los mismos de Android, ModelPacks.kt): el VAD, el detector de «oye Capri»
/// en español o en inglés, y Parakeet para escribir lo que pides. NO vienen en la app: se bajan por Wi-Fi si el usuario quiere.
enum EarsPackID: String, CaseIterable {
    case silero, kwsEs, kwsEn, parakeet
}

struct EarsPackItem {
    let savedAs: String
    let url: String
    let sha256: String
    let bytes: Int64
}

enum EarsPacks {
    // Bases y revisiones fijadas: no cambiar sin cambiar también los hashes.
    private static let sileroBase = "https://huggingface.co/onnx-community/silero-vad/resolve/e71cae966052b992a7eca6b17738916ce0eca4ec/"
    private static let kwsEsBase = "https://huggingface.co/jguerrisi/sherpa-onnx-kws-zipformer-es-3M-2026-08-08/resolve/b55eae785857eba4af1e24b200104354be23a975/"
    private static let kwsEnBase = "https://huggingface.co/mobilebytesensei/sherpa-onnx-kws-zipformer-gigaspeech-3.3M/resolve/e8ca74a794ce66e38a100e7c60c0214189ff4100/"
    private static let parakeetBase = "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/ed5d745623472f97cfc2e6c2916ee248798fc5a8/"

    static func items(_ id: EarsPackID) -> [EarsPackItem] {
        switch id {
        case .silero:
            return [EarsPackItem(savedAs: "silero_vad.onnx", url: sileroBase + "onnx/model.onnx",
                                 sha256: "a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808", bytes: 2_243_022)]
        case .kwsEs:
            return [
                EarsPackItem(savedAs: "encoder.int8.onnx", url: kwsEsBase + "encoder-epoch-20-avg-2-chunk-16-left-64.int8.onnx",
                             sha256: "9be6dc2de54bd741abd53b45c0563ad27b8facfc375b6f5ff016a8528ee28595", bytes: 4_609_401),
                EarsPackItem(savedAs: "decoder.int8.onnx", url: kwsEsBase + "decoder-epoch-20-avg-2-chunk-16-left-64.int8.onnx",
                             sha256: "aa27b702297feeb211d961d1e020955715a8f7a6aa6c0ce572cfd14094b5c3ad", bytes: 271_266),
                EarsPackItem(savedAs: "joiner.int8.onnx", url: kwsEsBase + "joiner-epoch-20-avg-2-chunk-16-left-64.int8.onnx",
                             sha256: "fe70980bbc5a9e7b40a24b1e3f8fee5400683b88fcd9eec09e69d5be28ac6777", bytes: 163_417),
                EarsPackItem(savedAs: "tokens.txt", url: kwsEsBase + "tokens.txt",
                             sha256: "556298e4c8e3173076a285f9b9191e2aceb8d476aed02dcb87f25f9db2ac1142", bytes: 5_018),
            ]
        case .kwsEn:
            return [
                EarsPackItem(savedAs: "encoder.int8.onnx", url: kwsEnBase + "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
                             sha256: "1e721676515bcd42a186979733981213c66c80db680e1cc582dfedf3be76e678", bytes: 4_807_159),
                EarsPackItem(savedAs: "decoder.int8.onnx", url: kwsEnBase + "decoder-epoch-12-avg-2-chunk-16-left-64.onnx",
                             sha256: "f61ebd3eed3773a44d088d53dfae92dbb6aec4839f4dcaee2d402414741663a3", bytes: 1_063_189),
                EarsPackItem(savedAs: "joiner.int8.onnx", url: kwsEnBase + "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
                             sha256: "eae9da0c7e1e6c6a3f4cc42d167899c388f6c6701b94cb96320e4f55df79624c", bytes: 163_380),
                EarsPackItem(savedAs: "tokens.txt", url: kwsEnBase + "tokens.txt",
                             sha256: "fd2ded4050a55d2b1578870ba8697d02371980217806b7558bd0a5cc60f3ba53", bytes: 5_006),
            ]
        case .parakeet:
            return [
                EarsPackItem(savedAs: "encoder.int8.onnx", url: parakeetBase + "encoder.int8.onnx",
                             sha256: "1afbe69c1ffdabee94755f42e4daf1d93549131a3da11356bda84fcef0f2c479", bytes: 652_282_294),
                EarsPackItem(savedAs: "decoder.int8.onnx", url: parakeetBase + "decoder.int8.onnx",
                             sha256: "0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5", bytes: 11_845_274),
                EarsPackItem(savedAs: "joiner.int8.onnx", url: parakeetBase + "joiner.int8.onnx",
                             sha256: "cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98", bytes: 6_355_277),
                EarsPackItem(savedAs: "tokens.txt", url: parakeetBase + "tokens.txt",
                             sha256: "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d", bytes: 93_939),
            ]
        }
    }

    /// El detector de nombre de un idioma ("es" o "en"); nil si el oído neuronal no lo tiene.
    static func kws(for lang: String) -> EarsPackID? {
        switch lang {
        case "es": return .kwsEs
        case "en": return .kwsEn
        default: return nil
        }
    }

    /// Parakeet pesa unos 650 MB y gasta más de 1 GB de memoria al cargarse: solo en teléfonos con 6 GB o más.
    /// En los demás, el nombre lo oye el detector y lo que pides lo escribe el reconocimiento de Apple.
    static var parakeetFits: Bool {
        ProcessInfo.processInfo.physicalMemory >= 5_500_000_000
    }

    /// Los paquetes que se usan para [lang]: el VAD, el detector del idioma y, si cabe, Parakeet.
    static func wanted(for lang: String) -> [EarsPackID] {
        guard let kws = kws(for: lang) else { return [] }
        return [.silero, kws] + (parakeetFits ? [.parakeet] : [])
    }

    static func totalBytes(_ ids: [EarsPackID]) -> Int64 {
        ids.reduce(0) { $0 + items($1).reduce(0) { $0 + $1.bytes } }
    }

    static var root: URL {
        let support = (try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true))
            ?? FileManager.default.temporaryDirectory
        return support.appendingPathComponent("Capri", isDirectory: true).appendingPathComponent("ears2", isDirectory: true)
    }

    static func dir(_ id: EarsPackID) -> URL {
        root.appendingPathComponent(id.rawValue, isDirectory: true)
    }

    static func path(_ id: EarsPackID, _ file: String) -> String {
        dir(id).appendingPathComponent(file).path
    }

    /// Hash de la lista de hashes de los archivos: lo que guarda «.ok» para dar por bueno el paquete.
    private static func packHash(_ id: EarsPackID) -> String {
        Sha256Hex.of(Data(items(id).map(\.sha256).joined(separator: "\n").utf8))
    }

    static func installed(_ id: EarsPackID) -> Bool {
        let d = dir(id)
        for item in items(id) {
            let size = (try? FileManager.default.attributesOfItem(atPath: d.appendingPathComponent(item.savedAs).path)[.size] as? NSNumber)?.int64Value
            if size != item.bytes { return false }
        }
        guard let ok = try? String(contentsOf: d.appendingPathComponent(".ok"), encoding: .utf8) else { return false }
        return ok.split(separator: "\n").first.map(String.init)?.trimmingCharacters(in: .whitespaces) == packHash(id)
    }

    static func markInstalled(_ id: EarsPackID) {
        try? packHash(id).write(to: dir(id).appendingPathComponent(".ok"), atomically: true, encoding: .utf8)
    }

    static func delete(_ id: EarsPackID) {
        try? FileManager.default.removeItem(at: dir(id))
    }

    static func deleteAll() {
        try? FileManager.default.removeItem(at: root)
    }

    /// Lo que se puede borrar del teléfono: algún paquete presente.
    static var anyPresent: Bool {
        EarsPackID.allCases.contains { FileManager.default.fileExists(atPath: dir($0).path) }
    }

    /// Hay sitio en el almacenamiento para esos paquetes, con 30 % de margen.
    static func hasSpace(for ids: [EarsPackID]) -> Bool {
        let needed = totalBytes(ids.filter { !installed($0) })
        let values = try? URL(fileURLWithPath: NSHomeDirectory()).resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
        guard let free = values?.volumeAvailableCapacityForImportantUsage else { return true }
        return free >= needed / 10 * 13
    }
}
