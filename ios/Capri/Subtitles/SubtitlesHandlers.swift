import AVFoundation
import CoreMedia
import Foundation
import UIKit
import UniformTypeIdentifiers

/// «Subtítulos» (1.18, como SubsAudio.kt y el puente de Android). Capri elige un video o audio en el selector del
/// sistema (se copia en la app); su sonido se corta en piezas de 60 s de WAV 16 kHz mono 16 bits en
/// cachés/subs/piece-N.wav, hasta 15 minutos. subtitles.js pide las piezas una a una con "subs:chunk" y las manda
/// solo como sonido. El video nunca sale del teléfono.
enum SubtitlesHandlers {
    /// Métodos que registra este archivo. UnsupportedHandlers debe quitarlos.
    static let handled: Set<String> = ["subs:pick", "subs:chunk", "subs:clear"]
}

/// Registra "subs:pick", "subs:chunk" y "subs:clear" en el puente. Llamar una vez, al crear el puente.
func registerSubtitlesHandlers(_ bridge: CapriBridge) {
    // Abre el selector. La respuesta llega después como evento "subs:ready" (o {cancelled: true} si no se puede abrir).
    bridge.register("subs:pick") { [weak bridge] _ in
        return await MainActor.run { () -> [String: Any] in
            if AppLock.shared.isLocked { return ["error": "locked"] }
            guard let presenter = SubtitlesPicker.topViewController() else { return ["cancelled": true] }
            let delegate = SubsPickDelegate(bridge: bridge)
            SubsPickDelegate.current = delegate
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.movie, .audio], asCopy: true)
            picker.delegate = delegate
            presenter.present(picker, animated: true)
            return ["waiting": true]
        }
    }

    // La pieza i en base64 (o null si no existe).
    bridge.register("subs:chunk") { args in
        guard let index = SubtitlesAudio.pieceIndex(BridgeArgs.double(args, "i")) else { return NSNull() }
        let text: String? = await Task.detached(priority: .userInitiated) {
            SubtitlesAudio.pieceBase64(index: index)
        }.value
        if let text {
            return text
        }
        return NSNull()
    }

    // Borra la caché de subtítulos.
    bridge.register("subs:clear") { _ in
        SubtitlesAudio.clear()
        return true
    }
}

/// Lo que hacen los handlers con UIKit: la ventana de arriba (como topViewController de MusicPage.swift).
@MainActor
enum SubtitlesPicker {
    static func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap { $0.windows }.first { $0.isKeyWindow }
        var top = window?.rootViewController
        while let presented = top?.presentedViewController {
            top = presented
        }
        return top
    }
}

/// Recibe la elección del selector. Cancelar emite {cancelled: true}; elegir corta el sonido en segundo plano y emite
/// {name, chunks, seconds} o {error, name}.
final class SubsPickDelegate: NSObject, UIDocumentPickerDelegate {
    /// Se guarda aquí mientras el selector está abierto (el delegado es débil en UIKit).
    static var current: SubsPickDelegate?
    private weak var bridge: CapriBridge?

    init(bridge: CapriBridge?) {
        self.bridge = bridge
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        SubsPickDelegate.current = nil
        bridge?.emit("subs:ready", ["cancelled": true])
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        SubsPickDelegate.current = nil
        guard let url = urls.first else {
            bridge?.emit("subs:ready", ["cancelled": true])
            return
        }
        let bridge = self.bridge
        Task.detached(priority: .userInitiated) {
            let reply = SubtitlesAudio.cut(url)
            bridge?.emit("subs:ready", reply)
        }
    }
}

/// El sonido en piezas de WAV. Las funciones puras (cabecera y tamaños) son estáticas y no tocan archivos.
enum SubtitlesAudio {
    static let rate = 16_000
    static let chunkSeconds = 60
    static let maxSeconds = 15 * 60
    /// Una pieza que no llega a un segundo no vale la pena (como SubsAudio.kt).
    static let minSeconds = 1
    private static let dirName = "subs"

    // MARK: - Tamaños (puros)

    /// Bytes de PCM por segundo: 16 kHz x 2 bytes (16 bits, mono).
    static var bytesPerSecond: Int { rate * 2 }

    /// Bytes de PCM de una pieza completa (60 s).
    static var chunkBytes: Int { chunkSeconds * bytesPerSecond }

    /// Número máximo de piezas (15 minutos en piezas de 60 s).
    static var maxPieces: Int { maxSeconds / chunkSeconds }

    /// Cuántas piezas hacen falta para [seconds] segundos (redondeando hacia arriba).
    static func pieceCount(seconds: Int) -> Int {
        guard seconds > 0 else { return 0 }
        return (seconds + chunkSeconds - 1) / chunkSeconds
    }

    /// Segundos de una duración: el tope de 15 minutos; 0 si la duración no es un número válido.
    static func clampSeconds(_ duration: Double) -> Int {
        guard duration.isFinite, duration > 0 else { return 0 }
        return min(Int(duration), maxSeconds)
    }

    /// Índice de pieza válido (0 ..< maxPieces) desde un número del puente, o nil.
    static func pieceIndex(_ raw: Double?) -> Int? {
        guard let raw, let index = Int(exactly: raw), index >= 0, index < maxPieces else { return nil }
        return index
    }

    /// Cabecera WAV de 44 bytes (RIFF/WAVE, PCM, mono, 16 kHz, 16 bits) para [dataBytes] bytes de PCM.
    static func wavHeader(dataBytes: Int) -> Data {
        var header = Data()
        header.append(contentsOf: Array("RIFF".utf8))
        header.append(littleEndian32(UInt32(36 + dataBytes)))
        header.append(contentsOf: Array("WAVE".utf8))
        header.append(contentsOf: Array("fmt ".utf8))
        header.append(littleEndian32(16))              // tamaño del bloque fmt
        header.append(littleEndian16(1))               // PCM sin comprimir
        header.append(littleEndian16(1))               // 1 canal
        header.append(littleEndian32(UInt32(rate)))    // muestras por segundo
        header.append(littleEndian32(UInt32(bytesPerSecond)))
        header.append(littleEndian16(2))               // bytes por muestra y canal
        header.append(littleEndian16(16))              // bits por muestra
        header.append(contentsOf: Array("data".utf8))
        header.append(littleEndian32(UInt32(dataBytes)))
        return header
    }

    private static func littleEndian32(_ value: UInt32) -> Data {
        withUnsafeBytes(of: value.littleEndian) { Data($0) }
    }

    private static func littleEndian16(_ value: UInt16) -> Data {
        withUnsafeBytes(of: value.littleEndian) { Data($0) }
    }

    // MARK: - Archivos

    /// cachés/subs (se crea si falta).
    static func cacheDir() -> URL {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
        return caches.appendingPathComponent(dirName, isDirectory: true)
    }

    static func pieceURL(index: Int) -> URL {
        cacheDir().appendingPathComponent("piece-\(index).wav")
    }

    /// Borra todas las piezas (subs:clear).
    static func clear() {
        try? FileManager.default.removeItem(at: cacheDir())
    }

    /// La pieza i en base64 sin saltos de línea, o nil si no existe.
    static func pieceBase64(index: Int) -> String? {
        guard let data = try? Data(contentsOf: pieceURL(index: index)) else { return nil }
        return data.base64EncodedString()
    }

    /// Corta el sonido de [url] en piezas WAV y devuelve la respuesta de subs:ready. Se llama fuera del hilo principal.
    static func cut(_ url: URL) -> [String: Any] {
        let name = String(url.lastPathComponent.prefix(120))
        let scoped = url.startAccessingSecurityScopedResource()
        defer {
            if scoped {
                url.stopAccessingSecurityScopedResource()
            }
        }
        clear()
        let dir = cacheDir()
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)

        let asset = AVURLAsset(url: url)
        guard let track = asset.tracks(withMediaType: .audio).first else {
            return ["error": "no audio", "name": name]
        }
        guard let reader = try? AVAssetReader(asset: asset) else {
            return ["error": "unreadable", "name": name]
        }
        let settings: [String: Any] = [
            AVFormatIDKey: kAudioFormatLinearPCM,
            AVSampleRateKey: rate,
            AVNumberOfChannelsKey: 1,
            AVLinearPCMBitDepthKey: 16,
            AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false,
            AVLinearPCMIsNonInterleaved: false,
        ]
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: settings)
        guard reader.canAdd(output) else {
            return ["error": "unreadable", "name": name]
        }
        reader.add(output)
        guard reader.startReading() else {
            return ["error": "unreadable", "name": name]
        }

        let maxBytes = maxSeconds * bytesPerSecond
        var pcm = Data()
        var total = 0
        var pieces = 0
        while total < maxBytes, let sample = output.copyNextSampleBuffer() {
            guard let block = CMSampleBufferGetDataBuffer(sample) else { continue }
            let length = CMBlockBufferGetDataLength(block)
            guard length > 0 else { continue }
            var bytes = Data(count: length)
            let status = bytes.withUnsafeMutableBytes { raw -> OSStatus in
                guard let base = raw.baseAddress else { return -1 }
                return CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: base)
            }
            guard status == kCMBlockBufferNoErr else { continue }
            // Nunca más de 15 minutos: se recorta lo que sobra de la última lectura.
            if bytes.count > maxBytes - total {
                bytes = Data(bytes.prefix(maxBytes - total))
            }
            total += bytes.count
            pcm.append(bytes)
            while pcm.count >= chunkBytes {
                guard writePiece(index: pieces, pcm: pcm.prefix(chunkBytes)) else { break }
                pieces += 1
                pcm = Data(pcm.dropFirst(chunkBytes))
            }
        }
        reader.cancelReading()
        // El resto, si pasa de un segundo, es la última pieza.
        if pcm.count >= minSeconds * bytesPerSecond, writePiece(index: pieces, pcm: pcm) {
            pieces += 1
        }

        if pieces == 0 {
            return ["error": reader.status == .failed ? "unreadable" : "empty", "name": name]
        }
        let duration = clampSeconds(asset.duration.seconds)
        let seconds = duration > 0 ? duration : min(pieces * chunkSeconds, maxSeconds)
        return ["name": name, "chunks": pieces, "seconds": seconds]
    }

    /// Escribe una pieza WAV (cabecera + PCM). Devuelve false si no se pudo escribir.
    private static func writePiece(index: Int, pcm: Data) -> Bool {
        var file = wavHeader(dataBytes: pcm.count)
        file.append(pcm)
        do {
            try file.write(to: pieceURL(index: index), options: .atomic)
            return true
        } catch {
            return false
        }
    }
}
