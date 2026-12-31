import Foundation
import WebKit

/// Un rango de bytes pedido con la cabecera Range (RFC 7233): un trozo, o fuera del archivo (416).
enum ByteRange: Equatable {
    case part(Range<Int>)
    case unsatisfiable

    /// «bytes=a-b», «bytes=a-» (hasta el final) o «bytes=-n» (los últimos n). Nil si no es uno de esos
    /// (p. ej. varios rangos, o basura): en ese caso se sirve el archivo entero.
    static func parse(_ header: String, length: Int) -> ByteRange? {
        let spec = header.trimmingCharacters(in: .whitespaces)
        let unit = "bytes="
        guard spec.lowercased().hasPrefix(unit), !spec.contains(",") else { return nil }
        let pair = spec.dropFirst(unit.count).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard pair.count == 2 else { return nil }
        let first = String(pair[0]).trimmingCharacters(in: .whitespaces)
        let last = String(pair[1]).trimmingCharacters(in: .whitespaces)

        if first.isEmpty {
            // los últimos n bytes
            guard let n = Int(last), n > 0 else { return nil }
            guard length > 0 else { return .unsatisfiable }
            return .part(max(0, length - n)..<length)
        }
        guard let start = Int(first), start >= 0 else { return nil }
        guard start < length else { return .unsatisfiable }
        var end = length - 1
        if !last.isEmpty {
            guard let requested = Int(last), requested >= start else { return nil }
            end = min(requested, length - 1)
        }
        return .part(start..<(end + 1))
    }
}

/// Sirve `capri-app://assets/<ruta>` desde la carpeta `assets` del bundle (la que Android sirve en
/// appassets.androidplatform.net). Solo lectura, nunca fuera de esa carpeta. Con Range (Safari lo pide para <audio>)
/// responde trozos 206; m4a va como audio/mp4.
final class AssetSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "capri-app"

    /// Respuesta ya preparada; se lee en segundo plano.
    private struct Reply {
        let status: Int
        let mime: String
        let data: Data

        static let notFound = Reply(status: 404, mime: "text/plain; charset=utf-8", data: Data())
    }

    private let root: URL?
    private let queue = DispatchQueue(label: "io.github.emmanuelquintana.capri.assets", qos: .userInitiated)
    /// Tareas en curso. Solo se toca en el hilo principal (WebKit llama a start y stop allí).
    private var tasks: [ObjectIdentifier: WKURLSchemeTask] = [:]

    override init() {
        root = Bundle.main.resourceURL?.appendingPathComponent("assets", isDirectory: true)
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let key = ObjectIdentifier(urlSchemeTask)
        tasks[key] = urlSchemeTask
        let url = urlSchemeTask.request.url
        let root = self.root
        queue.async {
            let reply = AssetSchemeHandler.load(url, root: root)
            DispatchQueue.main.async { [weak self] in
                self?.finish(key, reply)
            }
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        tasks[ObjectIdentifier(urlSchemeTask)] = nil
    }

    // MARK: - Respuesta (hilo principal)

    private func finish(_ key: ObjectIdentifier, _ reply: Reply) {
        // parada por WebKit antes de terminar: no se responde nada
        guard let task = tasks.removeValue(forKey: key) else { return }
        let requestURL = task.request.url ?? URL(fileURLWithPath: "/")
        let total = reply.data.count
        var status = reply.status
        var body = reply.data
        var headers = [
            "Content-Type": reply.mime,
            "Accept-Ranges": "bytes",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        ]
        // Safari/WebKit pide trozos (Range) para reproducir <audio> y <video>: se responde 206 con Content-Range,
        // o 416 si el rango cae fuera. Un Range que no se entiende (o de varios trozos) se sirve entero, como antes.
        if reply.status == 200, let spec = task.request.value(forHTTPHeaderField: "Range"),
           let range = ByteRange.parse(spec, length: total) {
            switch range {
            case .part(let bytes):
                status = 206
                body = reply.data.subdata(in: bytes)
                headers["Content-Range"] = "bytes \(bytes.lowerBound)-\(bytes.upperBound - 1)/\(total)"
            case .unsatisfiable:
                status = 416
                body = Data()
                headers["Content-Range"] = "bytes */\(total)"
            }
        }
        headers["Content-Length"] = String(body.count)
        guard let response = HTTPURLResponse(url: requestURL, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            task.didFailWithError(URLError(.cannotParseResponse))
            return
        }
        task.didReceive(response)
        if !body.isEmpty {
            task.didReceive(body)
        }
        task.didFinish()
    }

    // MARK: - Archivos (cualquier hilo)

    private static func load(_ url: URL?, root: URL?) -> Reply {
        guard let url, let root, url.host == "assets" else { return .notFound }
        // url.path ya viene decodificado: %2e%2e cuenta como ".."
        let path = url.path
        guard !path.isEmpty, !path.contains("..") else { return .notFound }
        let relative = String(path.drop(while: { $0 == "/" }))
        guard !relative.isEmpty else { return .notFound }

        // Skins y efectos de la comunidad: skins/<nombre> sale de SkinStore (index.json, fx.json o <id>.png), nunca de otra carpeta.
        if relative.hasPrefix("skins/") {
            let name = String(relative.dropFirst("skins/".count))
            guard let file = SkinStore.servedFile(name),
                  let data = try? Data(contentsOf: file, options: .mappedIfSafe)
            else { return .notFound }
            return Reply(status: 200, mime: mime(for: file.pathExtension.lowercased()), data: data)
        }

        let file = root.appendingPathComponent(relative)
        let base = root.standardizedFileURL.path + "/"
        guard file.standardizedFileURL.path.hasPrefix(base) else { return .notFound }

        var isDirectory: ObjCBool = false
        guard FileManager.default.fileExists(atPath: file.path, isDirectory: &isDirectory),
              !isDirectory.boolValue,
              let data = try? Data(contentsOf: file, options: .mappedIfSafe)
        else { return .notFound }

        return Reply(status: 200, mime: mime(for: file.pathExtension.lowercased()), data: data)
    }

    private static func mime(for ext: String) -> String {
        switch ext {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "png": return "image/png"
        case "webp": return "image/webp"
        case "jpg", "jpeg": return "image/jpeg"
        case "svg": return "image/svg+xml"
        case "ttf": return "font/ttf"
        case "woff2": return "font/woff2"
        case "ogg": return "audio/ogg"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "m4a": return "audio/mp4"
        case "wasm": return "application/wasm"
        default: return "application/octet-stream"
        }
    }
}
