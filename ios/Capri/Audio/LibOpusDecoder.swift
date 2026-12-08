import Foundation
import YbridOpus

// Decodificador Opus real: libopus 1.3.1 enlazado por el paquete SPM YbridOpus (xcframework, MIT).
// Usa la API C estándar (opus.h). Sin @_silgen_name: el módulo debe exponer las cabeceras C.
//
// Un decodificador por clip (OggOpusReader llama a makeDecoder en cada decodeClip), así que no hace
// falta reiniciar el estado (OPUS_RESET_STATE). opus_decoder_ctl es variádica y Swift no la importa.

final class LibOpusPacketDecoder: OpusPacketDecoding {
    /// Máximo de muestras por canal de una trama (120 ms a 48 kHz), opus_defines.h.
    static let maxFrameSize = 5760
    static let sampleRate: Int32 = 48_000

    private let channels: Int
    private var decoder: OpaquePointer?
    /// Búfer reutilizado para cada paquete: maxFrameSize muestras por canal.
    private var scratch: [Float]

    init(channels: Int) throws {
        guard channels == 1 || channels == 2 else {
            throw OggOpusError.notOpus("\(channels) canales")
        }
        self.channels = channels
        var error: Int32 = 0
        guard let created = opus_decoder_create(Self.sampleRate, Int32(channels), &error) else {
            throw OggOpusError.decodeFailed("opus_decoder_create devolvió el código \(error)")
        }
        decoder = created
        scratch = [Float](repeating: 0, count: Self.maxFrameSize * channels)
    }

    deinit {
        if let decoder {
            opus_decoder_destroy(decoder)
        }
    }

    /// PCM Float32 intercalado a 48 kHz. Un paquete vacío produce pérdida de trama (PLC), como libopus.
    func decode(_ packet: [UInt8]) throws -> [Float] {
        guard let decoder else { throw OggOpusError.decoderUnavailable }
        let channels = self.channels
        let frames: Int32 = scratch.withUnsafeMutableBufferPointer { out in
            packet.withUnsafeBufferPointer { input in
                opus_decode_float(
                    decoder,
                    input.baseAddress,
                    Int32(input.count),
                    out.baseAddress!,
                    Int32(Self.maxFrameSize),
                    0
                )
            }
        }
        guard frames >= 0 else {
            throw OggOpusError.decodeFailed("opus_decode_float devolvió el código \(frames)")
        }
        return Array(scratch.prefix(Int(frames) * channels))
    }
}
