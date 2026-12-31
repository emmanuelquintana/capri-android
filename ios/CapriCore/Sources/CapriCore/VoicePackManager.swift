import Foundation
import ZIPFoundation

/// Instala, lista y quita packs de voz en `root` (un directorio por pack: `root/<id>`).
/// Equivalente a VoicePackManager de VoiceClips.kt, con ZIPFoundation para leer el zip.
public final class VoicePackManager: @unchecked Sendable {
    private static let maxArchiveBytes = 75 * 1024 * 1024
    private static let packPrefix = "capri-clips-"

    private let root: URL
    private let lock = NSLock()

    public init(root: URL) {
        self.root = root.standardizedFileURL
    }

    /// Comprueba el SHA-256 del zip, extrae a una carpeta temporal dentro de `root`,
    /// valida con `VoiceClipLibrary` y mueve el resultado a `root/<id>` en un solo paso.
    /// Si el pack ya está instalado lanza `VoiceError.alreadyInstalled`.
    public func install(archive: URL, expectedSha256: String) throws -> VoiceClipLibrary {
        lock.lock()
        defer { lock.unlock() }

        guard Sha256Hex.isWellFormed(expectedSha256) else {
            throw VoiceError.invalidArchive("sha256 esperado no válido")
        }
        let size = try VoiceClipLibrary.fileSize(archive)
        guard (1...VoicePackManager.maxArchiveBytes).contains(size) else {
            throw VoiceError.invalidArchive("tamaño del zip fuera de rango")
        }
        guard try Sha256Hex.ofFile(archive) == expectedSha256 else {
            throw VoiceError.checksumMismatch(archive.lastPathComponent)
        }

        let fm = FileManager.default
        try fm.createDirectory(at: root, withIntermediateDirectories: true)
        let stage = root.appendingPathComponent(".install-\(UUID().uuidString)", isDirectory: true)
        try fm.createDirectory(at: stage, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: stage) }

        let zip = try Archive(url: archive, accessMode: .read)

        // 1. Revisar todas las entradas antes de extraer nada.
        var byName: [String: Entry] = [:]
        for entry in zip {
            let path = entry.path
            guard VoicePackManager.isSafeEntryPath(path) else {
                throw VoiceError.unsafeEntry(path)
            }
            guard entry.type != .symlink else {
                throw VoiceError.unsafeEntry(path)
            }
            if entry.type == .directory {
                continue
            }
            guard byName[path] == nil else {
                throw VoiceError.unsafeEntry(path)
            }
            byName[path] = entry
        }

        // 2. El manifest primero: define qué archivos debe traer el pack.
        guard let manifestEntry = byName["manifest.json"] else {
            throw VoiceError.invalidArchive("falta manifest.json")
        }
        let manifestTarget = stage.appendingPathComponent("manifest.json")
        try extract(manifestEntry, from: zip, to: manifestTarget)
        let staged = try VoiceClipLibrary(directory: stage)

        // 3. Nada fuera del manifest: ni sobrantes ni faltantes.
        let expected = Set(["manifest.json"] + staged.clips.map { $0.asset })
        guard Set(byName.keys) == expected else {
            throw VoiceError.invalidArchive("entradas que no coinciden con el manifest")
        }

        // 4. Extraer los audios y comprobar tamaño y SHA-256 de cada uno.
        for clip in staged.clips {
            guard let entry = byName[clip.asset] else {
                throw VoiceError.invalidArchive("falta \(clip.asset)")
            }
            try extract(entry, from: zip, to: stage.appendingPathComponent(clip.asset))
        }
        try staged.verify()

        // 5. Mover a su sitio definitivo (mismo volumen: el cambio de nombre es atómico).
        let destination = root.appendingPathComponent(staged.id, isDirectory: true)
        guard !fm.fileExists(atPath: destination.path) else {
            throw VoiceError.alreadyInstalled(staged.id)
        }
        try fm.moveItem(at: stage, to: destination)
        return try VoiceClipLibrary(directory: destination)
    }

    /// Ids de los packs instalados (carpetas con manifest.json), ordenados.
    public func installedPacks() -> [String] {
        lock.lock()
        defer { lock.unlock() }

        let fm = FileManager.default
        let names = (try? fm.contentsOfDirectory(atPath: root.path)) ?? []
        return names
            .filter { VoicePackManager.isPackId($0) }
            .filter { name in
                let manifest = root
                    .appendingPathComponent(name, isDirectory: true)
                    .appendingPathComponent("manifest.json")
                return fm.fileExists(atPath: manifest.path)
            }
            .sorted()
    }

    /// Borra un pack instalado.
    public func uninstall(id: String) throws {
        lock.lock()
        defer { lock.unlock() }

        guard VoicePackManager.isPackId(id) else {
            throw VoiceError.invalidPackId(id)
        }
        let directory = root.appendingPathComponent(id, isDirectory: true)
        guard FileManager.default.fileExists(atPath: directory.path) else {
            throw VoiceError.notInstalled(id)
        }
        try FileManager.default.removeItem(at: directory)
    }

    // MARK: - Privados

    private func extract(_ entry: Entry, from zip: Archive, to target: URL) throws {
        try FileManager.default.createDirectory(
            at: target.deletingLastPathComponent(),
            withIntermediateDirectories: true
        )
        try zip.extract(entry, to: target)
    }

    /// Rutas relativas, sin `..`, sin barra inicial, sin barras invertidas.
    static func isSafeEntryPath(_ path: String) -> Bool {
        guard !path.isEmpty, !path.hasPrefix("/"), !path.contains("\\") else {
            return false
        }
        return !path.split(separator: "/").contains("..")
    }

    static func isPackId(_ id: String) -> Bool {
        id.hasPrefix(packPrefix) && id.allSatisfy { ch in
            ch.isASCII && (ch.isLetter || ch.isNumber || ch == "-")
        }
    }
}
