import EventKit
import Foundation
import UIKit
import Vision

/// Métodos de datos del puente (Android 1.17): portapapeles, leer un enlace, la foto del ticket (Vision, en el
/// propio iPhone), el calendario (EventKit, solo lectura), las imágenes que Capri dibuja y las notas de voz (no
/// portadas en iOS). Mismos nombres y respuestas que HostBridge.kt, PageReader.kt, Receipt.kt, Agenda.kt, ImageFiles.kt.
enum DataHandlers {
    /// Métodos que registra este archivo (se restan de UnsupportedHandlers.names).
    static let handled: Set<String> = [
        "clipboard:write",
        "page:read",
        "receipt:ocr",
        "calendar:state", "calendar:between", "agenda:recent",
        "image:save", "image:open", "image:ibis",
        "voicenote:read", "voicenote:wav", "voicenote:drop",
    ]
}

/// Registra los handlers de DataHandlers.handled. Debe llamarse desde CapriBridge.makeDefault() antes de UnsupportedHandlers.
func registerDataHandlers(_ bridge: CapriBridge) {
    // Copia lo que escribe la página (dictate.js, link.js). Mismo límite que ClipboardWrite de Android: 20 000 caracteres.
    bridge.register("clipboard:write") { args in
        let text = BridgeArgs.string(args, "text")
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, text.utf16.count <= 20_000 else {
            return false
        }
        await MainActor.run { UIPasteboard.general.string = text }
        return true
    }

    // «Resume este enlace» (reader.js): la página recibe { ok, status, url, type, html, cut, title, text }.
    bridge.register("page:read") { args in
        if AppLock.shared.isLocked { return ["ok": false, "code": "locked"] as [String: Any] }
        return try await PageFetch.read(BridgeArgs.string(args, "url"))
    }

    // «Foto del ticket» (receipt.js): { ok, boxes: [{ text, left, top, right, bottom }] }, como Receipt.kt.
    bridge.register("receipt:ocr") { args in
        if AppLock.shared.isLocked { return ["ok": false, "code": "error"] as [String: Any] }
        let image = BridgeArgs.string(args, "image")
        do {
            let boxes = try await ReceiptReader.read(base64: image)
            let reply: [String: Any] = ["ok": true, "boxes": boxes]
            return reply
        } catch {
            let reply: [String: Any] = ["ok": false, "code": "error"]
            return reply
        }
    }

    // Mi agenda y «qué tengo mañana» (calendar.js): el calendario, solo para leer.
    bridge.register("calendar:state") { _ in
        let on = await CalendarReader.isOn()
        let reply: [String: Any] = ["on": on]
        return reply
    }

    bridge.register("calendar:between") { args in
        let from = BridgeArgs.double(args, "from") ?? 0
        let to = BridgeArgs.double(args, "to") ?? 0
        return await CalendarReader.between(fromMs: from, toMs: to)
    }

    // Lo último de tu calendario (initiative.js): {id, title, begin, end}, como Agenda.recentEvents.
    bridge.register("agenda:recent") { _ in
        await CalendarReader.recent()
    }

    // Dibujos de Capri (image.js): se guardan en Documents/Capri-imagenes y se abren con la hoja de compartir.
    bridge.register("image:save") { args in
        let name = BridgeArgs.string(args, "name")
        let b64 = BridgeArgs.string(args, "b64")
        return CapriImages.save(name: name, b64: b64)
    }

    bridge.register("image:open") { args in
        let name = BridgeArgs.string(args, "name")
        return await CapriImages.share(name: name)
    }

    // ibisPaint no está en este puente de iOS: la página no lo ofrece.
    bridge.register("image:ibis") { _ in false }

    // Las notas de voz (VoiceNote.kt) no se resumen en iOS: la página dice «no disponible».
    bridge.register("voicenote:read") { _ in
        let reply: [String: Any] = ["ok": false, "code": "unsupported"]
        return reply
    }

    bridge.register("voicenote:wav") { _ in
        let reply: [String: Any] = ["ok": false, "code": "unsupported"]
        return reply
    }

    bridge.register("voicenote:drop") { _ in NSNull() }
}

// MARK: - Portapapeles y enlaces

/// Lee una página pública como PageReader.kt, con las reglas de iOS: solo https (puerto 443), sin usuario ni contraseña,
/// 10 s y 2 MB como máximo, y sin direcciones de la red local.
enum PageFetch {
    static let maxBytes = 2 * 1024 * 1024
    /// Igual que PAGE.TEXT_MAX de page-core.js: el texto que recibe la IA de la página.
    static let textMax = 12_000
    static let timeout: TimeInterval = 10

    /// Sin caché, sin cookies y sin nada guardado: la página no debe dejar rastro.
    static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = PageFetch.timeout
        config.timeoutIntervalForResource = PageFetch.timeout
        config.httpShouldSetCookies = false
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: config)
    }()

    static func read(_ link: String) async throws -> [String: Any] {
        let trimmed = link.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed), url.scheme?.lowercased() == "https",
              url.user == nil, url.password == nil, url.port == nil || url.port == 443,
              let host = url.host, isPublicHost(host) else {
            return ["ok": false, "code": "blocked"]
        }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        request.httpMethod = "GET"
        request.setValue("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
                         forHTTPHeaderField: "User-Agent")
        request.setValue("text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.1", forHTTPHeaderField: "Accept")

        let result: (Data, URLResponse)
        do {
            result = try await session.data(for: request)
        } catch {
            return ["ok": false, "code": "failed"]
        }
        let (data, response) = result
        guard let http = response as? HTTPURLResponse else {
            return ["ok": false, "code": "failed"]
        }
        // Los redirects los sigue URLSession: el destino final también debe ser https y público.
        let finalURL = http.url ?? url
        guard finalURL.scheme?.lowercased() == "https", let finalHost = finalURL.host, isPublicHost(finalHost) else {
            return ["ok": false, "code": "blocked"]
        }
        let status = http.statusCode
        let type = (http.value(forHTTPHeaderField: "Content-Type") ?? "").lowercased()
        if status >= 400 {
            let reply: [String: Any] = ["ok": false, "status": status, "url": finalURL.absoluteString, "type": type]
            return reply
        }
        if !type.isEmpty && !type.contains("html") && !type.contains("xml") && !type.hasPrefix("text/plain") {
            return ["ok": false, "code": "type"]
        }

        let tooBig = data.count > maxBytes
        let page = String(data: tooBig ? data.prefix(maxBytes) : data, encoding: .utf8)
            ?? String(data: data.prefix(maxBytes), encoding: .isoLatin1) ?? ""
        let (title, body) = plainText(page)
        let cut = tooBig || body.count > textMax
        let text = String(body.prefix(textMax))
        // La página espera un documento HTML (page-core.js lo vuelve a leer): se le da el título y el texto ya limpios.
        let html = "<title>\(title)</title>\n\(text)"
        let reply: [String: Any] = [
            "ok": true, "status": status, "url": finalURL.absoluteString, "type": "text/html",
            "html": html, "cut": cut, "title": title, "text": text,
        ]
        return reply
    }

    /// Título y texto de un HTML: sin cabeza, scripts, estilos ni etiquetas; entidades comunes decodificadas; espacios juntos.
    static func plainText(_ html: String) -> (title: String, text: String) {
        var title = ""
        if let raw = firstGroup(in: html, pattern: "<title[^>]*>([\\s\\S]*?)</title>") {
            title = collapse(decodeEntities(stripTags(raw)))
        }
        var body = html
        for pattern in ["<!--[\\s\\S]*?-->", "<head[\\s\\S]*?</head>", "<script[\\s\\S]*?</script>",
                        "<style[\\s\\S]*?</style>", "<noscript[\\s\\S]*?</noscript>"] {
            body = body.replacingOccurrences(of: pattern, with: " ", options: [.regularExpression, .caseInsensitive])
        }
        // Los bloques y los saltos de línea pasan a salto de línea, el resto de etiquetas a espacio.
        body = body.replacingOccurrences(of: "<br\\s*/?>|</(p|div|li|h[1-6]|tr|section|article)>", with: "\n",
                                         options: [.regularExpression, .caseInsensitive])
        body = stripTags(body)
        body = decodeEntities(body)
        let lines = body.components(separatedBy: .newlines).map { collapse($0) }.filter { !$0.isEmpty }
        return (String(title.prefix(200)), lines.joined(separator: "\n"))
    }

    private static func stripTags(_ text: String) -> String {
        text.replacingOccurrences(of: "<[^>]+>", with: " ", options: .regularExpression)
    }

    private static func collapse(_ text: String) -> String {
        text.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
    }

    /// Las entidades más comunes. «&amp;» va al final para no decodificar dos veces.
    private static func decodeEntities(_ text: String) -> String {
        text.replacingOccurrences(of: "&nbsp;", with: " ")
            .replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "&#39;", with: "'")
            .replacingOccurrences(of: "&apos;", with: "'")
            .replacingOccurrences(of: "&lt;", with: "<")
            .replacingOccurrences(of: "&gt;", with: ">")
            .replacingOccurrences(of: "&amp;", with: "&")
    }

    private static func firstGroup(in text: String, pattern: String) -> String? {
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]),
              let match = regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
              match.numberOfRanges > 1,
              let range = Range(match.range(at: 1), in: text) else {
            return nil
        }
        return String(text[range])
    }

    /// Un anfitrión que no es la red local ni este iPhone (como PageReader.isPublic, pero sin consultar el DNS).
    /// Límite conocido: un nombre que apunte a una IP privada no se detecta aquí.
    static func isPublicHost(_ host: String) -> Bool {
        let h = host.lowercased()
        if h == "localhost" || h.hasSuffix(".local") || h.hasSuffix(".localhost") || h.hasSuffix(".internal") {
            return false
        }
        if h.contains(":") {
            // Dirección IPv6 literal: el bucle local, las locales (fc00::/7) y las de enlace local.
            let bare = h.trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
            return !(bare == "::1" || bare == "::" || bare.hasPrefix("fc") || bare.hasPrefix("fd") || bare.hasPrefix("fe80"))
        }
        let pieces = h.split(separator: ".", omittingEmptySubsequences: false)
        let numbers = pieces.compactMap { Int($0) }
        if pieces.count == 4 && numbers.count == 4 {
            let a = numbers[0]
            let b = numbers[1]
            if a == 0 || a == 10 || a == 127 || a >= 224 { return false }
            if a == 169 && b == 254 { return false }
            if a == 172 && (16...31).contains(b) { return false }
            if a == 192 && b == 168 { return false }
            if a == 100 && (64...127).contains(b) { return false }
        }
        return true
    }
}

// MARK: - Foto del ticket

/// Las palabras de una foto con Vision (VNRecognizeTextRequest, precisión alta, en el propio iPhone). Cada línea
/// reconocida es una caja con coordenadas en píxeles (origen arriba a la izquierda), como las de ML Kit en Receipt.kt.
enum ReceiptReader {
    /// Idiomas de los tickets: español de México y inglés. Solo se usan los que este iPhone reconoce.
    static let wantedLanguages = ["es-MX", "en-US"]

    static func read(base64: String) async throws -> [[String: Any]] {
        guard let data = Data(base64Encoded: base64, options: .ignoreUnknownCharacters), !data.isEmpty,
              let image = UIImage(data: data), let cgImage = image.cgImage else {
            throw CapriBridgeError(message: "foto no válida", code: "error")
        }
        // El tamaño de la imagen ya girada: Vision da las cajas en fracciones de ese tamaño.
        let width = Double(image.size.width * image.scale)
        let height = Double(image.size.height * image.scale)
        let orientation = cgOrientation(image.imageOrientation)

        return try await Task.detached(priority: .userInitiated) { () throws -> [[String: Any]] in
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            if let supported = try? request.supportedRecognitionLanguages() {
                let languages = ReceiptReader.wantedLanguages.filter { supported.contains($0) }
                if !languages.isEmpty {
                    request.recognitionLanguages = languages
                }
            }
            let handler = VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:])
            try handler.perform([request])

            var boxes: [[String: Any]] = []
            for observation in request.results ?? [] {
                guard let candidate = observation.topCandidates(1).first else { continue }
                let text = candidate.string.trimmingCharacters(in: .whitespacesAndNewlines)
                if text.isEmpty { continue }
                // Vision cuenta desde abajo a la izquierda; la página quiere arriba a la izquierda, en píxeles.
                let r = observation.boundingBox
                let box: [String: Any] = [
                    "text": text,
                    "left": Double(r.minX) * width,
                    "right": Double(r.maxX) * width,
                    "top": (1 - Double(r.maxY)) * height,
                    "bottom": (1 - Double(r.minY)) * height,
                ]
                boxes.append(box)
            }
            return boxes
        }.value
    }

    private static func cgOrientation(_ orientation: UIImage.Orientation) -> CGImagePropertyOrientation {
        switch orientation {
        case .up: return .up
        case .down: return .down
        case .left: return .left
        case .right: return .right
        case .upMirrored: return .upMirrored
        case .downMirrored: return .downMirrored
        case .leftMirrored: return .leftMirrored
        case .rightMirrored: return .rightMirrored
        @unknown default: return .up
        }
    }
}

// MARK: - Calendario (solo lectura)

/// El calendario del teléfono (Agenda.kt) con EventKit. Encendido = el interruptor «calendar» de Ajustes (Tus clases y tu
/// calendario) y el acceso completo. Nunca escribe nada, y los títulos se quedan en este iPhone.
enum CalendarReader {
    static let store = EKEventStore()

    /// El interruptor de Ajustes (AppConfig «calendar»).
    @MainActor
    private static func switchOn() -> Bool {
        AppConfig.shared.flag("calendar", false)
    }

    private static var granted: Bool {
        EKEventStore.authorizationStatus(for: .event) == .fullAccess
    }

    static func isOn() async -> Bool {
        let flag = await MainActor.run { switchOn() }
        return flag && granted
    }

    /// Los eventos entre dos instantes (ms): { title, at, end, allDay }. Pide permiso solo si el interruptor está encendido
    /// y todavía no se ha preguntado, como Android. Sin permiso, vacío.
    static func between(fromMs: Double, toMs: Double) async -> [[String: Any]] {
        guard toMs > fromMs else { return [] }
        let flag = await MainActor.run { switchOn() }
        guard flag else { return [] }
        if EKEventStore.authorizationStatus(for: .event) == .notDetermined {
            _ = try? await store.requestFullAccessToEvents()
        }
        guard granted else { return [] }

        let start = Date(timeIntervalSince1970: fromMs / 1000)
        let end = Date(timeIntervalSince1970: toMs / 1000)
        let predicate = store.predicateForEvents(withStart: start, end: end, calendars: nil)
        var out: [[String: Any]] = []
        for event in sortedEvents(store.events(matching: predicate)) {
            if out.count >= 60 { break }
            if isDeclined(event) { continue }
            let title = eventTitle(event)
            if title.isEmpty { continue }
            let item: [String: Any] = [
                "title": title,
                "at": millis(event.startDate),
                "end": millis(event.endDate ?? event.startDate ?? Date()),
                "allDay": event.isAllDay,
            ]
            out.append(item)
        }
        return out
    }

    /// Lo que acaba de terminar, de las últimas 30 h (initiative.js): { id, title, begin, end }. Como Agenda.recentEvents.
    static func recent(now: Date = Date()) async -> [[String: Any]] {
        guard await isOn() else { return [] }
        let windowStart = now.addingTimeInterval(-30 * 3600)
        let predicate = store.predicateForEvents(withStart: windowStart, end: now, calendars: nil)
        var out: [[String: Any]] = []
        for event in sortedEvents(store.events(matching: predicate)) {
            if out.count >= 20 { break }
            let end: Date = event.endDate ?? event.startDate ?? now
            // Todo día no cuenta; y lo que acaba en la última hora todavía no ha terminado para ella.
            if event.isAllDay || end > now.addingTimeInterval(-3600) || end < windowStart { continue }
            if isDeclined(event) { continue }
            let title = eventTitle(event)
            if title.isEmpty { continue }
            let item: [String: Any] = [
                "id": event.eventIdentifier ?? "",
                "title": title,
                "begin": millis(event.startDate ?? now),
                "end": millis(end),
            ]
            out.append(item)
        }
        return out
    }

    private static func sortedEvents(_ events: [EKEvent]) -> [EKEvent] {
        events.sorted { ($0.startDate ?? .distantPast) < ($1.startDate ?? .distantPast) }
    }

    /// Un evento que dijiste que no (tu propia asistencia): no se cuenta, como en Android.
    private static func isDeclined(_ event: EKEvent) -> Bool {
        let me = event.attendees?.first(where: { $0.isCurrentUser })
        return me?.participantStatus == .declined
    }

    private static func eventTitle(_ event: EKEvent) -> String {
        let raw = (event.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return String(raw.prefix(80))
    }

    private static func millis(_ date: Date) -> Int64 {
        Int64((date.timeIntervalSince1970 * 1000).rounded())
    }
}

// MARK: - Imágenes de Capri

/// Los dibujos que Capri hace o pide (ImageFiles.kt): se guardan en Documents/Capri-imagenes y se abren con la hoja de compartir.
enum CapriImages {
    static let folderName = "Capri-imagenes"
    static let maxBytes = 12 * 1024 * 1024
    private static let kinds: Set<String> = ["png", "jpg", "webp", "psd"]

    static var folder: URL {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let url = documents.appendingPathComponent(folderName, isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    /// Un nombre de archivo sencillo: sin carpetas, con caracteres seguros, y solo png, jpg, webp o psd.
    static func clean(_ name: String) -> String? {
        let lastSlash = name.components(separatedBy: "/").last ?? ""
        let base = lastSlash.components(separatedBy: "\\").last ?? ""
        var file = base.replacingOccurrences(of: "[^A-Za-z0-9._-]", with: "_", options: .regularExpression)
        while file.hasPrefix(".") {
            file.removeFirst()
        }
        file = String(file.prefix(80))
        let ext = (file as NSString).pathExtension.lowercased()
        return kinds.contains(ext) ? file : nil
    }

    /// Guarda la imagen (base64). Devuelve { ok, saved, path, file }, como ImageFiles.save.
    static func save(name: String, b64: String) -> [String: Any] {
        func fail(_ why: String) -> [String: Any] {
            ["ok": false, "saved": false, "path": "", "error": why]
        }
        guard let file = clean(name) else { return fail("bad name") }
        guard b64.utf8.count <= maxBytes / 3 * 4 + 8 else { return fail("too big") }
        guard let bytes = Data(base64Encoded: b64, options: .ignoreUnknownCharacters),
              !bytes.isEmpty, bytes.count <= maxBytes else {
            return fail("bad data")
        }
        do {
            try bytes.write(to: folder.appendingPathComponent(file), options: .atomic)
            let reply: [String: Any] = ["ok": true, "saved": true, "path": "\(folderName)/\(file)", "file": file]
            return reply
        } catch {
            return fail("bad data")
        }
    }

    /// Abre la imagen en la hoja de compartir (desde la vista de arriba). Devuelve si se mostró.
    @MainActor
    static func share(name: String) -> Bool {
        guard let file = clean(name) else { return false }
        let url = folder.appendingPathComponent(file)
        guard FileManager.default.fileExists(atPath: url.path), let top = topViewController() else { return false }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        if let popover = sheet.popoverPresentationController {
            // En iPad la hoja es un globo: se ancla al centro de la vista para no fallar.
            popover.sourceView = top.view
            popover.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        top.present(sheet, animated: true)
        return true
    }

    @MainActor
    private static func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let activeWindow = scenes.first(where: { $0.activationState == .foregroundActive })?
            .windows.first(where: { $0.isKeyWindow })
        let window = activeWindow ?? scenes.flatMap { $0.windows }.first
        var top = window?.rootViewController
        while let presented = top?.presentedViewController {
            top = presented
        }
        return top
    }
}
