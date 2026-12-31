import Foundation
import OSLog
import Photos
import UIKit

// Lo que Tu recap hace con el teléfono: compartir la imagen (hoja del sistema), copiar el texto, guardar la imagen en
// Fotos y abrir solo los enlaces permitidos. La imagen llega como PNG en base64 desde la página.

private let shareLog = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "recap")

/// Los únicos enlaces que el recap puede abrir: los perfiles de Emma, su Discord, y los compartir de WhatsApp y X.
enum RecapLinks {
    static let allowedPrefixes = ["https://wa.me/", "https://x.com/intent/tweet"]

    /// «tiktok», «instagram» o «discord» (las claves de RecapStore.links), o un enlace de la lista de prefijos.
    static func url(for which: String) -> URL? {
        if let known = RecapStore.links[which] {
            return URL(string: known)
        }
        guard allowedPrefixes.contains(where: { which.hasPrefix($0) }) else { return nil }
        return URL(string: which)
    }
}

enum RecapShare {
    /// La hoja de compartir con la imagen y el texto (el texto también queda en el portapapeles, como en Android).
    @MainActor
    static func share(pngBase64: String, text: String) {
        guard let image = image(fromBase64: pngBase64) else {
            shareLog.error("recap: la imagen no se puede leer")
            return
        }
        copy(text)
        guard let presenter = topViewController() else { return }
        let sheet = UIActivityViewController(activityItems: [image, text], applicationActivities: nil)
        // En iPad la hoja necesita un punto de anclaje.
        sheet.popoverPresentationController?.sourceView = presenter.view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 1, height: 1)
        presenter.present(sheet, animated: true)
    }

    @MainActor
    static func copy(_ text: String) {
        UIPasteboard.general.string = text
    }

    /// «Guardar imagen»: la PNG a Fotos. Solo pide permiso para añadir (NSPhotoLibraryAddUsageDescription).
    /// No se bloquea: el permiso y el guardado van por callbacks en segundo plano.
    static func saveToPhotos(pngBase64: String) {
        guard let image = image(fromBase64: pngBase64) else { return }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized else {
                shareLog.notice("recap: sin permiso para guardar en Fotos")
                return
            }
            PHPhotoLibrary.shared().performChanges({
                _ = PHAssetChangeRequest.creationRequestForAsset(from: image)
            }, completionHandler: { ok, error in
                if !ok {
                    shareLog.error("recap: no se guardó en Fotos: \(error?.localizedDescription ?? "", privacy: .public)")
                }
            })
        }
    }

    @MainActor
    static func open(_ url: URL) {
        UIApplication.shared.open(url, options: [:], completionHandler: nil)
    }

    private static func image(fromBase64 text: String) -> UIImage? {
        guard let data = Data(base64Encoded: text, options: .ignoreUnknownCharacters) else { return nil }
        return UIImage(data: data)
    }

    /// La pantalla de más arriba (la hoja del recap, si está abierta), para presentar encima.
    @MainActor
    private static func topViewController() -> UIViewController? {
        let windows = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap(\.windows)
        var top = windows.first(where: \.isKeyWindow)?.rootViewController ?? windows.first?.rootViewController
        while let presented = top?.presentedViewController {
            top = presented
        }
        return top
    }
}
