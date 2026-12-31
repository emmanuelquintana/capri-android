import Foundation
import UIKit

/// Chat registrado (chatlog.html, PageActivity «chatlog»): tu historial con ella (chatlog.json), para leerlo o vaciarlo,
/// y «Reportar» una respuesta (como PageActivity.reportReply, que va a /api/report).
enum ChatlogPage {
    static func setUp(_ session: PageSession) {
        session.text("info", PageInfo.json())
        session.text("chatlog", JSONText.make(BridgeStorage.chatLog()))

        session.forward("clearChatlog") { _ in
            try? BridgeStorage.writeData(Data("[]".utf8), BridgeStorage.chatLogFile)
            return NSNull()
        }

        // «⚑ Reportar»: lo que dijiste y lo que contestó van a Emma. La página recibe el resultado en capriReported().
        session.forward("reportReply") { [weak session] args in
            let question = PageArgs.string(args, 0)
            let answer = PageArgs.string(args, 1)
            let text = "[Respuesta de la IA reportada]\nTú: \(question.prefix(300))\nCapri: \(answer.prefix(650))"
            Task {
                let result = await ReportClient.send(text: text)
                await MainActor.run {
                    session?.run("window.capriReported && capriReported(\(CapriBridge.jsString(result)))")
                }
            }
            return NSNull()
        }
    }
}

/// Envía un reporte al sitio (Report.kt): el mismo cuerpo que la app de Android, sin el registro interno.
enum ReportClient {
    static let endpoint = URL(string: "https://capri-web-sdkn.vercel.app/api/report")!
    private static let emailPattern = "[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}"

    /// Claves, tokens y correos (los mismos patrones que Report.clean de Android).
    private static let secretPatterns = [
        "\\b(?:sk|gsk|xai|nvapi|hf|pk|rk)[-_][A-Za-z0-9_\\-]{8,}",
        "AIza[0-9A-Za-z_\\-]{20,}",
        "(?i)\\b(?:bearer|authorization|api[-_]?key|token|key)\\s*[:=]\\s*\\S+",
        "(?i)([?&](?:key|token|api_key|access_token)=)[^&\\s]+",
    ]

    /// Quita claves, tokens y correos antes de salir; con [name] (tu nombre) también el nombre, si tiene 3 letras o más.
    static func clean(_ text: String, name: String? = nil) -> String {
        var t = text
        for pattern in secretPatterns {
            t = t.replacingOccurrences(of: pattern, with: "[clave]", options: .regularExpression)
        }
        t = t.replacingOccurrences(of: emailPattern, with: "[correo]", options: .regularExpression)
        if let name, name.trimmingCharacters(in: .whitespaces).count >= 3 {
            t = t.replacingOccurrences(of: name, with: "[nombre]", options: .caseInsensitive)
        }
        return t
    }

    /// Devuelve "ok", "rate", "off", "bad" o "net", como Report.send. [log] son las últimas líneas del registro
    /// (solo «Reportar con un toque»); [device] el modelo del iPhone (si no, el que da UIDevice).
    static func send(text: String, log: String = "", device: String? = nil) async -> String {
        let system = await MainActor.run { UIDevice.current.systemVersion }
        let model = await MainActor.run { UIDevice.current.model }
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        // Lo que sale se limpia otra vez (Report.clean): ni correos ni claves llegan al sitio.
        let body: [String: Any] = [
            "app": "ios",
            "v": version,
            "os": "iOS \(system)",
            "device": device ?? model,
            "lang": BridgeLanguage.deviceLang,
            "text": String(clean(text).trimmingCharacters(in: .whitespacesAndNewlines).prefix(1000)),
            "log": String(clean(log).prefix(12_000)),
        ]
        guard let payload = try? JSONSerialization.data(withJSONObject: body, options: []) else { return "bad" }

        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        request.httpBody = payload

        let result: (Data, URLResponse)
        do {
            result = try await URLSession.shared.data(for: request)
        } catch {
            return "net"
        }
        let code = (result.1 as? HTTPURLResponse)?.statusCode ?? 0
        let answer = (try? JSONSerialization.jsonObject(with: result.0)) as? [String: Any]
        let error = answer?["error"] as? String ?? ""
        if (200...299).contains(code) { return "ok" }
        if ["rate", "off", "bad"].contains(error) { return error }
        if error == "send" || code == 503 || code == 404 { return "off" }
        if code == 429 { return "rate" }
        return "bad"
    }
}
