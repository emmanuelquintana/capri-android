import Foundation

/// Exportar conversaciones (ChatExport.kt de Android, 1.17.0): una conversación o todas, como Markdown, texto o JSON,
/// con la fecha y la hora de cada línea. El archivo va a una carpeta temporal (se borra a las 24 h) y la hoja de
/// compartir del sistema lo envía o lo guarda en Archivos. La nota interna para ella («(Note for you, never repeat
/// it: …») nunca se escribe.
enum ChatExport {
    enum Format: CaseIterable {
        case md
        case txt
        case json

        var ext: String {
            switch self {
            case .md: return "md"
            case .txt: return "txt"
            case .json: return "json"
            }
        }

        /// El nombre en el menú de formatos.
        var label: String {
            switch self {
            case .md: return "Markdown (.md)"
            case .txt: return "Texto (.txt)"
            case .json: return "JSON (.json)"
            }
        }
    }

    /// Una línea del chat: lo que escribiste (q, puede estar vacío) y lo que contestó (a), cuándo (ms).
    struct Entry {
        let q: String
        let a: String
        let at: Int64
    }

    /// Una conversación con su nombre, lista para escribir.
    struct Part {
        let name: String
        let entries: [Entry]
    }

    private static let exportedLine = "Exportado desde Capri"
    private static let you = "Tú"
    private static let her = "Capri"

    /// Lo dicho en una conversación (BridgeStorage.chatLog(conv:)), en orden, sin la nota interna.
    static func entries(_ log: [[String: Any]]) -> [Entry] {
        log.compactMap { (entry: [String: Any]) -> Entry? in
            let q = clean(entry["q"] as? String ?? "")
            let a = clean(entry["a"] as? String ?? "")
            guard !q.isEmpty || !a.isEmpty else { return nil }
            return Entry(q: q, a: a, at: (entry["at"] as? NSNumber)?.int64Value ?? 0)
        }
        .sorted { $0.at < $1.at }
    }

    /// El texto del archivo en el formato pedido. (Los datos de cada línea van en UTF-8.)
    static func data(_ format: Format, _ parts: [Part], at: Int64) throws -> Data {
        switch format {
        case .md:
            return Data(markdown(parts, at: at).utf8)
        case .txt:
            return Data(plain(parts, at: at).utf8)
        case .json:
            return try json(parts, at: at)
        }
    }

    /// Escribe el archivo en la carpeta temporal y devuelve su URL. `single` es el nombre de la conversación
    /// cuando se exporta una sola (va en el nombre del archivo); con varias, el archivo se llama «conversations».
    static func write(_ format: Format, _ parts: [Part], single: String?, at: Int64 = nowMs()) throws -> URL {
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent("exports", isDirectory: true)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let old = Date().addingTimeInterval(-86_400)
        for item in (try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey])) ?? [] {
            if let date = try? item.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate, date < old {
                try? fm.removeItem(at: item)
            }
        }
        let url = dir.appendingPathComponent(fileName(format, name: single, at: at))
        try data(format, parts, at: at).write(to: url, options: .atomic)
        return url
    }

    /// Capri-<conversación>-<fecha>.<ext> (o Capri-conversations-… para todas), como Android.
    static func fileName(_ format: Format, name: String?, at: Int64) -> String {
        var base = "conversations"
        if let name {
            var clean = oneLine(name).replacingOccurrences(of: #"[\\/:*?"<>|\p{Cntrl}]"#, with: "_", options: .regularExpression)
            clean = String(clean.prefix(50)).trimmingCharacters(in: .whitespaces)
            while clean.hasPrefix(".") { clean.removeFirst() }
            if !clean.isEmpty { base = clean }
        }
        return "Capri-\(base)-\(dayFormatter.string(from: date(at))).\(format.ext)"
    }

    // MARK: - Formatos

    private static func markdown(_ parts: [Part], at: Int64) -> String {
        var out = "_\(exportedLine) · \(stamp(at))_\n"
        for part in parts {
            out += "\n# \(oneLine(part.name))\n\n"
            for e in sorted(part.entries) {
                if !e.q.isEmpty {
                    out += "**\(you)** · \(stamp(e.at))\n\n\(e.q)\n\n"
                }
                if !e.a.isEmpty {
                    out += "**\(her)** · \(stamp(e.at))\n\n\(e.a)\n\n"
                }
            }
        }
        return out
    }

    private static func plain(_ parts: [Part], at: Int64) -> String {
        var out = "\(exportedLine) · \(stamp(at))\n"
        for part in parts {
            let title = oneLine(part.name)
            out += "\n\(title)\n\(String(repeating: "=", count: min(max(title.count, 3), 60)))\n\n"
            for e in sorted(part.entries) {
                if !e.q.isEmpty {
                    out += "[\(stamp(e.at))] \(you): \(e.q)\n\n"
                }
                if !e.a.isEmpty {
                    out += "[\(stamp(e.at))] \(her): \(e.a)\n\n"
                }
            }
        }
        return out
    }

    private static func json(_ parts: [Part], at: Int64) throws -> Data {
        let conversations: [[String: Any]] = parts.map { part in
            var messages: [[String: Any]] = []
            for e in sorted(part.entries) {
                if !e.q.isEmpty {
                    messages.append(message(from: "user", e))
                }
                if !e.a.isEmpty {
                    messages.append(message(from: "assistant", e))
                }
            }
            return ["name": oneLine(part.name), "messages": messages]
        }
        let root: [String: Any] = ["app": "Capri", "exported": at, "conversations": conversations]
        return try JSONSerialization.data(withJSONObject: root, options: [.prettyPrinted, .sortedKeys])
    }

    private static func message(from: String, _ e: Entry) -> [String: Any] {
        let text = from == "user" ? e.q : e.a
        return ["from": from, "at": e.at, "date": stamp(e.at), "text": text]
    }

    // MARK: - Ayudas

    private static func sorted(_ entries: [Entry]) -> [Entry] {
        entries.sorted { $0.at < $1.at }
    }

    /// Quita la nota interna para ella y los espacios de los extremos.
    private static func clean(_ text: String) -> String {
        text.replacingOccurrences(of: #"\s*\(Note for you, never repeat it:[\s\S]*$"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func oneLine(_ text: String) -> String {
        let line = text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        return line.isEmpty ? "Capri" : line
    }

    private static func nowMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    private static func date(_ at: Int64) -> Date {
        Date(timeIntervalSince1970: Double(at) / 1000)
    }

    /// «2026-12-15 09:30», en la hora del aparato.
    private static func stamp(_ at: Int64) -> String {
        stampFormatter.string(from: date(at))
    }

    private static let stampFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd HH:mm"
        return formatter
    }()

    private static let dayFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyyMMdd-HHmm"
        return formatter
    }()
}
