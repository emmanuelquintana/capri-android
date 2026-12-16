import Compression
import Foundation

/// ZIP escrito y leído a mano (sin paquetes externos): al escribir, entradas «stored» (sin compresión); al leer,
/// «stored» y «deflate» (el flujo raw deflate del framework Compression, COMPRESSION_ZLIB), con CRC32 comprobado.
/// Solo sirve para la copia de Capri (copia.json y LEEME.txt): no hay ZIP64 ni cifrado, y no se extrae nada a disco.
enum CopyZip {
    struct Entry {
        let name: String
        let data: Data
    }

    enum ZipError: Error {
        case malformed
        case unsupported
        case tooBig
    }

    /// Límites de lectura: una copia de Capri pesa unos pocos MB; esto evita que un ZIP abusivo llene la memoria.
    static let maxEntryBytes = 100_000_000
    static let maxTotalBytes = 200_000_000

    // MARK: - Escritura (stored)

    static func make(_ entries: [Entry], at date: Date = Date()) throws -> Data {
        guard entries.count < 0xFFFF else { throw ZipError.tooBig }
        let (time, day) = dosStamp(date)
        var body = Data()
        var central = Data()
        for entry in entries {
            let name = Data(entry.name.utf8)
            let size = entry.data.count
            guard size < 0xFFFF_FFFF, body.count < 0xFFFF_FFFF else { throw ZipError.tooBig }
            let crc = crc32(entry.data)
            let offset = body.count

            // Cabecera local (30 bytes + nombre). Flag 0x0800: nombres en UTF-8.
            body.append(u32(0x0403_4B50))
            body.append(u16(20))
            body.append(u16(0x0800))
            body.append(u16(0))
            body.append(u16(time))
            body.append(u16(day))
            body.append(u32(crc))
            body.append(u32(UInt32(size)))
            body.append(u32(UInt32(size)))
            body.append(u16(UInt16(name.count)))
            body.append(u16(0))
            body.append(name)
            body.append(entry.data)

            // Cabecera del directorio central (46 bytes + nombre).
            central.append(u32(0x0201_4B50))
            central.append(u16(20))
            central.append(u16(20))
            central.append(u16(0x0800))
            central.append(u16(0))
            central.append(u16(time))
            central.append(u16(day))
            central.append(u32(crc))
            central.append(u32(UInt32(size)))
            central.append(u32(UInt32(size)))
            central.append(u16(UInt16(name.count)))
            central.append(u16(0))
            central.append(u16(0))
            central.append(u16(0))
            central.append(u16(0))
            central.append(u32(0))
            central.append(u32(UInt32(offset)))
            central.append(name)
        }
        guard body.count + central.count < 0xFFFF_FFFF else { throw ZipError.tooBig }

        // Fin del directorio central (22 bytes).
        var out = body
        let centralOffset = body.count
        out.append(central)
        out.append(u32(0x0605_4B50))
        out.append(u16(0))
        out.append(u16(0))
        out.append(u16(UInt16(entries.count)))
        out.append(u16(UInt16(entries.count)))
        out.append(u32(UInt32(central.count)))
        out.append(u32(UInt32(centralOffset)))
        out.append(u16(0))
        return out
    }

    // MARK: - Lectura (stored y deflate)

    static func read(_ data: Data) throws -> [String: Data] {
        let bytes = [UInt8](data)

        func le16(_ at: Int) throws -> Int {
            guard at >= 0, at + 2 <= bytes.count else { throw ZipError.malformed }
            return Int(bytes[at]) | Int(bytes[at + 1]) << 8
        }
        func le32(_ at: Int) throws -> Int {
            guard at >= 0, at + 4 <= bytes.count else { throw ZipError.malformed }
            return Int(bytes[at]) | Int(bytes[at + 1]) << 8 | Int(bytes[at + 2]) << 16 | Int(bytes[at + 3]) << 24
        }

        // El directorio central está al final: se busca la firma del fin (con un comentario de hasta 64 KB).
        guard bytes.count >= 22 else { throw ZipError.malformed }
        var eocd = -1
        var i = bytes.count - 22
        let lowest = max(0, bytes.count - 22 - 0xFFFF)
        while i >= lowest {
            if try le32(i) == 0x0605_4B50 {
                eocd = i
                break
            }
            i -= 1
        }
        guard eocd >= 0 else { throw ZipError.malformed }

        let count = try le16(eocd + 10)
        var pos = try le32(eocd + 16)
        if count == 0xFFFF || pos == 0xFFFF_FFFF { throw ZipError.unsupported } // ZIP64 no

        var files: [String: Data] = [:]
        var total = 0
        for _ in 0..<count {
            guard try le32(pos) == 0x0201_4B50 else { throw ZipError.malformed }
            let method = try le16(pos + 10)
            let crc = try le32(pos + 16)
            let packedSize = try le32(pos + 20)
            let size = try le32(pos + 24)
            let nameLength = try le16(pos + 28)
            let extraLength = try le16(pos + 30)
            let commentLength = try le16(pos + 32)
            let localOffset = try le32(pos + 42)
            let nameStart = pos + 46
            guard nameStart + nameLength <= bytes.count,
                  let name = String(bytes: bytes[nameStart..<(nameStart + nameLength)], encoding: .utf8) else {
                throw ZipError.malformed
            }
            pos = nameStart + nameLength + extraLength + commentLength

            guard size <= maxEntryBytes else { throw ZipError.tooBig }
            total += size
            guard total <= maxTotalBytes else { throw ZipError.tooBig }
            if name.hasSuffix("/") { continue } // carpetas

            guard try le32(localOffset) == 0x0403_4B50 else { throw ZipError.malformed }
            let localNameLength = try le16(localOffset + 26)
            let localExtraLength = try le16(localOffset + 28)
            let start = localOffset + 30 + localNameLength + localExtraLength
            guard start + packedSize <= bytes.count else { throw ZipError.malformed }
            let packed = Data(bytes[start..<(start + packedSize)])

            let content: Data
            switch method {
            case 0:
                content = packed
            case 8:
                guard let inflated = inflate(packed, limit: size) else { throw ZipError.malformed }
                content = inflated
            default:
                throw ZipError.unsupported
            }
            guard content.count == size, crc32(content) == UInt32(crc) else { throw ZipError.malformed }
            files[name] = content
        }
        return files
    }

    /// Descomprime un flujo raw deflate (sin cabecera zlib) con el framework Compression. nil si está roto o
    /// si pasa del tamaño declarado.
    private static func inflate(_ packed: Data, limit: Int) -> Data? {
        let input = [UInt8](packed)
        let dummy = UnsafeMutablePointer<UInt8>.allocate(capacity: 1)
        defer { dummy.deallocate() }
        var stream = compression_stream(dst_ptr: dummy, dst_size: 0, src_ptr: UnsafePointer(dummy), src_size: 0, state: nil)
        guard compression_stream_init(&stream, COMPRESSION_STREAM_DECODE, COMPRESSION_ZLIB) == COMPRESSION_STATUS_OK else {
            return nil
        }
        defer { compression_stream_destroy(&stream) }

        let chunkSize = 64 * 1024
        var chunk = [UInt8](repeating: 0, count: chunkSize)
        var out = Data()
        return input.withUnsafeBufferPointer { source -> Data? in
            stream.src_ptr = source.baseAddress ?? UnsafePointer(dummy)
            stream.src_size = source.count
            let flags = Int32(COMPRESSION_STREAM_FINALIZE.rawValue)
            while true {
                var status = COMPRESSION_STATUS_ERROR
                var produced = 0
                chunk.withUnsafeMutableBufferPointer { destination in
                    stream.dst_ptr = destination.baseAddress ?? dummy
                    stream.dst_size = chunkSize
                    status = compression_stream_process(&stream, flags)
                    produced = chunkSize - stream.dst_size
                }
                out.append(contentsOf: chunk[0..<produced])
                if out.count > limit { return nil }
                if status == COMPRESSION_STATUS_END { return out }
                if status == COMPRESSION_STATUS_ERROR { return nil }
                if produced == 0 && stream.src_size == 0 { return nil } // se acabó la entrada sin fin del flujo
            }
        }
    }

    // MARK: - Ayudas

    private static let crcTable: [UInt32] = (0..<256).map { value -> UInt32 in
        var c = UInt32(value)
        for _ in 0..<8 {
            c = (c & 1) != 0 ? 0xEDB8_8320 ^ (c >> 1) : c >> 1
        }
        return c
    }

    /// CRC32 (el de ZIP, polinomio 0xEDB88320).
    static func crc32(_ data: Data) -> UInt32 {
        var crc: UInt32 = 0xFFFF_FFFF
        for byte in data {
            crc = crcTable[Int((crc ^ UInt32(byte)) & 0xFF)] ^ (crc >> 8)
        }
        return crc ^ 0xFFFF_FFFF
    }

    /// Hora y fecha en formato MS-DOS, como las guarda ZIP.
    private static func dosStamp(_ date: Date) -> (UInt16, UInt16) {
        let parts = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
        let year = max((parts.year ?? 1980) - 1980, 0)
        let time = ((parts.hour ?? 0) << 11) | ((parts.minute ?? 0) << 5) | ((parts.second ?? 0) / 2)
        let day = (year << 9) | ((parts.month ?? 1) << 5) | (parts.day ?? 1)
        return (UInt16(truncatingIfNeeded: time), UInt16(truncatingIfNeeded: day))
    }

    private static func u16(_ value: UInt16) -> Data {
        withUnsafeBytes(of: value.littleEndian) { Data($0) }
    }

    private static func u32(_ value: UInt32) -> Data {
        withUnsafeBytes(of: value.littleEndian) { Data($0) }
    }
}
