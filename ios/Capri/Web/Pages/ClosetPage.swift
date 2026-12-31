import Foundation
import OSLog
import UIKit

private let closetLogger = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "closet")

/// Vestuario (closet.html + wardrobe.js + store.js) con su puente `window.CapriCloset` (ClosetActivity.kt):
/// su configuración y su look, las skins de la comunidad (Skins.kt) y la tienda (?store=1, desde la propia página).
enum ClosetPage {
    static func setUp(_ session: PageSession) {
        session.text("config", JSONText.make(config()))
        session.text("skins", SkinStore.listJSON())
        // (1.15.0) los efectos de la comunidad: bridge.fxList() en la tienda (la página también lee /skins/fx.json)
        session.text("fxList", FxStore.listJSON())
        session.text("device", SkinStore.device())
        // (la beta de Android con skins de prueba no existe en iOS)
        session.flag("test", false)

        // «Ponérsela»: el look guardado en config.json, como CapriSettings.setLook.
        session.forward("save") { args in
            guard let look = PageArgs.json(args, 0) as? [String: Any] else { return NSNull() }
            var cfg = BridgeStorage.readConfig()
            cfg["look"] = look
            try? BridgeStorage.writeConfig(cfg)
            return NSNull()
        }

        session.forward("log") { args in
            closetLogger.info("\(PageArgs.string(args, 0), privacy: .private)")
            return NSNull()
        }

        // En Android, «Sobre mi pantalla» dibuja a Capri encima de otras apps: en iOS no existe.
        session.forward("onScreen") { _ in NSNull() }

        // Tienda: baja una skin que la lista de la tienda dio, con las mismas comprobaciones que Skins.add.
        session.forward("skinAdd") { [weak session] args in
            let meta = PageArgs.object(args, 0)
            let id = meta["id"] as? String ?? ""
            Task {
                let error = await SkinStore.add(meta)
                await MainActor.run {
                    session?.set(text: "skins", SkinStore.listJSON())
                    let reason = error.map { CapriBridge.jsString($0) } ?? "null"
                    session?.run("window.__capriSkinDone && window.__capriSkinDone(\(CapriBridge.jsString(id)), \(reason))")
                }
            }
            return NSNull()
        }

        session.forward("skinDrop") { [weak session] args in
            SkinStore.drop(PageArgs.string(args, 0))
            await MainActor.run {
                session?.set(text: "skins", SkinStore.listJSON())
            }
            return NSNull()
        }

        // (1.15.0) Efectos de la comunidad: como skinAdd, pero sin bajar nada; responde window.__capriFxDone(id, error).
        session.forward("fxAdd") { [weak session] args in
            let meta = PageArgs.object(args, 0)
            let id = meta["id"] as? String ?? ""
            Task {
                let error = FxStore.add(meta)
                await MainActor.run {
                    session?.set(text: "fxList", FxStore.listJSON())
                    let reason = error.map { CapriBridge.jsString($0) } ?? "null"
                    session?.run("window.__capriFxDone && window.__capriFxDone(\(CapriBridge.jsString(id)), \(reason))")
                }
            }
            return NSNull()
        }

        session.forward("fxDrop") { [weak session] args in
            FxStore.drop(PageArgs.string(args, 0))
            await MainActor.run {
                session?.set(text: "fxList", FxStore.listJSON())
            }
            return NSNull()
        }

        // «Actualizar mis skins»: cada skin guardada se vuelve a bajar (mismas comprobaciones).
        session.forward("skinsRefresh") { [weak session] _ in
            Task {
                let renewed = await SkinStore.refreshAll()
                await MainActor.run {
                    session?.set(text: "skins", SkinStore.listJSON())
                    session?.run("window.__capriSkinsRefreshed && window.__capriSkinsRefreshed(\(renewed))")
                }
            }
            return NSNull()
        }

        // Enlaces de la tienda: solo la web de Capri, como ClosetActivity.openUrl.
        session.forward("openUrl") { args in
            let raw = PageArgs.string(args, 0)
            guard raw.hasPrefix(SkinStore.site + "/"), let link = URL(string: raw) else { return NSNull() }
            await MainActor.run {
                UIApplication.shared.open(link, options: [:], completionHandler: nil)
            }
            return NSNull()
        }
    }

    /// Lo que `config()` devuelve en Android: idioma de la app, movimiento, el look y lo desbloqueado.
    private static func config() -> [String: Any] {
        let cfg = BridgeStorage.readConfig()
        var out: [String: Any] = [
            "appLang": BridgeLanguage.forHer(saved: cfg["lang"] as? String ?? "auto"),
            "motion": cfg["motion"] as? String ?? "auto",
            // (1.16) modo ligero / ultra ligero: la tienda hace solo movimientos cortos (motion-page.js)
            "lite": ["lite", "ultra"].contains(cfg["perfMode"] as? String ?? "auto"),
        ]
        if let look = cfg["look"] {
            out["look"] = look
        }
        if let unlocked = cfg["unlocked"] {
            out["unlocked"] = unlocked
        }
        return out
    }
}
