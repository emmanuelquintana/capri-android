import CapriCore
import Foundation

// Ogg Opus para los clips de Capri Voice V8 (CapriVoice.kt, paquetes con assets `.opus`).
// Parte propia y verificable sin biblioteca: demultiplexor Ogg (RFC 3533, con CRC), cabeceras
// OpusHead/OpusTags (RFC 7845), pre-skip, ganancia y recorte final por granulado. La decodificación
// de paquetes Opus va detrás de `OpusPacketDecoding`: hasta que se enlace libopus, falla con
// `decoderUnavailable` y no inventa audio.

enum OggOpusError: Error, LocalizedError, Equatable {
    case notOgg
    case truncated
    case badChecksum
    case notOpus(String)
    case noAudio
    case decoderUnavailable
    case decodeFailed(String)

    var errorDescription: String? {
        switch self {
        case .notOgg: return "El archivo no es un contenedor Ogg"
        case .truncated: return "El archivo Ogg está cortado"
        case .badChecksum: return "Una página Ogg no supera su CRC"
        case .notOpus(let why): return "Cabecera Opus no admitida: \(why)"
        case .noAudio: return "El clip no tiene audio"
        case .decoderUnavailable: return "No hay decodificador Opus enlazado en esta compilación"
        case .decodeFailed(let why): return "Fallo al decodificar Opus: \(why)"
        }
    }
}

/// Contenido de un flujo Opus dentro de Ogg: cabeceras y paquetes de audio.
struct OggOpusContainer: Equatable {
    let serial: UInt32
    let channels: Int
    /// Muestras de 48 kHz por canal que se descartan al empezar.
    let preSkip: Int
    let inputSampleRate: UInt32
    /// Ganancia de salida en Q7.8 dB (OpusHead).
    let outputGainQ8: Int16
    let audioPackets: [[UInt8]]
    /// Granulado de la última página con valor: muestras de 48 kHz, incluido el pre-skip.
    let finalGranule: Int64?
}

/// Demultiplexor Ogg: páginas, segmentos (lacing) y paquetes.
enum OggDemuxer {
    struct Page: Equatable {
        let headerType: UInt8
        let granule: Int64
        let serial: UInt32
        let segments: [UInt8]
        let body: [UInt8]
    }

    struct Stream: Equatable {
        let serial: UInt32
        let packets: [[UInt8]]
        let finalGranule: Int64?
    }

    private static let crcTable: [UInt32] = (0..<256).map { index -> UInt32 in
        var register = UInt32(index) << 24
        for _ in 0..<8 {
            register = (register & 0x8000_0000) != 0 ? (register << 1) ^ 0x04C1_1DB7 : register << 1
        }
        return register
    }

    /// CRC de Ogg (polinomio 0x04C11DB7, sin reflejar, sin xor final).
    static func crc(_ bytes: [UInt8]) -> UInt32 {
        var crc: UInt32 = 0
        for byte in bytes {
            let index = Int(((crc >> 24) & 0xFF) ^ UInt32(byte))
            crc = (crc << 8) ^ crcTable[index]
        }
        return crc
    }

    /// Todas las páginas del archivo, cada una con su CRC comprobado.
    static func pages(in bytes: [UInt8]) throws -> [Page] {
        var pages: [Page] = []
        var offset = 0
        while offset < bytes.count {
            guard bytes.count - offset >= 27 else { throw OggOpusError.truncated }
            guard bytes[offset] == 0x4F, bytes[offset + 1] == 0x67, bytes[offset + 2] == 0x67,
                  bytes[offset + 3] == 0x53, bytes[offset + 4] == 0 else {
                throw OggOpusError.notOgg
            }
            let headerType = bytes[offset + 5]
            let granule = Int64(bitPattern: readUInt64(bytes, offset + 6))
            let serial = readUInt32(bytes, offset + 14)
            let storedCRC = readUInt32(bytes, offset + 22)
            let segmentCount = Int(bytes[offset + 26])
            let tableStart = offset + 27
            let bodyStart = tableStart + segmentCount
            guard bytes.count >= bodyStart else { throw OggOpusError.truncated }
            let segments = Array(bytes[tableStart..<bodyStart])
            let bodyLength = segments.reduce(0) { $0 + Int($1) }
            let pageEnd = bodyStart + bodyLength
            guard bytes.count >= pageEnd else { throw OggOpusError.truncated }

            // El CRC se calcula con el campo de CRC a cero.
            var header = Array(bytes[offset..<pageEnd])
            header[22] = 0
            header[23] = 0
            header[24] = 0
            header[25] = 0
            guard crc(header) == storedCRC else { throw OggOpusError.badChecksum }

            pages.append(Page(
                headerType: headerType,
                granule: granule,
                serial: serial,
                segments: segments,
                body: Array(bytes[bodyStart..<pageEnd])
            ))
            offset = pageEnd
        }
        return pages
    }

    /// Paquetes del primer flujo lógico (el de la página BOS). Un paquete puede abarcar varias páginas.
    static func readStream(_ bytes: [UInt8]) throws -> Stream {
        let all = try pages(in: bytes)
        guard let first = all.first, first.headerType & 0x02 != 0 else {
            throw OggOpusError.notOgg
        }
        var packets: [[UInt8]] = []
        var current: [UInt8] = []
        var finalGranule: Int64?
        for page in all where page.serial == first.serial {
            var cursor = 0
            for lacing in page.segments {
                let length = Int(lacing)
                current.append(contentsOf: page.body[cursor..<(cursor + length)])
                cursor += length
                // Un segmento de menos de 255 bytes cierra el paquete.
                if lacing < 255 {
                    packets.append(current)
                    current = []
                }
            }
            if page.granule != -1 {
                finalGranule = page.granule
            }
        }
        return Stream(serial: first.serial, packets: packets, finalGranule: finalGranule)
    }

    /// Cabeceras Opus y paquetes de audio. Solo mapping family 0 (mono o estéreo), que es lo que usa V8.
    static func container(from bytes: [UInt8]) throws -> OggOpusContainer {
        let stream = try readStream(bytes)
        guard stream.packets.count >= 2 else { throw OggOpusError.notOpus("faltan cabeceras") }
        let head = stream.packets[0]
        guard head.count >= 19, Array(head[0..<8]) == Array("OpusHead".utf8) else {
            throw OggOpusError.notOpus("sin OpusHead")
        }
        guard Array(stream.packets[1].prefix(8)) == Array("OpusTags".utf8) else {
            throw OggOpusError.notOpus("sin OpusTags")
        }
        guard head[8] & 0xF0 == 0 else {
            throw OggOpusError.notOpus("versión \(head[8])")
        }
        let channels = Int(head[9])
        guard channels == 1 || channels == 2 else {
            throw OggOpusError.notOpus("\(channels) canales")
        }
        let family = head[18]
        guard family == 0 else {
            throw OggOpusError.notOpus("mapping family \(family)")
        }
        return OggOpusContainer(
            serial: stream.serial,
            channels: channels,
            preSkip: Int(readUInt16(head, 10)),
            inputSampleRate: readUInt32(head, 12),
            outputGainQ8: Int16(bitPattern: readUInt16(head, 16)),
            audioPackets: Array(stream.packets.dropFirst(2)),
            finalGranule: stream.finalGranule
        )
    }

    static func readUInt64(_ bytes: [UInt8], _ index: Int) -> UInt64 {
        var value: UInt64 = 0
        for k in stride(from: 7, through: 0, by: -1) {
            value = (value << 8) | UInt64(bytes[index + k])
        }
        return value
    }

    static func readUInt32(_ bytes: [UInt8], _ index: Int) -> UInt32 {
        var value: UInt32 = 0
        for k in stride(from: 3, through: 0, by: -1) {
            value = (value << 8) | UInt32(bytes[index + k])
        }
        return value
    }

    static func readUInt16(_ bytes: [UInt8], _ index: Int) -> UInt16 {
        UInt16(bytes[index]) | (UInt16(bytes[index + 1]) << 8)
    }
}

/// Decodificador de paquetes Opus (libopus u otra biblioteca). Es la frontera para cambiarla
/// sin tocar el contenedor.
protocol OpusPacketDecoding {
    /// PCM Float32 intercalado, a 48 kHz, de un paquete. Con `channels` canales, el número de
    /// muestras es múltiplo de `channels`.
    func decode(_ packet: [UInt8]) throws -> [Float]
}

/// Sin biblioteca Opus enlazada: falla con un error claro.
struct UnavailableOpusPacketDecoder: OpusPacketDecoding {
    func decode(_ packet: [UInt8]) throws -> [Float] {
        throw OggOpusError.decoderUnavailable
    }
}

/// Audio de un clip ya decodificado: intercalado, a 48 kHz, tras pre-skip, recorte y ganancia.
struct DecodedOpusClip: Equatable {
    let channels: Int
    let sampleRate: Int
    let samples: [Float]

    var frameCount: Int { samples.count / channels }
    var duration: TimeInterval { Double(frameCount) / Double(sampleRate) }
}

enum OggOpusReader {
    static let outputRate = 48_000

    static func decodeClip(_ bytes: [UInt8], makeDecoder: (Int) throws -> OpusPacketDecoding) throws -> DecodedOpusClip {
        let container = try OggDemuxer.container(from: bytes)
        let channels = container.channels
        let decoder = try makeDecoder(channels)

        var pcm: [Float] = []
        for packet in container.audioPackets {
            let frame = try decoder.decode(packet)
            guard frame.count % channels == 0 else {
                throw OggOpusError.decodeFailed("paquete con muestras sueltas")
            }
            pcm.append(contentsOf: frame)
        }

        // Pre-skip: las primeras muestras del decodificador no son audio del clip.
        let skip = min(container.preSkip * channels, pcm.count)
        pcm.removeFirst(skip)

        // Recorte final: el granulado dice cuántas muestras reales hay (sin el pre-skip).
        if let granule = container.finalGranule {
            let wanted = max(0, Int(granule) - container.preSkip) * channels
            if wanted < pcm.count {
                pcm.removeLast(pcm.count - wanted)
            }
        }

        // Ganancia de cabecera (Q7.8 dB).
        let gainDB = Double(container.outputGainQ8) / 256
        if gainDB != 0 {
            let factor = Float(pow(10, gainDB / 20))
            pcm = pcm.map { $0 * factor }
        }

        guard !pcm.isEmpty else { throw OggOpusError.noAudio }
        return DecodedOpusClip(channels: channels, sampleRate: outputRate, samples: pcm)
    }
}

/// WAV PCM16 con cabecera RIFF (little endian).
enum WaveFile {
    static func header(dataBytes: Int, channels: Int, sampleRate: Int) -> Data {
        var data = Data()
        func ascii(_ text: String) { data.append(contentsOf: Array(text.utf8)) }
        func u32(_ value: Int) {
            let x = UInt32(truncatingIfNeeded: value)
            for shift in stride(from: 0, to: 32, by: 8) {
                data.append(UInt8((x >> UInt32(shift)) & 0xFF))
            }
        }
        func u16(_ value: Int) {
            let x = UInt16(truncatingIfNeeded: value)
            data.append(UInt8(x & 0xFF))
            data.append(UInt8(x >> 8))
        }
        ascii("RIFF")
        u32(36 + dataBytes)
        ascii("WAVE")
        ascii("fmt ")
        u32(16)
        u16(1) // PCM
        u16(channels)
        u32(sampleRate)
        u32(sampleRate * channels * 2)
        u16(channels * 2)
        u16(16)
        ascii("data")
        u32(dataBytes)
        return data
    }

    /// Float32 (-1...1) a PCM16 little endian. Los valores no finitos se convierten en silencio.
    static func pcm16Bytes(_ samples: [Float]) -> Data {
        var data = Data(capacity: samples.count * 2)
        for sample in samples {
            let finite = sample.isFinite ? sample : 0
            let clamped = max(-1, min(1, finite))
            let value = Int16((clamped * 32767).rounded())
            let bits = UInt16(bitPattern: value)
            data.append(UInt8(bits & 0xFF))
            data.append(UInt8(bits >> 8))
        }
        return data
    }

    static func make(samples: [Float], channels: Int, sampleRate: Int) -> Data {
        let pcm = pcm16Bytes(samples)
        return header(dataBytes: pcm.count, channels: channels, sampleRate: sampleRate) + pcm
    }

    /// PCM16 ya crudo (p. ej. la respuesta de la voz en la nube) con su cabecera.
    static func wrapPCM16(_ pcm: Data, channels: Int, sampleRate: Int) -> Data {
        header(dataBytes: pcm.count, channels: channels, sampleRate: sampleRate) + pcm
    }
}

/// Decodifica un clip .ogg a un WAV PCM16 en la caché temporal, para AVAudioPlayer.
/// Sustituye a UnsupportedOpusDecoder cuando hay un `OpusPacketDecoding` real.
final class OggOpusDecoder: AudioClipDecoder {
    private let cacheDirectory: URL
    private let makeDecoder: (Int) throws -> OpusPacketDecoding

    init(
        cacheDirectory: URL = OggOpusDecoder.defaultCacheDirectory,
        makeDecoder: @escaping (Int) throws -> OpusPacketDecoding = { try LibOpusPacketDecoder(channels: $0) }
    ) {
        self.cacheDirectory = cacheDirectory
        self.makeDecoder = makeDecoder
    }

    static var defaultCacheDirectory: URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("capri-opus-wav", isDirectory: true)
    }

    /// Un WAV por contenido (SHA-256 del .ogg): la segunda vez no decodifica otra vez.
    func playableFile(for oggURL: URL) throws -> URL {
        let data = try Data(contentsOf: oggURL)
        let target = cacheDirectory.appendingPathComponent(Sha256Hex.of(data) + ".wav")
        if FileManager.default.fileExists(atPath: target.path) {
            return target
        }
        let clip = try OggOpusReader.decodeClip([UInt8](data), makeDecoder: makeDecoder)
        try FileManager.default.createDirectory(at: cacheDirectory, withIntermediateDirectories: true)
        let wav = WaveFile.make(samples: clip.samples, channels: clip.channels, sampleRate: clip.sampleRate)
        try wav.write(to: target, options: .atomic)
        return target
    }
}
