import AVFoundation
import Foundation
import PDFKit
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import ZIPFoundation

// Lo que se le da a Capri con 📷 y 📎 (ChatTab.kt de Android). Cada cosa sale con la misma forma que
// ShareActivity.take(): kind (image, video, pdf, doc, file), name, image (JPEG en base64 sin prefijo, como
// Base64.NO_WRAP en Android) o doc (texto). Mismos límites que ShareActivity.kt: foto a 1280 px en el lado
// largo, JPEG 80%; PDF: su texto por páginas (hasta 200 000 caracteres, con `cut`) o, si es escaneado, sus primeras
// 4 páginas, de dos en dos, a 900 px; cifrado, demasiado grande o ilegible: un `pdfCode`; vídeo: 3 fotogramas;
// texto: sus bytes en base64 (hasta 800 000) que share.js decodifica (UTF-8, UTF-16, Latin-1); Word hasta 200 000
// caracteres. Audio y APK no se portan: se ignoran.

/// Un archivo listo para mandar: la etiqueta de tu globo (como en Android) y los datos para SharePending.
/// `raw` son los bytes de un texto en base64 (lo decodifica share.js con decodeText: UTF-8, UTF-16, Latin-1);
/// `cut` marca que el archivo o el texto se recortó; `pdfCode` (encrypted, large, error) y `pdfNoText` van con los PDF.
struct SharedItem: Sendable {
    let label: String
    let kind: String
    let name: String
    let image: String?
    let doc: String?
    var raw: String? = nil
    var cut: Bool = false
    var pdfCode: String? = nil
    var pdfNoText: Bool = false

    /// Lo que toma share:take: como el `pending` de ShareActivity, con tu texto y el id del chat.
    func payload(text: String, app: String) -> [String: Any] {
        var out: [String: Any] = ["kind": kind, "name": name, "text": text, "app": app]
        if let image {
            out["image"] = image
        }
        if let doc {
            out["doc"] = doc
        }
        if let raw {
            out["raw"] = raw
        }
        if cut {
            out["cut"] = true
        }
        if let pdfCode {
            out["pdfCode"] = pdfCode
        }
        if pdfNoText {
            out["pdfNoText"] = true
        }
        return out
    }
}

enum AttachmentResult: Sendable {
    case item(SharedItem)
    /// Audio y APK: no se portan en iOS. No se dice nada.
    case ignored
    /// No se pudo leer el archivo: sale un aviso breve.
    case failed
}

enum Attachments {
    /// Etiqueta del 📷 en Android (values-es: chat_camera).
    static let cameraLabel = "📷 Tomarle una foto"
    /// Etiqueta del 📎 sin nombre de archivo (values-es: chat_attach).
    static let attachLabel = "📎 Darle un archivo (PDF, Word, imagen, video, canción)"
    static let maxSide: CGFloat = 1280
    static let pdfPageSide: CGFloat = 900
    static let frameSide: CGFloat = 640
    static let gap: CGFloat = 8
    /// Los documentos pequeños se mandan directamente; los largos conservan todo el texto como adjunto.
    /// El proveedor puede imponer un límite menor y la capa web lo comunica sin truncar silenciosamente.
    /// Límites de longtext.js (LIMITS) y de ShareActivity.kt: texto del documento, bytes leídos de un texto, PDF.
    static let maxDocumentChars = 200_000
    static let docBytesMax = 800_000
    static let pdfMaxBytes = 30_000_000
    private static let audioExtensions: Set<String> = [
        "mp3", "m4a", "m4b", "aac", "wav", "ogg", "oga", "opus", "flac", "wma", "amr", "3gp", "mka", "weba",
    ]
    /// Texto y código que se leen como texto (la lista TEXT_FILE de ShareActivity.kt).
    private static let textExtensions: Set<String> = [
        "txt", "md", "markdown", "csv", "tsv", "json", "mcmeta", "mcfunction", "lang", "srt", "vtt", "log",
        "java", "kt", "kts", "gradle", "js", "mjs", "ts", "py", "yml", "yaml", "xml", "html", "htm", "css", "scss",
        "toml", "ini", "cfg", "conf", "properties", "sh", "bat", "c", "h", "cpp", "hpp", "cs", "go", "rs", "rb", "php",
        "swift", "dart", "lua", "sql",
    ]

    // MARK: - Fotos (📷)

    /// Una foto de la cámara o de Fotos: se reduce y se manda como imagen.
    static func image(_ photo: UIImage) -> AttachmentResult {
        guard let base64 = encode(fit(photo, maxSide)) else {
            return .failed
        }
        return .item(SharedItem(label: cameraLabel, kind: "image", name: "", image: base64, doc: nil))
    }

    // MARK: - Archivos (📎)

    /// Un archivo del 📎 (una copia en la app, de UIDocumentPicker). Imagen, PDF, Word, texto y vídeo como en
    /// ShareActivity; cualquier otro, lo que parece ser (nombre, tipo, tamaño y entradas de un zip).
    static func file(at url: URL) async -> AttachmentResult {
        await Task.detached(priority: .userInitiated) { () -> AttachmentResult in
            let scoped = url.startAccessingSecurityScopedResource()
            defer {
                if scoped {
                    url.stopAccessingSecurityScopedResource()
                }
            }
            return classify(url)
        }.value
    }

    private static func classify(_ url: URL) -> AttachmentResult {
        let name = url.lastPathComponent
        let ext = url.pathExtension.lowercased()
        let type = UTType(filenameExtension: ext)
        let label = name.isEmpty ? attachLabel : "📎 " + name

        if ext == "apk" || type?.conforms(to: .audio) == true || audioExtensions.contains(ext) {
            return .ignored
        }
        if type?.conforms(to: .image) == true {
            guard let data = try? Data(contentsOf: url),
                  let photo = UIImage(data: data),
                  let base64 = encode(fit(photo, maxSide)) else {
                return .failed
            }
            return .item(SharedItem(label: label, kind: "image", name: name, image: base64, doc: nil))
        }
        if type?.conforms(to: .movie) == true {
            guard let base64 = frames(url) else {
                return .failed
            }
            return .item(SharedItem(label: label, kind: "video", name: name, image: base64, doc: nil))
        }
        if ext == "pdf" || type?.conforms(to: .pdf) == true {
            return pdfItem(url, label: label, name: name)
        }
        if ext == "docx" {
            guard let full = docx(url), !full.isEmpty else {
                return .failed
            }
            let kept = capped(full)
            return .item(SharedItem(label: label, kind: "doc", name: name, image: nil, doc: kept.text, cut: kept.cut))
        }
        if textExtensions.contains(ext) || type?.conforms(to: .text) == true {
            // Los bytes van tal cual (base64, hasta docBytesMax) y share.js los decodifica como Android.
            guard let bytes = textBytes(url) else {
                return .failed
            }
            return .item(SharedItem(label: label, kind: "doc", name: name, image: nil, doc: nil,
                                    raw: bytes.base64, cut: bytes.cut))
        }
        return .item(SharedItem(label: label, kind: "file", name: name, image: nil,
                                doc: fileFacts(url, name: name, ext: ext)))
    }

    // MARK: - Lo que se lee de cada cosa

    /// Un PDF como ShareActivity.kt: su texto por páginas (con tope de maxDocumentChars y `cut` si se recortó); un PDF
    /// sin texto (escaneado) pasa a imágenes de sus primeras páginas; cifrado, demasiado grande o que no se abre, un
    /// código (encrypted, large, error) que share.js dice en voz de Capri.
    private static func pdfItem(_ url: URL, label: String, name: String) -> AttachmentResult {
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
        if size > pdfMaxBytes {
            return .item(SharedItem(label: label, kind: "pdf", name: name, image: nil, doc: nil, pdfCode: "large"))
        }
        guard let document = PDFDocument(url: url) else {
            return .item(SharedItem(label: label, kind: "pdf", name: name, image: nil, doc: nil, pdfCode: "error"))
        }
        // PDFKit no abre el contenido de un PDF con contraseña de apertura: isLocked.
        if document.isLocked {
            return .item(SharedItem(label: label, kind: "pdf", name: name, image: nil, doc: nil, pdfCode: "encrypted"))
        }
        if let read = pdfText(document), !read.text.isEmpty {
            let preview = read.text.prefix(180).replacingOccurrences(of: "\n", with: " ")
            return .item(SharedItem(label: "\(label) · \(preview)…", kind: "pdf", name: name, image: nil,
                                    doc: read.text, cut: read.cut))
        }
        guard let base64 = pages(document) else {
            return .item(SharedItem(label: label, kind: "pdf", name: name, image: nil, doc: nil, pdfCode: "error"))
        }
        return .item(SharedItem(label: pdfImageOnlyLabel(label), kind: "pdf", name: name, image: base64, doc: nil,
                                pdfNoText: true))
    }

    /// Extrae texto en el dispositivo, página a página, hasta maxDocumentChars. `cut` si quedó texto fuera.
    /// Una página sin texto (escaneada) se salta; nil si ninguna tiene texto.
    private static func pdfText(_ document: PDFDocument) -> (text: String, cut: Bool)? {
        var parts: [String] = []
        var count = 0
        var cut = false
        for index in 0..<document.pageCount {
            guard let value = document.page(at: index)?.string?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !value.isEmpty else { continue }
            let remaining = maxDocumentChars - count
            if remaining <= 0 {
                cut = true
                break
            }
            let part = String(value.prefix(remaining))
            if part.count < value.count {
                cut = true
            }
            parts.append("[Página \(index + 1)]\n\(part)")
            count += part.count
        }
        guard !parts.isEmpty else { return nil }
        return (parts.joined(separator: "\n\n"), cut)
    }

    /// El texto hasta maxDocumentChars, y si se recortó.
    private static func capped(_ text: String) -> (text: String, cut: Bool) {
        guard text.count > maxDocumentChars else { return (text, false) }
        return (String(text.prefix(maxDocumentChars)), true)
    }

    private static func pdfImageOnlyLabel(_ label: String) -> String {
        switch Locale.current.languageCode {
        case "en": return "\(label) · no extractable text (image-only PDF)"
        case "fr": return "\(label) · aucun texte extractible (PDF image)"
        case "pt": return "\(label) · sem texto extraível (PDF de imagem)"
        case "de": return "\(label) · kein extrahierbarer Text (Bild-PDF)"
        case "it": return "\(label) · nessun testo estraibile (PDF immagine)"
        case "ru": return "\(label) · нет извлекаемого текста (PDF-изображение)"
        case "ja": return "\(label) · 抽出できるテキストなし（画像PDF）"
        case "vi": return "\(label) · không có văn bản để trích xuất (PDF ảnh)"
        default: return "\(label) · sin texto extraíble (PDF de imagen)"
        }
    }

    /// Tres fotogramas de un vídeo (un poco dentro, la mitad y casi el final), lado a lado, en una imagen.
    private static func frames(_ url: URL) -> String? {
        let asset = AVURLAsset(url: url)
        let seconds = CMTimeGetSeconds(asset.duration)
        guard seconds.isFinite, seconds > 0 else {
            return nil
        }
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: frameSide, height: frameSide)
        let shots: [UIImage] = [0.15, 0.5, 0.85].compactMap { (fraction: Double) -> UIImage? in
            let time = CMTime(seconds: seconds * fraction, preferredTimescale: 600)
            guard let picture = try? generator.copyCGImage(at: time, actualTime: nil) else {
                return nil
            }
            return UIImage(cgImage: picture)
        }
        guard !shots.isEmpty else {
            return nil
        }
        let height = shots.map { $0.size.height }.max() ?? 1
        let width = shots.map { $0.size.width }.reduce(0, +) + gap * CGFloat(shots.count - 1)
        let sheetSize = CGSize(width: width, height: height)
        let sheet = render(sheetSize) {
            UIColor.black.setFill()
            UIRectFill(CGRect(origin: .zero, size: sheetSize))
            var x: CGFloat = 0
            for shot in shots {
                shot.draw(at: CGPoint(x: x, y: (height - shot.size.height) / 2))
                x += shot.size.width + gap
            }
        }
        return encode(sheet)
    }

    /// Las primeras páginas de un PDF (hasta 4), de dos en dos, sobre fondo gris como en Android; una sola página, sola.
    private static func pages(_ document: PDFDocument) -> String? {
        let shots: [UIImage] = (0..<min(4, document.pageCount)).compactMap { index in
            document.page(at: index).flatMap { pageImage($0) }
        }
        guard !shots.isEmpty else {
            return nil
        }
        if shots.count == 1 {
            return encode(shots[0])
        }
        let cellWidth = shots.map { $0.size.width }.max() ?? 1
        let cellHeight = shots.map { $0.size.height }.max() ?? 1
        let rows = (shots.count + 1) / 2
        let sheetSize = CGSize(width: cellWidth * 2 + gap,
                               height: cellHeight * CGFloat(rows) + gap * CGFloat(rows - 1))
        let sheet = render(sheetSize) {
            UIColor(white: 0.267, alpha: 1).setFill()
            UIRectFill(CGRect(origin: .zero, size: sheetSize))
            for (index, shot) in shots.enumerated() {
                shot.draw(at: CGPoint(x: CGFloat(index % 2) * (cellWidth + gap),
                                      y: CGFloat(index / 2) * (cellHeight + gap)))
            }
        }
        return encode(sheet)
    }

    /// Una página, con su lado largo a 900 px, sobre blanco (como el papel).
    private static func pageImage(_ page: PDFPage) -> UIImage? {
        let box = page.bounds(for: .mediaBox)
        let longest = max(box.width, box.height)
        guard longest > 0 else {
            return nil
        }
        let k = pdfPageSide / longest
        let size = CGSize(width: max(1, (box.width * k).rounded(.down)),
                          height: max(1, (box.height * k).rounded(.down)))
        let thumbnail = page.thumbnail(of: size, for: .mediaBox)
        return render(size) {
            UIColor.white.setFill()
            UIRectFill(CGRect(origin: .zero, size: size))
            thumbnail.draw(in: CGRect(origin: .zero, size: size))
        }
    }

    /// El texto de un Word: word/document.xml con los párrafos en líneas, sin etiquetas (como ShareActivity.docx).
    private static func docx(_ url: URL) -> String? {
        guard let archive = try? Archive(url: url, accessMode: .read),
              let entry = archive.first(where: { $0.path == "word/document.xml" }) else {
            return nil
        }
        let target = FileManager.default.temporaryDirectory
            .appendingPathComponent("docx-\(UUID().uuidString).xml")
        defer {
            try? FileManager.default.removeItem(at: target)
        }
        do {
            try archive.extract(entry, to: target)
        } catch {
            return nil
        }
        guard let data = try? Data(contentsOf: target) else {
            return nil
        }
        let xml = String(decoding: data, as: UTF8.self)
        let text = xml
            .replacingOccurrences(of: "</w:p>", with: "\n")
            .replacingOccurrences(of: "<w:tab/>", with: "\t")
            .replacingOccurrences(of: "<[^>]+>", with: "", options: .regularExpression)
            .replacingOccurrences(of: "&amp;", with: "&")
            .replacingOccurrences(of: "&lt;", with: "<")
            .replacingOccurrences(of: "&gt;", with: ">")
            .replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "&apos;", with: "'")
            .replacingOccurrences(of: "\n{3,}", with: "\n\n", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return text
    }

    /// Los bytes de un texto, hasta docBytesMax, en base64 (sin decodificar: share.js los lee como Android).
    /// `cut` si el archivo es más largo. Nil si está vacío o no se puede leer.
    private static func textBytes(_ url: URL) -> (base64: String, cut: Bool)? {
        guard let handle = try? FileHandle(forReadingFrom: url) else {
            return nil
        }
        defer {
            try? handle.close()
        }
        guard let data = try? handle.read(upToCount: docBytesMax + 1), !data.isEmpty else {
            return nil
        }
        let cut = data.count > docBytesMax
        let kept = cut ? Data(data.prefix(docBytesMax)) : data
        return (kept.base64EncodedString(), cut)
    }

    /// Lo que parece un archivo que ella no abre (como ShareActivity.fileFacts, en inglés para su IA).
    private static func fileFacts(_ url: URL, name: String, ext: String) -> String {
        let mime = UTType(filenameExtension: ext)?.preferredMIMEType ?? ""
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize
        var out = "A file: \(name). Type: \(mime.isEmpty ? "unknown" : mime)."
        if let size {
            out += " Size: \(ByteCountFormatter.string(fromByteCount: Int64(size), countStyle: .file))."
        }
        if ext == "zip" || mime == "application/zip", let archive = try? Archive(url: url, accessMode: .read) {
            let names = archive.prefix(40).map { $0.path }.joined(separator: ", ")
            if !names.isEmpty {
                out += "\nInside it (first entries): \(names)."
            }
        }
        return out
    }

    // MARK: - Dibujo y codificación

    /// Una imagen de `size` píxeles (escala 1), dibujada con `draw`.
    private static func render(_ size: CGSize, _ draw: () -> Void) -> UIImage {
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in
            draw()
        }
    }

    /// Reducida para que su lado largo no pase de `limit` píxeles (nunca se agranda).
    private static func fit(_ image: UIImage, _ limit: CGFloat) -> UIImage {
        let pixels = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
        let longest = max(pixels.width, pixels.height)
        guard longest > limit else {
            return image
        }
        let k = limit / longest
        let size = CGSize(width: max(1, (pixels.width * k).rounded(.down)),
                          height: max(1, (pixels.height * k).rounded(.down)))
        return render(size) {
            image.draw(in: CGRect(origin: .zero, size: size))
        }
    }

    /// JPEG al 80%, en base64 sin saltos de línea y sin prefijo data: (lo que espera share.js).
    private static func encode(_ image: UIImage) -> String? {
        image.jpegData(compressionQuality: 0.8)?.base64EncodedString()
    }
}

/// La cámara del sistema (UIImagePickerController): una foto. `onDone` se llama al cerrar, con o sin foto.
struct CameraPicker: UIViewControllerRepresentable {
    let onImage: (UIImage) -> Void
    let onDone: () -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onImage: onImage, onDone: onDone)
    }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        private let onImage: (UIImage) -> Void
        private let onDone: () -> Void

        init(onImage: @escaping (UIImage) -> Void, onDone: @escaping () -> Void) {
            self.onImage = onImage
            self.onDone = onDone
        }

        func imagePickerController(_ picker: UIImagePickerController,
                                   didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            let photo = info[.originalImage] as? UIImage
            onDone()
            if let photo {
                onImage(photo)
            }
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            onDone()
        }
    }
}

/// El selector de archivos del sistema (UIDocumentPicker, cualquier tipo, como */* en Android). `onPick` recibe
/// una copia del archivo en la app.
struct DocumentPicker: UIViewControllerRepresentable {
    let onPick: (URL) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onPick: onPick)
    }

    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.item], asCopy: true)
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ picker: UIDocumentPickerViewController, context: Context) {}

    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        private let onPick: (URL) -> Void

        init(onPick: @escaping (URL) -> Void) {
            self.onPick = onPick
        }

        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            if let url = urls.first {
                onPick(url)
            }
        }
    }
}
