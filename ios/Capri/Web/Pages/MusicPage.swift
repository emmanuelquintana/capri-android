import AVFoundation
import Foundation
import MediaPlayer
import UIKit
import UniformTypeIdentifiers

/// Música (music.html + music-player.js, la pestaña de Música): el puente `window.CapriPage` con `music(id, op, json)`,
/// que responde por `window.capriMusicReply(id, json)`, como MusicTab.kt y MusicLibrary.kt.
enum MusicPage {
    static func setUp(_ session: PageSession) {
        session.text("info", PageInfo.json(extra: ["source": MusicLibraryStore.source]))
        let controller = MusicController(session: session)
        session.forward("music") { args in
            await MainActor.run {
                controller.receive(args)
            }
            return NSNull()
        }
    }
}

/// Un fallo de música con su texto (lo ve la página en el error de la respuesta).
struct MusicError: Error {
    let message: String
}

extension Notification.Name {
    /// «Ajustes del reproductor» desde la página: la pestaña Música abre la hoja de Spotify.
    static let capriOpenSpotifySetup = Notification.Name("capri.openSpotifySetup")
}

/// Atiende los métodos de la página de música y responde con `capriMusicReply`.
final class MusicController {
    private weak var session: PageSession?

    init(session: PageSession) {
        self.session = session
    }

    func receive(_ args: Any?) {
        let id = PageArgs.int(args, 0) ?? 0
        let op = PageArgs.string(args, 1)
        let input = PageArgs.json(args, 2)
        Task { @MainActor in
            var reply: [String: Any] = ["ok": false, "error": "error"]
            do {
                let value = try await self.perform(op, input: input)
                reply = ["ok": true, "value": value ?? NSNull()]
            } catch let error as SpotifyError {
                reply = ["ok": false, "error": error.code]
            } catch let error as MusicError {
                reply = ["ok": false, "error": error.message]
            } catch {
                reply = ["ok": false, "error": error.localizedDescription]
            }
            self.session?.run("window.capriMusicReply && window.capriMusicReply(\(id),\(CapriBridge.jsString(JSONText.make(reply))))")
        }
    }

    /// Los métodos de music-player.js (y los de Spotify), con los mismos nombres que MusicLibrary.call en Android.
    @MainActor
    private func perform(_ op: String, input: Any?) async throws -> Any? {
        let args = input as? [String: Any] ?? [:]
        switch op {
        case "source":
            MusicLibraryStore.setSource(args["source"] as? String ?? "")
            return ["source": MusicLibraryStore.source]

        case "list":
            return MusicLibraryStore.tracks().map { (track: [String: Any]) -> [String: Any] in
                ["id": (track["id"] as? String) ?? "", "title": (track["title"] as? String) ?? ""]
            }

        case "state":
            return MusicPlayer.shared.state()

        case "pick":
            return MusicImport.pickFiles(session: session)

        case "scan":
            return MusicImport.scanDevice(session: session)

        case "play":
            let id = args["id"] as? String ?? ""
            let tracks = MusicLibraryStore.tracks()
            guard let track = tracks.first(where: { ($0["id"] as? String) == id }) else {
                throw MusicError(message: "no está en la biblioteca")
            }
            let wanted = (args["queue"] as? [String]) ?? []
            let picked = wanted.compactMap { (qid: String) -> [String: Any]? in
                tracks.first { ($0["id"] as? String) == qid }
            }
            let queue = picked.contains(where: { ($0["id"] as? String) == id }) ? picked : [track]
            if MusicLibraryStore.source == "spotify", SpotifyClient.connected {
                try? await SpotifyClient.control("pause")
            }
            guard MusicPlayer.shared.play(track, queue: queue) else {
                throw MusicError(message: "el archivo ya no está en el teléfono")
            }
            MusicLibraryStore.setSource("local")
            return true

        case "remove":
            let id = args["id"] as? String ?? ""
            MusicPlayer.shared.stopIfPlaying(id)
            MusicLibraryStore.remove(id: id)
            return NSNull()

        case "control":
            MusicPlayer.shared.control(args["action"] as? String ?? "", ms: MusicLibraryStore.number(args["ms"]))
            return true

        case "collections-load":
            return CollectionsStore.load()

        case "collections-save":
            guard let object = input as? [String: Any] else {
                throw MusicError(message: "colecciones no válidas")
            }
            try CollectionsStore.save(object)
            return true

        case "spotify-status":
            return SpotifyClient.status()

        case "spotify-connect":
            try await SpotifyClient.connect(clientID: args["client"] as? String ?? "")
            return NSNull()

        case "spotify-disconnect":
            SpotifyClient.disconnect()
            return NSNull()

        case "spotify-search":
            return try await SpotifyClient.search(args["query"] as? String ?? "")

        case "spotify-state":
            return try await SpotifyClient.state()

        case "spotify-play":
            try await SpotifyClient.playTrack(args["id"] as? String ?? "", list: args["list"] as? String ?? "")
            MusicPlayer.shared.stop()
            MusicLibraryStore.setSource("spotify")
            return NSNull()

        case "spotify-devices":
            return try await SpotifyClient.devices()

        case "spotify-transfer":
            try await SpotifyClient.transfer(args["id"] as? String ?? "")
            return NSNull()

        case "spotify-playlists":
            return try await SpotifyClient.playlists()

        case "spotify-tracks":
            return try await SpotifyClient.listTracks(args["list"] as? String ?? "")

        case "spotify-control":
            try await SpotifyClient.control(args["action"] as? String ?? "", ms: MusicLibraryStore.number(args["ms"]))
            return NSNull()

        case "settings":
            // Abre la hoja de Spotify de la pestaña Música (en Android, Ajustes › Reproductor).
            NotificationCenter.default.post(name: .capriOpenSpotifySetup, object: nil)
            return true

        case "copy":
            UIPasteboard.general.string = SpotifyClient.redirect
            return true

        case "open":
            let link = args["url"] as? String ?? ""
            let allowed = ["listen.tidal.com", "tidal.com", "www.deezer.com", "open.spotify.com", "developer.spotify.com"]
            guard let url = URL(string: link), url.scheme == "https", allowed.contains(url.host ?? "") else {
                throw MusicError(message: "enlace no permitido")
            }
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
            return true

        default:
            throw MusicError(message: "unsupported music command")
        }
    }
}

/// La biblioteca de música de Capri (Application Support/capri/music/library.json): archivos que eliges (se copian a la
/// app) y canciones del teléfono (por su identificador, sin copiarlas). Como MusicLibrary.kt; máximo 500 pistas.
enum MusicLibraryStore {
    static let limit = 500
    private static let lock = NSLock()
    private static let audioExtensions: Set<String> = [
        "mp3", "m4a", "m4b", "aac", "wav", "aif", "aiff", "caf", "flac", "ogg", "opus", "alac",
    ]

    /// La carpeta de la música de Capri (creada si falta).
    static var directory: URL {
        let dir = BridgeStorage.directory.appendingPathComponent("music", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private static var indexURL: URL {
        directory.appendingPathComponent("library.json")
    }

    /// «local» o «spotify»: de dónde suena la música ahora (como MusicLibrary.source).
    static var source: String {
        UserDefaults.standard.string(forKey: "music.source") ?? "local"
    }

    static func setSource(_ value: String) {
        guard value == "local" || value == "spotify" else { return }
        UserDefaults.standard.set(value, forKey: "music.source")
    }

    static func number(_ value: Any?) -> Int {
        (value as? NSNumber)?.intValue ?? 0
    }

    /// Las pistas: [{id, title, kind: "file" | "media", ref}].
    static func tracks() -> [[String: Any]] {
        lock.lock()
        defer { lock.unlock() }
        return readIndex()
    }

    /// Añade pistas (sin repetir ni pasar del límite). Devuelve cuántas entraron.
    @discardableResult
    static func add(_ entries: [[String: Any]]) -> Int {
        lock.lock()
        defer { lock.unlock() }
        var list = readIndex()
        let before = list.count
        var seen = Set(list.compactMap { $0["ref"] as? String })
        for entry in entries {
            guard list.count < limit, let ref = entry["ref"] as? String, !seen.contains(ref) else { continue }
            seen.insert(ref)
            list.append(entry)
        }
        writeIndex(list)
        if list.count > before {
            setSource("local")
        }
        return list.count - before
    }

    /// Quita una pista; si era un archivo copiado, se borra también.
    static func remove(id: String) {
        lock.lock()
        defer { lock.unlock() }
        let list = readIndex()
        if let gone = list.first(where: { ($0["id"] as? String) == id }), (gone["kind"] as? String) == "file" {
            let name = (gone["ref"] as? String) ?? ""
            try? FileManager.default.removeItem(at: directory.appendingPathComponent(name))
        }
        writeIndex(list.filter { ($0["id"] as? String) != id })
    }

    /// Copia un archivo que el usuario eligió (con acceso de seguridad) a la carpeta de Capri. Nil si no es audio.
    static func copyIn(_ original: URL) -> [String: Any]? {
        let scoped = original.startAccessingSecurityScopedResource()
        defer {
            if scoped {
                original.stopAccessingSecurityScopedResource()
            }
        }
        let ext = original.pathExtension.lowercased()
        guard audioExtensions.contains(ext) else { return nil }
        let file = UUID().uuidString + "." + ext
        do {
            try FileManager.default.copyItem(at: original, to: directory.appendingPathComponent(file))
        } catch {
            return nil
        }
        let title = String(original.deletingPathExtension().lastPathComponent.prefix(180))
        return ["id": UUID().uuidString, "title": title, "kind": "file", "ref": file]
    }

    /// La música del teléfono que se puede reproducir (sin DRM): «Artista - Título», como importDownloads en Android.
    static func deviceEntries() -> [[String: Any]] {
        var entries: [[String: Any]] = []
        for item in MPMediaQuery.songs().items ?? [] where !item.hasProtectedAsset && item.assetURL != nil {
            let title = (item.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if title.isEmpty { continue }
            let artist = (item.artist ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let name = (artist.isEmpty || artist == "<unknown>") ? title : "\(artist) - \(title)"
            entries.append([
                "id": UUID().uuidString,
                "title": String(name.prefix(180)),
                "kind": "media",
                "ref": String(item.persistentID),
            ])
        }
        return entries
    }

    /// Permiso para leer la biblioteca de música. Sin la descripción en Info.plist (NSAppleMusicUsageDescription) no se pide.
    static func requestMediaAccess() async -> Bool {
        guard Bundle.main.object(forInfoDictionaryKey: "NSAppleMusicUsageDescription") != nil else { return false }
        switch MPMediaLibrary.authorizationStatus() {
        case .authorized:
            return true
        case .notDetermined:
            return await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
                MPMediaLibrary.requestAuthorization { status in
                    continuation.resume(returning: status == .authorized)
                }
            }
        default:
            return false
        }
    }

    /// La URL que AVPlayer reproduce: el archivo copiado, o la canción del teléfono por su identificador.
    static func playbackURL(for track: [String: Any]) -> URL? {
        let ref = (track["ref"] as? String) ?? ""
        if (track["kind"] as? String) == "file" {
            return directory.appendingPathComponent(ref)
        }
        guard let pid = UInt64(ref) else { return nil }
        let predicate = MPMediaPropertyPredicate(value: NSNumber(value: pid), forProperty: MPMediaItemPropertyPersistentID)
        let filters: Set<MPMediaPredicate> = [predicate]
        return MPMediaQuery(filterPredicates: filters).items?.first?.assetURL
    }

    // Llamar con `lock` tomado.
    private static func readIndex() -> [[String: Any]] {
        guard let data = try? Data(contentsOf: indexURL),
              let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
            return []
        }
        return list
    }

    // Llamar con `lock` tomado.
    private static func writeIndex(_ list: [[String: Any]]) {
        guard let data = try? JSONSerialization.data(withJSONObject: list, options: []) else { return }
        try? data.write(to: indexURL, options: .atomic)
    }
}

/// El reproductor del teléfono (MusicService.kt): una cola, AVPlayer y el estado que lee la página.
@MainActor
final class MusicPlayer {
    static let shared = MusicPlayer()

    private let player = AVPlayer()
    private var queue: [[String: Any]] = []
    private var index = 0
    private(set) var currentID = ""
    private var endObserver: NSObjectProtocol?

    private init() {
        endObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime, object: nil, queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.advance()
            }
        }
    }

    /// Reproduce una pista y la cola en la que está. False si el archivo ya no está en el teléfono.
    func play(_ track: [String: Any], queue list: [[String: Any]]) -> Bool {
        guard let url = MusicLibraryStore.playbackURL(for: track) else { return false }
        let id = (track["id"] as? String) ?? ""
        queue = list.isEmpty ? [track] : list
        index = queue.firstIndex(where: { ($0["id"] as? String) == id }) ?? 0
        activateSession()
        currentID = id
        player.replaceCurrentItem(with: AVPlayerItem(url: url))
        player.play()
        return true
    }

    func control(_ action: String, ms: Int) {
        switch action {
        case "play":
            player.play()
        case "pause":
            player.pause()
        case "toggle":
            if player.rate > 0 {
                player.pause()
            } else {
                player.play()
            }
        case "next":
            if index + 1 < queue.count {
                index += 1
                loadCurrent()
            }
        case "previous":
            if currentSeconds() > 3 {
                seek(to: 0)
            } else if index > 0 {
                index -= 1
                loadCurrent()
            } else {
                seek(to: 0)
            }
        case "rewind":
            seek(to: currentSeconds() - 10)
        case "seek":
            seek(to: Double(ms) / 1000)
        case "stop":
            stop()
        default:
            break
        }
    }

    func stop() {
        player.pause()
        player.replaceCurrentItem(with: nil)
        currentID = ""
    }

    func stopIfPlaying(_ id: String) {
        if !currentID.isEmpty && currentID == id {
            stop()
        }
    }

    /// Lo que lee la página (state): la pista, si suena, la posición y la duración en milisegundos.
    func state() -> [String: Any] {
        guard !currentID.isEmpty, queue.indices.contains(index) else { return [:] }
        return [
            "id": currentID,
            "title": (queue[index]["title"] as? String) ?? "",
            "playing": player.rate > 0,
            "position": Int(currentSeconds() * 1000),
            "duration": Int(durationSeconds() * 1000),
        ]
    }

    private func advance() {
        if index + 1 < queue.count {
            index += 1
            loadCurrent()
        } else {
            stop()
        }
    }

    private func loadCurrent() {
        guard queue.indices.contains(index), let url = MusicLibraryStore.playbackURL(for: queue[index]) else {
            stop()
            return
        }
        currentID = (queue[index]["id"] as? String) ?? ""
        player.replaceCurrentItem(with: AVPlayerItem(url: url))
        player.play()
    }

    private func seek(to seconds: Double) {
        player.seek(to: CMTime(seconds: max(0, seconds), preferredTimescale: 600))
    }

    private func currentSeconds() -> Double {
        let seconds = player.currentTime().seconds
        return seconds.isFinite ? seconds : 0
    }

    private func durationSeconds() -> Double {
        let seconds = player.currentItem?.duration.seconds ?? 0
        return seconds.isFinite ? seconds : 0
    }

    private func activateSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }
}

/// Las dos formas de traer música: el selector de archivos (se copian) y la biblioteca del teléfono (se referencian).
@MainActor
enum MusicImport {
    /// «+ Añadir»: el selector de archivos del sistema, con varios a la vez. Al elegir, la página recibe capriMusicImported(n).
    static func pickFiles(session: PageSession?) -> Bool {
        guard let presenter = topViewController() else { return false }
        let delegate = PickDelegate(session: session)
        PickDelegate.current = delegate
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.audio], asCopy: false)
        picker.allowsMultipleSelection = true
        picker.delegate = delegate
        presenter.present(picker, animated: true)
        return true
    }

    /// «Escanear» la música del teléfono (pide permiso la primera vez). Responde después: capriMusicImported(n) o capriMusicImportFailed().
    static func scanDevice(session: PageSession?) -> Bool {
        Task { @MainActor in
            guard await MusicLibraryStore.requestMediaAccess() else {
                session?.run("window.capriMusicImportFailed && capriMusicImportFailed()")
                return
            }
            let added = MusicLibraryStore.add(MusicLibraryStore.deviceEntries())
            session?.run("window.capriMusicImported && capriMusicImported(\(added))")
        }
        return true
    }

    private static func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap { $0.windows }.first { $0.isKeyWindow }
        var top = window?.rootViewController
        while let presented = top?.presentedViewController {
            top = presented
        }
        return top
    }

    /// Recibe la elección del selector y copia los archivos en segundo plano.
    final class PickDelegate: NSObject, UIDocumentPickerDelegate {
        /// Se guarda aquí mientras el selector está abierto (el delegado es débil en UIKit).
        static var current: PickDelegate?
        private weak var session: PageSession?

        init(session: PageSession?) {
            self.session = session
        }

        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            let session = self.session
            Task.detached {
                let entries = urls.compactMap { MusicLibraryStore.copyIn($0) }
                let added = MusicLibraryStore.add(entries)
                await MainActor.run {
                    session?.run("window.capriMusicImported && capriMusicImported(\(added))")
                    MusicImport.PickDelegate.current = nil
                }
            }
        }

        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
            PickDelegate.current = nil
        }
    }
}
