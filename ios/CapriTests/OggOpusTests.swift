import XCTest
@testable import Capri

/// Demultiplexor Ogg Opus y decodificación con un decodificador falso: no necesitan libopus.
/// Los Ogg se generan aquí (no hay clips .opus de prueba en el repo).
final class OggOpusTests: XCTestCase {
    /// Decodificador de mentira: cada paquete son 960 muestras (20 ms a 48 kHz) de valor 0.5.
    final class FakeOpusDecoder: OpusPacketDecoding {
        private(set) var calls = 0

        func decode(_ packet: [UInt8]) throws -> [Float] {
            calls += 1
            return [Float](repeating: 0.5, count: 960)
        }
    }

    // MARK: - Constructor de Ogg de prueba

    private func le16(_ value: UInt16) -> [UInt8] {
        [UInt8(value & 0xFF), UInt8(value >> 8)]
    }

    private func le32(_ value: UInt32) -> [UInt8] {
        (0..<4).map { UInt8((value >> (8 * UInt32($0))) & 0xFF) }
    }

    private func le64(_ value: UInt64) -> [UInt8] {
        (0..<8).map { UInt8((value >> (8 * UInt64($0))) & 0xFF) }
    }

    /// Tabla de segmentos de un paquete de `count` bytes (255 y, al final, el resto; 0 si cabe justo).
    private func lacing(_ count: Int) -> [UInt8] {
        var table = [UInt8](repeating: 255, count: count / 255)
        table.append(UInt8(count % 255))
        return table
    }

    /// Una página con sus segmentos y cuerpo, con el CRC ya calculado.
    private func rawPage(type: UInt8, granule: Int64, serial: UInt32, sequence: UInt32,
                         segments: [UInt8], body: [UInt8]) -> [UInt8] {
        var page: [UInt8] = Array("OggS".utf8) + [0, type]
        page += le64(UInt64(bitPattern: granule))
        page += le32(serial)
        page += le32(sequence)
        page += [0, 0, 0, 0] // CRC, se rellena abajo
        page += [UInt8(segments.count)]
        page += segments
        page += body
        let crc = OggDemuxer.crc(page)
        let stored = le32(crc)
        page[22] = stored[0]
        page[23] = stored[1]
        page[24] = stored[2]
        page[25] = stored[3]
        return page
    }

    /// Una página con paquetes completos (cada uno termina en su página).
    private func page(type: UInt8, granule: Int64, serial: UInt32, sequence: UInt32, packets: [[UInt8]]) -> [UInt8] {
        var segments: [UInt8] = []
        var body: [UInt8] = []
        for packet in packets {
            segments += lacing(packet.count)
            body += packet
        }
        return rawPage(type: type, granule: granule, serial: serial, sequence: sequence,
                       segments: segments, body: body)
    }

    private func opusHead(channels: UInt8 = 1, preSkip: UInt16 = 312, gainQ8: Int16 = 0) -> [UInt8] {
        var head: [UInt8] = Array("OpusHead".utf8)
        head += [1, channels]
        head += le16(preSkip)
        head += le32(48_000)
        head += le16(UInt16(bitPattern: gainQ8))
        head += [0]
        return head
    }

    private func opusTags() -> [UInt8] {
        Array("OpusTags".utf8) + le32(0) + le32(0)
    }

    /// Un flujo completo: cabeceras y un paquete de audio por página; la última es EOS con `finalGranule`.
    private func stream(audio: [[UInt8]], finalGranule: Int64, preSkip: UInt16 = 312, serial: UInt32 = 7) -> [UInt8] {
        var out = page(type: 0x02, granule: 0, serial: serial, sequence: 0, packets: [opusHead(preSkip: preSkip)])
        out += page(type: 0x00, granule: 0, serial: serial, sequence: 1, packets: [opusTags()])
        for (index, packet) in audio.enumerated() {
            let isLast = index == audio.count - 1
            out += page(type: isLast ? 0x04 : 0x00,
                        granule: isLast ? finalGranule : -1,
                        serial: serial,
                        sequence: UInt32(index + 2),
                        packets: [packet])
        }
        return out
    }

    private func writeTemp(_ bytes: [UInt8], in directory: URL) throws -> URL {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let url = directory.appendingPathComponent("clip.ogg")
        try Data(bytes).write(to: url)
        return url
    }

    private func temporaryDirectory() -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("oggopus-\(UUID().uuidString)", isDirectory: true)
    }

    private func readLE32(_ data: Data, _ offset: Int) -> UInt32 {
        (0..<4).reduce(UInt32(0)) { $0 | (UInt32(data[offset + $1]) << (8 * UInt32($1))) }
    }

    private func readLE16(_ data: Data, _ offset: Int) -> UInt16 {
        UInt16(data[offset]) | (UInt16(data[offset + 1]) << 8)
    }

    // MARK: - Demultiplexado

    func testReadsHeadersAndPacketsIncludingMultiSegmentPacket() throws {
        let small: [UInt8] = Array(1...10)
        let big: [UInt8] = (0..<600).map { UInt8($0 % 251) } // 255 + 255 + 90: tres segmentos
        let bytes = stream(audio: [small, big], finalGranule: 2232)

        let container = try OggDemuxer.container(from: bytes)

        XCTAssertEqual(container.channels, 1)
        XCTAssertEqual(container.preSkip, 312)
        XCTAssertEqual(container.inputSampleRate, 48_000)
        XCTAssertEqual(container.outputGainQ8, 0)
        XCTAssertEqual(container.audioPackets, [small, big])
        XCTAssertEqual(container.finalGranule, 2232)
    }

    func testPacketContinuedOnNextPage() throws {
        let packet: [UInt8] = (0..<300).map { UInt8($0 % 200) }
        var bytes = page(type: 0x02, granule: 0, serial: 9, sequence: 0, packets: [opusHead()])
        bytes += page(type: 0x00, granule: 0, serial: 9, sequence: 1, packets: [opusTags()])
        // El paquete de 300 bytes se parte: 255 en una página (sin cerrar) y 45 en la siguiente.
        bytes += rawPage(type: 0x00, granule: -1, serial: 9, sequence: 2,
                         segments: [255], body: Array(packet[0..<255]))
        bytes += rawPage(type: 0x05, granule: 1272, serial: 9, sequence: 3,
                         segments: [45], body: Array(packet[255...]))

        let container = try OggDemuxer.container(from: bytes)

        XCTAssertEqual(container.audioPackets, [packet])
        XCTAssertEqual(container.finalGranule, 1272)
    }

    func testRejectsCorruptPage() {
        var bytes = stream(audio: [[1, 2, 3]], finalGranule: 1272)
        bytes[bytes.count - 1] ^= 0xFF

        XCTAssertThrowsError(try OggDemuxer.container(from: bytes)) { error in
            XCTAssertEqual(error as? OggOpusError, .badChecksum)
        }
    }

    func testRejectsFileThatIsNotOgg() {
        // Más de 27 bytes (una cabecera de página completa), pero sin "OggS" al principio.
        let bytes: [UInt8] = Array("RIFF0000WAVE".utf8) + [UInt8](repeating: 0, count: 30)

        XCTAssertThrowsError(try OggDemuxer.container(from: bytes)) { error in
            XCTAssertEqual(error as? OggOpusError, .notOgg)
        }
    }

    // MARK: - Decodificación

    func testDecodeDropsPreSkipAndTrimsToFinalGranule() throws {
        // 3 paquetes de 960 muestras = 2880. Pre-skip 312 -> 2568. Granulado 2312 -> 2312 - 312 = 2000 muestras reales.
        let packets: [[UInt8]] = [[UInt8](repeating: 1, count: 40), [UInt8](repeating: 2, count: 40), [UInt8](repeating: 3, count: 40)]
        let bytes = stream(audio: packets, finalGranule: 2312, preSkip: 312)
        let fake = FakeOpusDecoder()

        let clip = try OggOpusReader.decodeClip(bytes, makeDecoder: { _ in fake })

        XCTAssertEqual(fake.calls, 3)
        XCTAssertEqual(clip.channels, 1)
        XCTAssertEqual(clip.sampleRate, 48_000)
        XCTAssertEqual(clip.frameCount, 2000)
        XCTAssertEqual(clip.duration, 2000.0 / 48_000, accuracy: 1e-9)
    }

    func testWithoutOpusLibraryReportsUnavailableDecoder() throws {
        let directory = temporaryDirectory()
        let url = try writeTemp(stream(audio: [[1, 2, 3]], finalGranule: 1272), in: directory)
        let decoder = OggOpusDecoder(cacheDirectory: directory.appendingPathComponent("cache", isDirectory: true), makeDecoder: { _ in UnavailableOpusPacketDecoder() })

        XCTAssertThrowsError(try decoder.playableFile(for: url)) { error in
            XCTAssertEqual(error as? OggOpusError, .decoderUnavailable)
        }
    }

    func testWritesPCM16WaveFileAndReusesCache() throws {
        let directory = temporaryDirectory()
        let url = try writeTemp(stream(audio: [[1], [2], [3]], finalGranule: 2312), in: directory)
        let fake = FakeOpusDecoder()
        let decoder = OggOpusDecoder(cacheDirectory: directory.appendingPathComponent("cache", isDirectory: true),
                                     makeDecoder: { _ in fake })

        let wav = try decoder.playableFile(for: url)
        let data = try Data(contentsOf: wav)

        XCTAssertEqual(data.count, 44 + 2000 * 2)
        XCTAssertEqual(String(decoding: data[0..<4], as: UTF8.self), "RIFF")
        XCTAssertEqual(String(decoding: data[8..<12], as: UTF8.self), "WAVE")
        XCTAssertEqual(readLE16(data, 22), 1, "canales")
        XCTAssertEqual(readLE32(data, 24), 48_000, "frecuencia")
        XCTAssertEqual(readLE16(data, 34), 16, "bits por muestra")
        XCTAssertEqual(readLE32(data, 40), 4000, "bytes de datos")

        // Segunda vez: la caché responde sin decodificar otra vez.
        let again = try decoder.playableFile(for: url)
        XCTAssertEqual(again, wav)
        XCTAssertEqual(fake.calls, 3)
    }
}
