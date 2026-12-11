import Foundation
import WebKit

/// Sirve `capri-app://assets/<ruta>` desde la carpeta `assets` del bundle (la que Android sirve en
/// appassets.androidplatform.net). Solo lectura, nunca fuera de esa carpeta.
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
        let headers = [
            "Content-Type": reply.mime,
            "Content-Length": String(reply.data.count),
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        ]
        guard let response = HTTPURLResponse(url: requestURL, statusCode: reply.status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            task.didFailWithError(URLError(.cannotParseResponse))
            return
        }
        task.didReceive(response)
        task.didReceive(reply.data)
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
