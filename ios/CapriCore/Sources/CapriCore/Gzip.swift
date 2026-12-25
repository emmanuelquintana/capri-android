import Foundation
#if canImport(Compression)
import Compression
#endif

/// gzip (RFC 1952) para la copia de la cuenta, igual que GZIPOutputStream / GZIPInputStream de Android. Sin paquetes nuevos:
/// el deflate sale del framework Compression (COMPRESSION_ZLIB es deflate «crudo», sin cabecera zlib); la cabecera gzip,
/// el CRC32 y el tamaño se escriben y comprueban aquí. Sin Compression (Linux), compress/decompress dan `unsupported`.
public enum Gzip {
    public enum Failure: Error, Equatable {
        /// Este sistema no trae el framework Compression.
        case unsupported
        /// No es gzip válido, o el CRC o el tamaño no cuadran.
        case malformed
        /// Demasiado grande para leerlo en memoria.
        case tooBig
    }

    /// Tope de lo que se descomprime (la copia sin comprimir va a unos pocos MB).
    public static let maxOutputBytes = 200_000_000

    // MARK: - Comprimir

    public static func compress(_ input: Data) throws -> Data {
        #if canImport(Compression)
        var out = Data([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00])
        out.append(try rawDeflate(input))
        appendLE32(&out, crc32(input))
        appendLE32(&out, UInt32(truncatingIfNeeded: input.count))
        return out
        #else
        throw Failure.unsupported
        #endif
    }

    #if canImport(Compression)
    private static func rawDeflate(_ input: Data) throws -> Data {
        // Un deflate crudo nunca crece más que esto (bloques «stored»); el vacío se escribe a mano (un bloque final vacío).
        guard !input.isEmpty else { return Data([0x03, 0x00]) }
        let capacity = input.count + input.count / 8 + 1024
        var output = Data(count: capacity)
        let written: Int = output.withUnsafeMutableBytes { dst -> Int in
            input.withUnsafeBytes { src -> Int in
                compression_encode_buffer(
                    dst.baseAddress!.assumingMemoryBound(to: UInt8.self), capacity,
                    src.baseAddress!.assumingMemoryBound(to: UInt8.self), input.count,
                    nil, COMPRESSION_ZLIB)
            }
        }
        guard written > 0 else { throw Failure.tooBig }
        return Data(output.prefix(written))
    }
    #endif

    // MARK: - Descomprimir

    public static func decompress(_ gz: Data) throws -> Data {
        #if canImport(Compression)
        let b = [UInt8](gz)
        guard b.count >= 18, b[0] == 0x1f, b[1] == 0x8b, b[2] == 8 else { throw Failure.malformed }
        let flags = b[3]
        var pos = 10
        if (flags & 0x04) != 0 { // FEXTRA: longitud de 2 bytes y datos
            guard pos + 2 <= b.count else { throw Failure.malformed }
            pos += 2 + (Int(b[pos]) | (Int(b[pos + 1]) << 8))
        }
        for bit: UInt8 in [0x08, 0x10] where (flags & bit) != 0 { // FNAME y FCOMMENT: texto terminado en cero
            while pos < b.count && b[pos] != 0 { pos += 1 }
            pos += 1
        }
        if (flags & 0x02) != 0 { pos += 2 } // FHCRC
        guard pos <= b.count - 8 else { throw Failure.malformed }
        let crc = le32(b, b.count - 8)
        let size = le32(b, b.count - 4)
        guard Int(size) <= maxOutputBytes else { throw Failure.tooBig }
        let plain = try rawInflate(Data(b[pos..<(b.count - 8)]), size: Int(size))
        guard crc32(plain) == crc, UInt32(truncatingIfNeeded: plain.count) == size else { throw Failure.malformed }
        return plain
        #else
        throw Failure.unsupported
        #endif
    }

    #if canImport(Compression)
    /// [size] sale de la cola gzip (ISIZE): el búfer se reserva con ese tamaño y se exige que salga justo ese.
    private static func rawInflate(_ packed: Data, size: Int) throws -> Data {
        guard size > 0 else { return Data() }
        guard !packed.isEmpty else { throw Failure.malformed }
        var output = Data(count: size)
        let written: Int = output.withUnsafeMutableBytes { dst -> Int in
            packed.withUnsafeBytes { src -> Int in
                compression_decode_buffer(
                    dst.baseAddress!.assumingMemoryBound(to: UInt8.self), size,
                    src.baseAddress!.assumingMemoryBound(to: UInt8.self), packed.count,
                    nil, COMPRESSION_ZLIB)
            }
        }
        guard written == size else { throw Failure.malformed }
        return output
    }
    #endif

    // MARK: - CRC32 y enteros little endian

    private static let crcTable: [UInt32] = (0..<256).map { n -> UInt32 in
        var c = UInt32(n)
        for _ in 0..<8 {
            c = (c & 1) != 0 ? (0xEDB8_8320 ^ (c >> 1)) : (c >> 1)
        }
        return c
    }

    /// CRC-32 (polinomio 0xEDB88320), el mismo que java.util.zip.CRC32.
    public static func crc32(_ data: Data) -> UInt32 {
        var crc: UInt32 = 0xFFFF_FFFF
        for byte in data {
            crc = crcTable[Int((crc ^ UInt32(byte)) & 0xff)] ^ (crc >> 8)
        }
        return crc ^ 0xFFFF_FFFF
    }

    private static func appendLE32(_ out: inout Data, _ value: UInt32) {
        out.append(contentsOf: [
            UInt8(value & 0xff),
            UInt8((value >> 8) & 0xff),
            UInt8((value >> 16) & 0xff),
            UInt8(value >> 24),
        ])
    }

    private static func le32(_ b: [UInt8], _ at: Int) -> UInt32 {
        UInt32(b[at]) | (UInt32(b[at + 1]) << 8) | (UInt32(b[at + 2]) << 16) | (UInt32(b[at + 3]) << 24)
    }
}
